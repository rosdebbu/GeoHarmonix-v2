"""Phase 1 of PREDICTION_MODEL_PLAN.md: India, history only.

Target: at least one VIIRS Suomi NPP detection (vegetation type, not low confidence)
in an H3 level-6 hexagon during a 5-day window. Baseline = how often that hexagon
burned in the same season in EARLIER years only (expanding window, no leaks).

    python -m benchmark_cli.fire_forecast build india   # yearly CSVs -> compact table
    python -m benchmark_cli.fire_forecast eval india    # baseline score card on 2023-2025

Raw and middle files live outside the repo (default ~/GeoHarmonixData).
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import h3
import numpy as np
import pandas as pd

ROOT = Path(os.environ.get("GEOHARMONIX_DATA", Path.home() / "GeoHarmonixData"))
RAW = ROOT / "raw" / "viirs-snpp"
# NASA's country-file names for each region. The land hexagon list is derived/<region>_land_cells.json.
REGIONS = {
    "india": ["India"],
    "mekong": ["Vietnam", "Lao_PDR", "Cambodia", "Thailand"],
    "maritime": [
        "Indonesia", "Philippines", "Malaysia", "Timor-Leste", "Brunei_Darussalam", "Singapore",
    ],
}
RES = 6
YEARS = list(range(2012, 2026))
TEST_YEARS = [2023, 2024, 2025]
PENTADS = 73


def pentad(doy: np.ndarray) -> np.ndarray:
    """Day of year (1..366) -> 5-day window 0..72 (the last window takes day 366)."""
    return np.minimum((doy - 1) // 5, PENTADS - 1)


def table_path(region: str) -> Path:
    return ROOT / "derived" / f"{region}_fire_h3r6.npz"


def read_year(region: str, year: int) -> pd.DataFrame:
    parts = [
        pd.read_csv(
            RAW / f"viirs-snpp_{year}_{country}.csv",
            usecols=["latitude", "longitude", "acq_date", "confidence", "type"],
            dtype={"confidence": str, "type": "int8"},
        )
        for country in REGIONS[region]
    ]
    return pd.concat(parts, ignore_index=True)


def build(region: str) -> None:
    centres = [c[:2] for c in json.loads((ROOT / "derived" / f"{region}_land_cells.json").read_text())]
    cells = [h3.latlng_to_cell(la, lo, RES) for la, lo in centres]
    index = {c: i for i, c in enumerate(cells)}
    fire = np.zeros((len(YEARS), PENTADS, len(cells)), dtype=np.uint8)
    for yi, year in enumerate(YEARS):
        df = read_year(region, year)
        n_all = len(df)
        df = df[(df["type"] == 0) & (df["confidence"] != "l")]  # vegetation fires, not low confidence
        # many detections share a spot: map each rounded spot to its cell once
        key = df["latitude"].round(3).astype(str) + "," + df["longitude"].round(3).astype(str)
        spot = pd.DataFrame({"k": key, "la": df["latitude"], "lo": df["longitude"]}).drop_duplicates("k")
        spot["cell"] = [index.get(h3.latlng_to_cell(a, b, RES), -1) for a, b in zip(spot["la"], spot["lo"])]
        ci = key.map(dict(zip(spot["k"], spot["cell"]))).to_numpy()
        doy = pd.to_datetime(df["acq_date"]).dt.dayofyear.to_numpy()
        ok = ci >= 0
        fire[yi, pentad(doy[ok]), ci[ok]] = 1
        print(f"{year}: {n_all} rows, {len(df)} kept, {int(ok.sum())} on India land, "
              f"{int(fire[yi].sum())} burning cell-windows", flush=True)
    out = table_path(region)
    out.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(out, fire=fire, years=np.array(YEARS), centres=np.array(centres, dtype=np.float32))
    print("saved", out, f"{out.stat().st_size / 1e6:.1f} MB")


def history_baseline(fire: np.ndarray, upto: int, m: float = 2.0) -> np.ndarray:
    """Chance per [pentad, cell] for year index `upto`, using years 0..upto-1 only.

    Same cell, same season (this window and its two neighbours), shrunk toward the
    India-wide rate for that season. m = how many 'virtual years' the India rate counts for.
    """
    past = fire[:upto].astype(np.float32).sum(axis=0)  # [pentad, cell] number of earlier years that burned
    near = past + np.roll(past, 1, axis=0) + np.roll(past, -1, axis=0)
    n = 3.0 * upto
    india = near.mean(axis=1, keepdims=True) / n  # India-wide rate for each season
    return (near + m * india) / (n + m)


def season_only(fire: np.ndarray, upto: int) -> np.ndarray:
    """Naive reference: every hexagon gets the India-wide rate for the season (no place)."""
    past = fire[:upto].astype(np.float32).sum(axis=0)
    rate = past.mean(axis=1, keepdims=True) / upto
    return np.broadcast_to(rate, past.shape).copy()


def brier(y: np.ndarray, p: np.ndarray) -> float:
    return float(np.mean((p - y) ** 2))


def logloss(y: np.ndarray, p: np.ndarray) -> float:
    p = np.clip(p, 1e-6, 1 - 1e-6)
    return float(-np.mean(y * np.log(p) + (1 - y) * np.log(1 - p)))


def pr_auc(y: np.ndarray, p: np.ndarray) -> float:
    """Average precision. Ties are broken arbitrarily, fine for a score card."""
    order = np.argsort(-p, kind="stable")
    ys = y[order]
    tp = np.cumsum(ys)
    prec = tp / np.arange(1, len(ys) + 1)
    return float((prec * ys).sum() / max(ys.sum(), 1))


BANDS = [(0, 0.01), (0.01, 0.05), (0.05, 0.20), (0.20, 1.0001)]


def calib_table(y: np.ndarray, p: np.ndarray) -> list[str]:
    rows = []
    for lo, hi in BANDS:
        sel = (p >= lo) & (p < hi)
        if sel.sum():
            rows.append(f"  said {lo * 100:>4.0f}-{min(hi, 1) * 100:>3.0f}%: {int(sel.sum()):>9,} cell-windows, "
                        f"average said {p[sel].mean() * 100:5.2f}%, really burned {y[sel].mean() * 100:5.2f}%")
    return rows


def evaluate(region: str) -> None:
    z = np.load(table_path(region))
    fire = z["fire"]
    print(f"table {fire.shape} (years, windows, hexagons); base rate {fire.mean() * 100:.3f}% of cell-windows burn")
    for yi, year in enumerate(YEARS):
        if year not in TEST_YEARS:
            continue
        y = fire[yi].ravel().astype(np.float32)
        ph = history_baseline(fire, yi).ravel()
        ps = season_only(fire, yi).ravel()
        bs_h, bs_s = brier(y, ph), brier(y, ps)
        print(f"\n{year} (history = {yi} earlier years, {int(y.sum()):,} burning cell-windows)")
        print(f"  Brier   history {bs_h:.5f} | season-only {bs_s:.5f} | skill vs season-only {1 - bs_h / bs_s:+.3f}")
        print(f"  logloss history {logloss(y, ph):.5f} | season-only {logloss(y, ps):.5f}")
        print(f"  PR-AUC  history {pr_auc(y, ph):.4f} | season-only {pr_auc(y, ps):.4f} | random {y.mean():.4f}")
        print("\n".join(calib_table(y, ph)))


if __name__ == "__main__":
    {"build": build, "eval": evaluate}[sys.argv[1]](sys.argv[2])
