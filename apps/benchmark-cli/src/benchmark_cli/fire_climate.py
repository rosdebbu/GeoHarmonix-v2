"""Phase 2a of PREDICTION_MODEL_PLAN.md: climate swings on top of the history baseline.

El Niño (NOAA ONI) and the Indian Ocean Dipole (NOAA DMI) change how much of a region burns in a
season. Each place gets a small correction to its history odds:

    logit(chance) = logit(history) + beta[block] . [ONI, DMI]   (index values `lag` months earlier)

`beta` is fitted per coarse block (B degrees), shrunk toward the region-wide value, and only on
years BEFORE the one being predicted (each of those years uses its own history-only baseline).
B, shrink strength and lag are chosen on 2021-2022; 2023-2025 stay untouched until the end.

    python -m benchmark_cli.fire_climate eval maritime
"""

from __future__ import annotations

import itertools
import sys

import numpy as np

from .fire_forecast import (
    PENTADS,
    ROOT,
    TEST_YEARS,
    YEARS,
    brier,
    calib_table,
    history_baseline,
    logloss,
    pr_auc,
    table_path,
)

CLIM = ROOT / "raw" / "climate"
SEAS = ["DJF", "JFM", "FMA", "MAM", "AMJ", "MJJ", "JJA", "JAS", "ASO", "SON", "OND", "NDJ"]
SCALE = np.array([1.0, 0.5])  # typical size of ONI and DMI, so both betas are on one scale
FIRST_TRAIN = 3  # year index 3 (2015): earlier baselines see under 3 years of history
VAL_YEARS = [2021, 2022]
# Only ~8 years of weather vary, but each year has 100k+ hexagon-windows, so the shrink strength
# must be huge (1e4..1e7) to matter.
GRID = {"block": [4, 8], "lam": [1e4, 1e5, 1e6, 1e7], "lag": [3, 6]}


def month_index(year: int, month: int) -> int:
    return year * 12 + month - 1


def load_oni() -> dict[int, float]:
    """Month index -> 3-month ONI centred on that month (DJF = January)."""
    out = {}
    for line in (CLIM / "oni.ascii.txt").read_text().splitlines()[1:]:
        season, year, _, anom = line.split()
        out[int(year) * 12 + SEAS.index(season)] = float(anom)
    return out


def load_dmi() -> dict[int, float]:
    """Month index -> 3-month mean DMI centred on that month."""
    raw = {}
    for line in (CLIM / "dmi.had.long.data").read_text().splitlines():
        parts = line.split()
        if len(parts) != 13 or not parts[0].isdigit():
            continue
        for m, v in enumerate(parts[1:]):
            if float(v) > -999:
                raw[int(parts[0]) * 12 + m] = float(v)
    return {k: (raw[k - 1] + raw[k] + raw[k + 1]) / 3 for k in raw if k - 1 in raw and k + 1 in raw}


def window_month(year: int, w: int) -> int:
    day = np.datetime64(f"{year}-01-01") + np.timedelta64(5 * w, "D")
    return int(str(day)[5:7])


def features(year: int, lag: int, oni: dict, dmi: dict) -> np.ndarray:
    """[PENTADS, 2] scaled (ONI, DMI) from `lag` months before each window's month.
    A 3-month value centred on month m needs month m+1, so lag >= 2 uses only finished months."""
    assert lag >= 2
    x = np.zeros((PENTADS, 2))
    for w in range(PENTADS):
        k = month_index(year, window_month(year, w)) - lag
        x[w] = [oni[k], dmi[k]]
    return x / SCALE


def sigmoid(z: np.ndarray) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-z))


def fit_beta(logits, ys, xs, cols, prior, lam, iters=6) -> np.ndarray:
    """Penalised logistic fit of the 2 climate slopes on the hexagons `cols` (None = all)."""
    beta = prior.copy()
    for _ in range(iters):
        g, h = -lam * (beta - prior), lam * np.eye(2)
        for lg, y, x in zip(logits, ys, xs):
            if cols is not None:
                lg, y = lg[:, cols], y[:, cols]
            p = sigmoid(lg + (x @ beta)[:, None])
            g = g + np.einsum("w,wk->k", (y - p).sum(axis=1), x)
            h = h + np.einsum("w,wk,wj->kj", (p * (1 - p)).sum(axis=1), x, x)
        beta = beta + np.linalg.solve(h, g)
    return beta


class Model:
    def __init__(self, fire, centres, oni, dmi):
        self.fire, self.centres, self.oni, self.dmi = fire, centres, oni, dmi
        self.base = {}  # year index -> history baseline
        self.logit = {}

    def baseline(self, yi):
        if yi not in self.base:
            p = np.clip(history_baseline(self.fire, yi), 1e-6, 1 - 1e-6)
            self.base[yi] = p
            self.logit[yi] = np.log(p / (1 - p)).astype(np.float32)
        return self.base[yi]

    def blocks(self, size):
        lat, lon = self.centres[:, 0], self.centres[:, 1]
        key = np.floor(lat / size).astype(int) * 1000 + np.floor(lon / size).astype(int)
        return key

    def predict(self, yi, block, lam, lag):
        """Chance for every [window, hexagon] of year index `yi`, fitted on years before it."""
        self.baseline(yi)
        train = range(FIRST_TRAIN, yi)
        for u in train:
            self.baseline(u)
        logits = [self.logit[u] for u in train]
        ys = [self.fire[u].astype(np.float32) for u in train]
        xs = [features(YEARS[u], lag, self.oni, self.dmi) for u in train]
        region = fit_beta(logits, ys, xs, None, np.zeros(2), 1.0)
        key = self.blocks(block)
        beta = np.tile(region, (len(key), 1))
        for k in np.unique(key):
            cols = np.where(key == k)[0]
            beta[cols] = fit_beta(logits, ys, xs, cols, region, lam)
        x = features(YEARS[yi], lag, self.oni, self.dmi)
        return sigmoid(self.logit[yi] + x @ beta.T), region


def score(y, p) -> dict:
    return {"brier": brier(y, p), "logloss": logloss(y, p), "pr_auc": pr_auc(y, p)}


def evaluate(region: str) -> None:
    z = np.load(table_path(region))
    model = Model(z["fire"], z["centres"], load_oni(), load_dmi())
    print(f"{region}: {z['fire'].shape} (years, windows, hexagons)")

    def run(years, block, lam, lag):
        out = []
        for yr in years:
            yi = YEARS.index(yr)
            y = model.fire[yi].ravel().astype(np.float32)
            p, _ = model.predict(yi, block, lam, lag)
            out.append((yr, score(y, model.baseline(yi).ravel()), score(y, p.ravel()), y, p.ravel()))
        return out

    print(f"\ntuning on {VAL_YEARS} (log-loss, lower is better)")
    best = None
    for block, lam, lag in itertools.product(GRID["block"], GRID["lam"], GRID["lag"]):
        res = run(VAL_YEARS, block, lam, lag)
        ll = sum(r[2]["logloss"] for r in res)
        ll0 = sum(r[1]["logloss"] for r in res)
        print(f"  block {block}deg lam {lam:>5} lag {lag}: {ll:.5f} (history-only {ll0:.5f})", flush=True)
        if best is None or ll < best[0]:
            best = (ll, block, lam, lag)
    _, block, lam, lag = best
    print(f"\nchosen: block {block} deg, shrink {lam}, lag {lag} months\n")

    for yr, hist, clim, y, p in run(TEST_YEARS, block, lam, lag):
        yi = YEARS.index(yr)
        print(f"{yr}  ONI(lag) mean {features(yr, lag, model.oni, model.dmi)[:, 0].mean():+.2f}")
        for name in ("brier", "logloss", "pr_auc"):
            print(f"  {name:8} history {hist[name]:.5f} | + climate {clim[name]:.5f}")
        print(f"  Brier skill of climate over history alone: {1 - clim['brier'] / hist['brier']:+.4f}")
        print("\n".join(calib_table(y, p)))
        print()
    _, beta = model.predict(YEARS.index(TEST_YEARS[-1]), block, lam, lag)
    print(f"region-wide slopes (per ONI +1.0, per DMI +0.5), fitted before {TEST_YEARS[-1]}: {np.round(beta, 3)}")


if __name__ == "__main__":
    {"eval": evaluate}[sys.argv[1]](sys.argv[2])
