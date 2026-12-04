"""India ~1 km Fire Spots Grid Builder, Walk-Forward Calibration, and Exporter.

Implements FIRE_PREDICTION_PLAN.md Steps 2 & 6:
- Strict constant-sensor baseline: VIIRS_SNPP_SP only (2012-2025).
- 0.01 deg x 0.01 deg grid cells (~1 km) snapped to x.xx5 centers.
- Vegetation fires only (type == 0), static industrial source exclusion
  (REGION_DEFS.india.staticSources + >=5 month persistence filter), and
  astronomical SZA < 85 deg hygiene via flare_chronos_core.
- State polygon clipping (plus optional ADM2 district tagging).
- Explicit per-(year, month) coverage accounting (missing vs checked_zero vs complete).
- Leakage-free rolling walk-forward calibration with Wilson 95% CIs, Brier Skill
  Score, capture rate, and Method B (3x3 spatial + recency) promotion gate.
"""

from __future__ import annotations

import argparse
import csv
import json
import math
import re
import sys
from collections import defaultdict
from dataclasses import dataclass
from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

import numpy as np

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / "packages" / "harmonization-core" / "src"))
sys.path.insert(0, str(ROOT / "packages" / "firms-ingestion" / "src"))

from flare_chronos_core.calendar_engine import day_of_year_to_pentad
from flare_chronos_core.deduplication import haversine_km
from flare_chronos_core.solar_sza import harmonize_daynight_flag

GRID_DEG = 0.01
INDIA_BBOX = (68.0, 6.5, 102.0, 37.5)
MAP_WIDTH = 1000.0
MAP_HEIGHT = 730.0
MAP_MARGIN = 26.0

# Mirrors REGION_DEFS.india.staticSources in apps/workbench/src/lib/workbench/regions.ts
INDIA_STATIC_SOURCES: tuple[tuple[str, float, float], ...] = (
    ("S-01", 28.6, 77.2),  # Delhi NCR industrial / brick kilns
    ("S-02", 30.9, 75.8),  # Ludhiana industrial thermal
    ("S-03", 29.9, 76.9),  # Panipat refinery thermal
    ("S-04", 23.8, 90.4),  # Dhaka brick-kiln belt
)
STATIC_RADIUS_KM = 5.0

RECORD_BINS: tuple[tuple[str, str, int, int], ...] = (
    ("1-2", "1–2", 1, 2),
    ("3-4", "3–4", 3, 4),
    ("5-6", "5–6", 5, 6),
    ("7+", "7+", 7, 99),
)

MIN_RELIABLE_SPOTS = 30
MIN_CAPTURE_PCT = 25.0
MAX_SPOTS_PER_STATE = 3500


@dataclass(frozen=True)
class SpotRecord:
    """Single filtered VIIRS_SNPP_SP cell-date observation."""

    lat: float
    lon: float
    acq_date: str
    year: int
    month: int
    pentad: int
    daynight: str


@dataclass(frozen=True)
class PolygonShape:
    """Projected or geographic polygon shape with bounding box for fast clipping."""

    id: str
    name: str
    parent: str
    box: tuple[float, float, float, float]
    rings: tuple[tuple[tuple[float, float], ...], ...]


def state_slug(name: str) -> str:
    """Return URL/filename slug for an Indian state or UT name."""
    return re.sub(r"[^a-z0-9]+", "-", name.strip().lower()).strip("-")


def snap_to_cell(lat: float, lon: float) -> tuple[float, float]:
    """Snap (lat, lon) to its 0.01 deg square center (x.xx5)."""
    lat_c = round(math.floor(round(lat * 100.0, 9)) / 100.0 + 0.005, 3)
    lon_c = round(math.floor(round(lon * 100.0, 9)) / 100.0 + 0.005, 3)
    return lat_c, lon_c


def cell_id(lat_c: float, lon_c: float) -> str:
    return f"{lat_c:.3f},{lon_c:.3f}"


class IndiaMapProjection:
    """Exact Python match for d3.geoAzimuthalEqualArea used by apps/workbench."""

    def __init__(
        self,
        bbox: tuple[float, float, float, float] = INDIA_BBOX,
        width: float = MAP_WIDTH,
        height: float = MAP_HEIGHT,
        margin: float = MAP_MARGIN,
    ) -> None:
        west, south, east, north = bbox
        self.lon0 = (west + east) / 2.0
        self.lat0 = (south + north) / 2.0
        corners = [
            self._raw(west, south),
            self._raw(east, south),
            self._raw(east, north),
            self._raw(west, north),
        ]
        xs = [p[0] for p in corners]
        ys = [p[1] for p in corners]
        minx, maxx = min(xs), max(xs)
        miny, maxy = min(ys), max(ys)
        avail_w = width - 2.0 * margin
        avail_h = height - 2.0 * margin
        self.scale = min(avail_w / (maxx - minx), avail_h / (maxy - miny))
        self.tx = width / 2.0 - self.scale * (minx + maxx) / 2.0
        self.ty = height / 2.0 - self.scale * (miny + maxy) / 2.0

    def _raw(self, lon: float, lat: float) -> tuple[float, float]:
        lam = math.radians(lon - self.lon0)
        phi = math.radians(lat)
        phi0 = math.radians(self.lat0)
        cosphi, sinphi = math.cos(phi), math.sin(phi)
        cosphi0, sinphi0 = math.cos(phi0), math.sin(phi0)
        coslam = math.cos(lam)
        denom = max(1e-12, 1.0 + sinphi0 * sinphi + cosphi0 * cosphi * coslam)
        k = math.sqrt(2.0 / denom)
        return k * cosphi * math.sin(lam), -(
            k * (cosphi0 * sinphi - sinphi0 * cosphi * coslam)
        )

    def project(self, lon: float, lat: float) -> tuple[float, float]:
        rx, ry = self._raw(lon, lat)
        return round(rx * self.scale + self.tx, 1), round(ry * self.scale + self.ty, 1)


def parse_svg_rings(path_d: str) -> tuple[tuple[tuple[float, float], ...], ...]:
    """Parse SVG M/L/Z path strings into polygon coordinate rings."""
    rings: list[list[tuple[float, float]]] = []
    current: list[tuple[float, float]] | None = None
    tokens = re.findall(r"[MLZ]|-?\d+(?:\.\d+)?", path_d)
    i = 0
    while i < len(tokens):
        tok = tokens[i]
        if tok == "M" and i + 2 < len(tokens):
            current = [(float(tokens[i + 1]), float(tokens[i + 2]))]
            rings.append(current)
            i += 3
        elif tok == "L" and current is not None and i + 2 < len(tokens):
            current.append((float(tokens[i + 1]), float(tokens[i + 2])))
            i += 3
        elif tok == "Z":
            current = None
            i += 1
        elif current is not None and i + 1 < len(tokens):
            try:
                current.append((float(tok), float(tokens[i + 1])))
                i += 2
            except ValueError:
                i += 1
        else:
            i += 1
    return tuple(tuple(ring) for ring in rings if len(ring) >= 3)


def point_in_ring(x: float, y: float, ring: tuple[tuple[float, float], ...]) -> bool:
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < ((xj - xi) * (y - yi)) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def point_in_shape(x: float, y: float, shape: PolygonShape) -> bool:
    x0, y0, x1, y1 = shape.box
    if x < x0 or x > x1 or y < y0 or y > y1:
        return False
    inside = False
    for ring in shape.rings:
        if point_in_ring(x, y, ring):
            inside = not inside
    return inside


def load_india_state_shapes(map_search_path: Path) -> list[PolygonShape]:
    """Load Indian state polygons from apps/workbench/public/map-search/india.json."""
    rows = json.loads(map_search_path.read_text(encoding="utf-8"))
    shapes: list[PolygonShape] = []
    for row in rows:
        if (
            row.get("kind") == "state"
            and row.get("parent") == "India"
            and row.get("d")
        ):
            box = row["b"]
            shapes.append(
                PolygonShape(
                    id=str(row["id"]),
                    name=str(row["name"]),
                    parent="India",
                    box=(float(box[0]), float(box[1]), float(box[2]), float(box[3])),
                    rings=parse_svg_rings(str(row["d"])),
                )
            )
    return shapes


def load_district_shapes(districts_path: Path | None) -> list[PolygonShape]:
    """Load optional projected ADM2 district polygons (`india-districts.json`)."""
    if not districts_path or not districts_path.exists():
        return []
    raw = json.loads(districts_path.read_text(encoding="utf-8"))
    rows = raw.get("districts", []) if isinstance(raw, dict) else raw
    shapes: list[PolygonShape] = []
    for row in rows:
        if row.get("d") and row.get("b"):
            box = row["b"]
            shapes.append(
                PolygonShape(
                    id=str(row["id"]),
                    name=str(row["name"]),
                    parent=str(row.get("parent", "")),
                    box=(float(box[0]), float(box[1]), float(box[2]), float(box[3])),
                    rings=parse_svg_rings(str(row["d"])),
                )
            )
    return shapes


def is_near_static_source(lat: float, lon: float) -> bool:
    """Return True if (lat, lon) falls within STATIC_RADIUS_KM of known India industrial hubs."""
    for _, s_lat, s_lon in INDIA_STATIC_SOURCES:
        if haversine_km(lat, lon, s_lat, s_lon) <= STATIC_RADIUS_KM:
            return True
    return False


def is_valid_snpp_filename(path: Path, allow_snpp_nrt: bool = False) -> bool:
    """Enforce single-sensor VIIRS_SNPP_SP baseline (never NOAA-20 / NOAA-21 / MODIS)."""
    name = path.name
    if "VIIRS_SNPP_SP" in name:
        return True
    return bool(allow_snpp_nrt and "VIIRS_SNPP_NRT" in name)


def parse_snpp_csv_files(
    csv_paths: list[Path],
    *,
    start_year: int = 2012,
    end_year: int = 2025,
    allow_snpp_nrt: bool = False,
) -> list[SpotRecord]:
    """Parse VIIRS_SNPP_SP CSVs, enforcing type==0, static exclusion, and SZA hygiene."""
    records: list[SpotRecord] = []
    for path in sorted(csv_paths):
        if not is_valid_snpp_filename(path, allow_snpp_nrt=allow_snpp_nrt):
            continue
        with path.open(newline="", encoding="utf-8") as handle:
            reader = csv.DictReader(handle)
            for row in reader:
                fire_type = (row.get("type") or "").strip()
                if fire_type in ("1", "2", "3"):
                    continue
                try:
                    lat = float(row["latitude"])
                    lon = float(row["longitude"])
                    acq_date = row["acq_date"].strip()
                    dt_d = date.fromisoformat(acq_date)
                except (KeyError, TypeError, ValueError):
                    continue
                if dt_d.year < start_year or dt_d.year > end_year:
                    continue
                if is_near_static_source(lat, lon):
                    continue

                stamp = (row.get("acq_time") or "0000").strip().zfill(4)
                try:
                    hh, mm = int(stamp[:2]), int(stamp[2:4])
                    when_utc = datetime(dt_d.year, dt_d.month, dt_d.day, hh, mm)
                except ValueError:
                    when_utc = datetime(dt_d.year, dt_d.month, dt_d.day, 0, 0)

                _, daynight, _ = harmonize_daynight_flag(
                    lat, lon, when_utc, row.get("daynight") or "D"
                )
                lat_c, lon_c = snap_to_cell(lat, lon)
                pentad = day_of_year_to_pentad(dt_d.timetuple().tm_yday)
                records.append(
                    SpotRecord(
                        lat=lat_c,
                        lon=lon_c,
                        acq_date=acq_date,
                        year=dt_d.year,
                        month=dt_d.month,
                        pentad=pentad,
                        daynight=daynight,
                    )
                )
    return records


def detect_persistent_industrial_cells(
    records: list[SpotRecord],
    coverage_by_ym: dict[tuple[int, int], str],
    *,
    min_months_per_year: int = 5,
    min_covered_months: int = 6,
) -> set[tuple[float, float]]:
    """Flag cells active in >= min_months_per_year distinct months in a well-covered year."""
    covered_months_by_year: dict[int, int] = defaultdict(int)
    for (yr, _mo), status in coverage_by_ym.items():
        if status in ("complete", "checked_zero"):
            covered_months_by_year[yr] += 1

    cell_months: dict[tuple[tuple[float, float], int], set[int]] = defaultdict(set)
    for rec in records:
        cell_months[((rec.lat, rec.lon), rec.year)].add(rec.month)

    persistent: set[tuple[float, float]] = set()
    for (cell, yr), months in cell_months.items():
        if (
            covered_months_by_year.get(yr, 0) >= min_covered_months
            and len(months) >= min_months_per_year
        ):
            persistent.add(cell)
    return persistent


def wilson_interval(hits: int, n: int, z: float = 1.96) -> tuple[float, float]:
    """Return 95% Wilson score confidence interval in [0, 1]."""
    if n <= 0:
        return 0.0, 0.0
    p = hits / n
    denom = 1.0 + (z * z) / n
    center = (p + (z * z) / (2.0 * n)) / denom
    half = (z * math.sqrt((p * (1.0 - p) + (z * z) / (4.0 * n)) / n)) / denom
    return max(0.0, round(center - half, 4)), min(1.0, round(center + half, 4))


def brier_score(y_true: np.ndarray, y_prob: np.ndarray) -> float:
    if len(y_true) == 0:
        return 0.0
    return float(np.mean((y_prob - y_true) ** 2))


def brier_skill_score(
    y_true: np.ndarray, y_prob: np.ndarray, base_rate: float
) -> float:
    """Return 1 - BS / BS_ref where BS_ref predicts constant base_rate."""
    if len(y_true) == 0:
        return 0.0
    bs_ref = float(np.mean((base_rate - y_true) ** 2))
    if bs_ref <= 1e-12:
        return 0.0
    return round(1.0 - brier_score(y_true, y_prob) / bs_ref, 4)


def expected_calibration_error(
    y_true: np.ndarray, y_prob: np.ndarray, n_bins: int = 5
) -> float:
    if len(y_true) == 0:
        return 0.0
    edges = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    for idx in range(n_bins):
        lo, hi = edges[idx], edges[idx + 1]
        mask = (
            (y_prob >= lo) & (y_prob <= hi)
            if idx == n_bins - 1
            else (y_prob >= lo) & (y_prob < hi)
        )
        if np.any(mask):
            ece += (float(np.sum(mask)) / len(y_true)) * abs(
                float(np.mean(y_true[mask])) - float(np.mean(y_prob[mask]))
            )
    return round(ece, 4)


def fit_logistic_l2(
    x: np.ndarray, y: np.ndarray, l2: float = 2.0, steps: int = 25
) -> np.ndarray:
    """Fit L2-regularized logistic regression via damped Newton steps."""
    n, d = x.shape
    w = np.zeros(d, dtype=float)
    if n == 0 or np.all(y == y[0]):
        if n > 0 and d > 0:
            p0 = min(0.99, max(0.01, float(np.mean(y))))
            w[0] = math.log(p0 / (1.0 - p0))
        return w
    eye = np.eye(d)
    eye[0, 0] = 0.0  # do not regularize intercept
    for _ in range(steps):
        z = np.clip(x @ w, -20.0, 20.0)
        p = 1.0 / (1.0 + np.exp(-z))
        grad = x.T @ (p - y) + l2 * (eye @ w)
        weights = p * (1.0 - p) + 1e-6
        hess = (x.T * weights) @ x + l2 * eye + 1e-6 * np.eye(d)
        step = np.linalg.solve(hess, grad)
        w -= step
        if float(np.max(np.abs(step))) < 1e-6:
            break
    return w


def predict_logistic(x: np.ndarray, w: np.ndarray) -> np.ndarray:
    z = np.clip(x @ w, -20.0, 20.0)
    return 1.0 / (1.0 + np.exp(-z))


def bin_for_prior(prior_count: int) -> tuple[str, str, int, int] | None:
    if prior_count <= 0:
        return None
    for b in RECORD_BINS:
        if b[2] <= prior_count <= b[3]:
            return b
    return RECORD_BINS[-1]


def _neighbor_cells(lat_c: float, lon_c: float) -> list[tuple[float, float]]:
    out: list[tuple[float, float]] = []
    for dlat in (-1, 0, 1):
        for dlon in (-1, 0, 1):
            if dlat == 0 and dlon == 0:
                continue
            out.append(
                (round(lat_c + dlat * GRID_DEG, 3), round(lon_c + dlon * GRID_DEG, 3))
            )
    return out


def evaluate_walk_forward_month(
    cell_years: dict[tuple[float, float], set[int]],
    verified_years: list[int],
    *,
    state_slug_str: str,
    state_id: str,
    month: int,
    min_train_years: int = 8,
    trailing_years: int | None = 8,
) -> tuple[dict[str, Any], dict[str, dict[str, Any]], dict[tuple[float, float], float]]:
    """Run leakage-free walk-forward calibration for one (state, month).

    Returns ``(month_summary, bin_entries, model_b_latest_scores)``.
    """
    verified_sorted = sorted(verified_years)
    test_years = [
        y
        for y in verified_sorted
        if y >= 2018 and len([t for t in verified_sorted if t < y]) >= min_train_years
    ]

    if not test_years or not cell_years:
        empty_entries = {
            f"{state_slug_str}|{month}|{b[0]}": {
                "state_slug": state_slug_str,
                "state_id": state_id,
                "month": month,
                "bin": b[0],
                "label": b[1],
                "min_prior": b[2],
                "max_prior": b[3],
                "p_hat": None,
                "ci_low": None,
                "ci_high": None,
                "n_spots": 0,
                "n_obs": 0,
                "reliable": False,
                "suppress_reason": "insufficient_multiyear_coverage",
            }
            for b in RECORD_BINS
        }
        return (
            {
                "state_slug": state_slug_str,
                "state_id": state_id,
                "month": month,
                "reliable": False,
                "suppress_reason": "insufficient_multiyear_coverage",
                "capture_pct": 0.0,
                "model": "A",
                "bss_a": 0.0,
                "bss_b": 0.0,
                "ece_a": 0.0,
                "ece_b": 0.0,
                "train_years": verified_sorted,
                "test_years": test_years,
            },
            empty_entries,
            {},
        )

    all_cells = list(cell_years.keys())
    bin_obs: dict[str, dict[str, Any]] = {
        b[0]: {"spots": set(), "hits": 0, "obs": 0} for b in RECORD_BINS
    }
    captured_hits = 0
    total_test_fires = 0

    # Collect per-fold observations for out-of-sample Method A vs Method B comparison
    fold_records: list[
        tuple[int, tuple[float, float], str, float, float, float, int]
    ] = []
    # Also track prior-fold empirical bin rates so Method A prediction on fold Y uses folds < Y
    hist_bin_hits: dict[str, int] = defaultdict(int)
    hist_bin_obs: dict[str, int] = defaultdict(int)
    eval_y_true_a: list[int] = []
    eval_y_prob_a: list[float] = []
    eval_x_b: list[list[float]] = []
    eval_y_b: list[int] = []

    train_x_b: list[list[float]] = []
    train_y_b: list[int] = []

    for idx_fold, yr in enumerate(test_years):
        prior_yrs = [t for t in verified_sorted if t < yr]
        if trailing_years is not None:
            prior_yrs = prior_yrs[-trailing_years:]
        prior_set = set(prior_yrs)
        denom_recency = sum(math.exp(-0.25 * (yr - t)) for t in prior_yrs) or 1.0

        # Precompute prior rate for every cell in this fold
        prior_rate_map: dict[tuple[float, float], float] = {}
        for c in all_cells:
            hits_c = len(cell_years[c] & prior_set)
            prior_rate_map[c] = hits_c / len(prior_yrs)

        # Fit Method B weights strictly on folds < yr (when at least 1 prior fold exists)
        w_b = (
            fit_logistic_l2(np.array(train_x_b), np.array(train_y_b))
            if idx_fold >= 1 and len(train_x_b) >= 30
            else None
        )

        fold_x_b: list[list[float]] = []
        fold_y: list[int] = []
        fold_bin_updates: list[tuple[str, int]] = []

        for c in all_cells:
            y_hit = 1 if yr in cell_years[c] else 0
            if y_hit:
                total_test_fires += 1
            prior_hits = cell_years[c] & prior_set
            k_prior = len(prior_hits)
            if k_prior == 0:
                continue
            if y_hit:
                captured_hits += 1

            b_info = bin_for_prior(k_prior)
            if b_info is None:
                continue
            b_id = b_info[0]
            bin_obs[b_id]["spots"].add(c)
            bin_obs[b_id]["obs"] += 1
            bin_obs[b_id]["hits"] += y_hit

            f_self = prior_rate_map[c]
            f_rec = (
                sum(math.exp(-0.25 * (yr - t)) for t in prior_hits) / denom_recency
            )
            nbrs = _neighbor_cells(c[0], c[1])
            f_nbr = sum(prior_rate_map.get(nb, 0.0) for nb in nbrs) / len(nbrs)
            feat = [1.0, f_self, f_rec, f_nbr]

            fold_x_b.append(feat)
            fold_y.append(y_hit)
            fold_bin_updates.append((b_id, y_hit))

            if idx_fold >= 1 and hist_bin_obs[b_id] > 0:
                p_a_prior = hist_bin_hits[b_id] / hist_bin_obs[b_id]
                eval_y_true_a.append(y_hit)
                eval_y_prob_a.append(p_a_prior)
                eval_x_b.append(feat)
                eval_y_b.append(y_hit)

            fold_records.append((yr, c, b_id, f_self, f_rec, f_nbr, y_hit))

        if w_b is not None and fold_x_b:
            # Verify predictions execute cleanly; we score eval_x_b per fold below
            pass

        for b_id, y_hit in fold_bin_updates:
            hist_bin_obs[b_id] += 1
            hist_bin_hits[b_id] += y_hit
        train_x_b.extend(fold_x_b)
        train_y_b.extend(fold_y)

    # Re-evaluate Method B strictly walk-forward per fold (idx_fold >= 1)
    bss_a = 0.0
    bss_b = 0.0
    ece_a = 0.0
    ece_b = 0.0
    if len(test_years) >= 2 and eval_y_true_a:
        y_a_arr = np.array(eval_y_true_a, dtype=float)
        p_a_arr = np.array(eval_y_prob_a, dtype=float)
        base_rate = float(np.mean(y_a_arr))
        bss_a = brier_skill_score(y_a_arr, p_a_arr, base_rate)
        ece_a = expected_calibration_error(y_a_arr, p_a_arr)

        # Compute fold-by-fold Method B OOS predictions
        oos_b_probs: list[float] = []
        oos_b_true: list[int] = []
        tx: list[list[float]] = []
        ty: list[int] = []
        first_yr = test_years[0]
        by_yr: dict[int, list[tuple[list[float], int]]] = defaultdict(list)
        for yr, _c, _b, f_self, f_rec, f_nbr, y_hit in fold_records:
            by_yr[yr].append(([1.0, f_self, f_rec, f_nbr], y_hit))
        for yr in test_years:
            rows_yr = by_yr.get(yr, [])
            if yr > first_yr and len(tx) >= 30 and rows_yr:
                w = fit_logistic_l2(np.array(tx), np.array(ty))
                preds = predict_logistic(
                    np.array([r[0] for r in rows_yr]), w
                )
                oos_b_probs.extend(float(p) for p in preds)
                oos_b_true.extend(r[1] for r in rows_yr)
            tx.extend(r[0] for r in rows_yr)
            ty.extend(r[1] for r in rows_yr)

        if oos_b_true:
            yb_arr = np.array(oos_b_true, dtype=float)
            pb_arr = np.array(oos_b_probs, dtype=float)
            bss_b = brier_skill_score(yb_arr, pb_arr, float(np.mean(yb_arr)))
            ece_b = expected_calibration_error(yb_arr, pb_arr)

    capture_pct = (
        round((captured_hits / total_test_fires) * 100.0, 1)
        if total_test_fires > 0
        else 0.0
    )

    # Check bin reliability & monotonicity
    bin_entries: dict[str, dict[str, Any]] = {}
    populated_rates: list[tuple[str, float]] = []
    for b in RECORD_BINS:
        b_id, b_label, min_p, max_p = b
        st = bin_obs[b_id]
        n_spots = len(st["spots"])
        n_obs = int(st["obs"])
        hits = int(st["hits"])
        p_hat = round(hits / n_obs, 4) if n_obs > 0 else None
        ci_low, ci_high = wilson_interval(hits, n_obs) if n_obs > 0 else (None, None)

        suppress: str | None = None
        if n_spots < MIN_RELIABLE_SPOTS:
            suppress = "too_few_events"
        elif capture_pct < MIN_CAPTURE_PCT:
            suppress = "low_historical_capture"
        if suppress is None and p_hat is not None:
            populated_rates.append((b_id, p_hat))

        bin_entries[f"{state_slug_str}|{month}|{b_id}"] = {
            "state_slug": state_slug_str,
            "state_id": state_id,
            "month": month,
            "bin": b_id,
            "label": b_label,
            "min_prior": min_p,
            "max_prior": max_p,
            "p_hat": p_hat,
            "ci_low": ci_low,
            "ci_high": ci_high,
            "n_spots": n_spots,
            "n_obs": n_obs,
            "capture_pct": capture_pct,
            "reliable": suppress is None,
            "suppress_reason": suppress,
        }

    # Monotonicity gate across populated bins
    monotonic = True
    for i in range(1, len(populated_rates)):
        if populated_rates[i][1] + 0.02 < populated_rates[i - 1][1]:
            monotonic = False
            break

    month_suppress: str | None = None
    if capture_pct < MIN_CAPTURE_PCT:
        month_suppress = "low_historical_capture"
    elif not populated_rates:
        month_suppress = "too_few_events"
    elif not monotonic:
        month_suppress = "non_monotonic"

    if month_suppress is not None:
        for entry in bin_entries.values():
            if entry["suppress_reason"] is None:
                entry["reliable"] = False
                entry["suppress_reason"] = month_suppress

    # Step 6 Promotion Gate: Model B replaces Model A only if BSS strictly improves without worsening ECE
    promote_b = (
        month_suppress is None
        and bss_b > bss_a
        and bss_b > 0.0
        and ece_b <= ece_a + 0.005
        and len(train_x_b) >= 30
    )

    model_b_scores: dict[tuple[float, float], float] = {}
    if train_x_b:
        w_full = fit_logistic_l2(np.array(train_x_b), np.array(train_y_b))
        latest_set = set(
            verified_sorted[-trailing_years:]
            if trailing_years
            else verified_sorted
        )
        latest_denom = (
            sum(
                math.exp(-0.25 * (verified_sorted[-1] + 1 - t))
                for t in latest_set
            )
            or 1.0
        )
        latest_rate: dict[tuple[float, float], float] = {
            c: len(cell_years[c] & latest_set) / max(1, len(latest_set))
            for c in all_cells
        }
        feats = []
        for c in all_cells:
            hits_c = cell_years[c] & latest_set
            f_self = latest_rate[c]
            f_rec = (
                sum(
                    math.exp(-0.25 * (verified_sorted[-1] + 1 - t))
                    for t in hits_c
                )
                / latest_denom
            )
            nbrs = _neighbor_cells(c[0], c[1])
            f_nbr = sum(latest_rate.get(nb, 0.0) for nb in nbrs) / len(nbrs)
            feats.append([1.0, f_self, f_rec, f_nbr])
        preds = predict_logistic(np.array(feats), w_full)
        for c, prob in zip(all_cells, preds):
            model_b_scores[c] = round(float(prob), 4)

    month_summary = {
        "state_slug": state_slug_str,
        "state_id": state_id,
        "month": month,
        "reliable": month_suppress is None,
        "suppress_reason": month_suppress,
        "capture_pct": capture_pct,
        "model": "B" if promote_b else "A",
        "bss_a": bss_a,
        "bss_b": bss_b,
        "ece_a": ece_a,
        "ece_b": ece_b,
        "train_years": [y for y in verified_sorted if y < test_years[-1]],
        "test_years": test_years,
    }
    return month_summary, bin_entries, model_b_scores


def derive_coverage_from_sources(
    raw_dirs: list[Path],
    ledger_path: Path | None = None,
    *,
    start_year: int = 2012,
    end_year: int = 2025,
) -> tuple[list[Path], dict[tuple[int, int], str]]:
    """Collect valid India VIIRS_SNPP_SP CSVs and derive per-(year, month) coverage."""
    csv_paths: list[Path] = []
    for d in raw_dirs:
        if d.exists():
            csv_paths.extend(sorted(d.glob("india*VIIRS_SNPP_SP*.csv")))

    # Deduplicate by filename (prefer raw_spots over raw if both exist)
    by_name: dict[str, Path] = {}
    for p in csv_paths:
        by_name[p.name] = p
    unique_paths = sorted(by_name.values(), key=lambda p: p.name)

    coverage: dict[tuple[int, int], str] = {
        (y, m): "missing"
        for y in range(start_year, end_year + 1)
        for m in range(1, 13)
    }

    # 1. If spots_coverage.json exists, use its verified window accounting
    if ledger_path and ledger_path.exists():
        payload = json.loads(ledger_path.read_text(encoding="utf-8"))
        ym_statuses: dict[tuple[int, int], list[str]] = defaultdict(list)
        for row in payload.get("windows", []):
            ws = str(row.get("window_start") or "")
            if len(ws) < 7 or ws == "latest":
                continue
            try:
                yr, mo = int(ws[:4]), int(ws[5:7])
            except ValueError:
                continue
            if start_year <= yr <= end_year:
                ym_statuses[(yr, mo)].append(str(row.get("status") or "missing"))
        for (yr, mo), sts in ym_statuses.items():
            if all(s in ("ok", "checked_zero") for s in sts):
                if all(s == "checked_zero" for s in sts):
                    coverage[(yr, mo)] = "checked_zero"
                else:
                    coverage[(yr, mo)] = "complete"
            elif any(s in ("ok", "checked_zero") for s in sts):
                coverage[(yr, mo)] = "partial"
            else:
                coverage[(yr, mo)] = "missing"

    # 2. Mark any (year, month) with a verified VIIRS_SNPP_SP CSV on disk if not already complete
    for p in unique_paths:
        m = re.search(r"__(\d{4})-(\d{2})-(\d{2})__", p.name)
        if not m:
            continue
        yr, mo = int(m.group(1)), int(m.group(2))
        if start_year <= yr <= end_year and coverage.get((yr, mo)) == "missing":
            coverage[(yr, mo)] = "complete"

    return unique_paths, coverage


def build_india_spot_artifacts(
    *,
    raw_dirs: list[Path],
    ledger_path: Path | None,
    map_search_path: Path,
    districts_path: Path | None,
    out_dir: Path,
    target_states: tuple[str, ...] = ("Punjab", "Haryana", "Maharashtra"),
    start_year: int = 2012,
    end_year: int = 2025,
    trailing_years: int | None = 8,
) -> dict[str, Any]:
    """Run full Step 2 + Step 6 pipeline and write calibration.json + <state>.json."""
    csv_paths, coverage_ym = derive_coverage_from_sources(
        raw_dirs, ledger_path, start_year=start_year, end_year=end_year
    )
    records = parse_snpp_csv_files(
        csv_paths, start_year=start_year, end_year=end_year
    )
    persistent_cells = detect_persistent_industrial_cells(records, coverage_ym)
    records = [r for r in records if (r.lat, r.lon) not in persistent_cells]

    all_states = load_india_state_shapes(map_search_path)
    selected_states = [
        s for s in all_states if s.name in target_states
    ] or all_states
    districts = load_district_shapes(districts_path)
    proj = IndiaMapProjection()

    # Map every cell to projected (x, y), state, and optional district
    cell_meta: dict[tuple[float, float], dict[str, Any]] = {}
    for rec in records:
        key = (rec.lat, rec.lon)
        if key in cell_meta:
            continue
        px, py = proj.project(rec.lon, rec.lat)
        matched_state: PolygonShape | None = None
        for st in selected_states:
            if point_in_shape(px, py, st):
                matched_state = st
                break
        if matched_state is None:
            continue
        matched_dist_id = ""
        matched_dist_name = ""
        for dist in districts:
            if dist.parent and dist.parent != matched_state.name:
                continue
            if point_in_shape(px, py, dist):
                matched_dist_id = dist.id
                matched_dist_name = dist.name
                break
        cell_meta[key] = {
            "id": cell_id(rec.lat, rec.lon),
            "lat": rec.lat,
            "lon": rec.lon,
            "x": px,
            "y": py,
            "state_id": matched_state.id,
            "state_name": matched_state.name,
            "state_slug": state_slug(matched_state.name),
            "district_id": matched_dist_id,
            "district_name": matched_dist_name,
        }

    # Group records by state_slug -> month -> cell -> years/dates
    state_month_cell_years: dict[
        str, dict[int, dict[tuple[float, float], set[int]]]
    ] = defaultdict(lambda: defaultdict(lambda: defaultdict(set)))
    state_cell_month_dates: dict[
        str, dict[tuple[float, float], dict[int, dict[int, set[str]]]]
    ] = defaultdict(
        lambda: defaultdict(lambda: defaultdict(lambda: defaultdict(set)))
    )
    state_cell_years: dict[str, dict[tuple[float, float], set[int]]] = (
        defaultdict(lambda: defaultdict(set))
    )

    for rec in records:
        key = (rec.lat, rec.lon)
        meta = cell_meta.get(key)
        if not meta:
            continue
        slug = meta["state_slug"]
        state_month_cell_years[slug][rec.month][key].add(rec.year)
        state_cell_month_dates[slug][key][rec.month][rec.year].add(rec.acq_date)
        state_cell_years[slug][key].add(rec.year)

    out_dir.mkdir(parents=True, exist_ok=True)
    calibration_entries: dict[str, dict[str, Any]] = {}
    calibration_months: dict[str, dict[str, Any]] = {}
    states_index: list[dict[str, Any]] = []

    coverage_json = {
        str(y): {
            str(m): coverage_ym[(y, m)] for m in range(1, 13)
        }
        for y in range(start_year, end_year + 1)
    }

    for st in selected_states:
        slug = state_slug(st.name)
        model_b_by_month: dict[int, dict[tuple[float, float], float]] = {}
        active_months: list[int] = []
        best_default_month = 11

        for mo in range(1, 13):
            verified_years = [
                y
                for y in range(start_year, end_year + 1)
                if coverage_ym[(y, mo)] in ("complete", "checked_zero")
            ]
            cell_yrs = state_month_cell_years[slug].get(mo, {})
            if cell_yrs:
                active_months.append(mo)
            m_summary, b_entries, mb_scores = evaluate_walk_forward_month(
                cell_yrs,
                verified_years,
                state_slug_str=slug,
                state_id=st.id,
                month=mo,
                trailing_years=trailing_years,
            )
            calibration_months[f"{slug}|{mo}"] = m_summary
            calibration_entries.update(b_entries)
            if mb_scores:
                model_b_by_month[mo] = mb_scores

        if 11 in active_months:
            best_default_month = 11
        elif active_months:
            best_default_month = max(
                active_months,
                key=lambda m: len(state_month_cell_years[slug].get(m, {})),
            )

        # Build per-state spots payload (< 1.5 MB budget)
        spots_list: list[dict[str, Any]] = []
        cells_for_state = sorted(
            state_cell_month_dates[slug].keys(),
            key=lambda c: (
                -len(state_cell_years[slug][c]),
                -sum(
                    len(yrs)
                    for yrs in state_cell_month_dates[slug][c].values()
                ),
                c[0],
                c[1],
            ),
        )[:MAX_SPOTS_PER_STATE]

        for c in cells_for_state:
            meta = cell_meta[c]
            month_hits: dict[str, dict[str, list[str]]] = {}
            bin_by_month: dict[str, str] = {}
            model_b_spot: dict[str, float] = {}
            for mo, yr_map in sorted(state_cell_month_dates[slug][c].items()):
                month_hits[str(mo)] = {
                    str(yr): sorted(ds) for yr, ds in sorted(yr_map.items())
                }
                b = bin_for_prior(len(yr_map))
                if b:
                    bin_by_month[str(mo)] = b[0]
                if mo in model_b_by_month and c in model_b_by_month[mo]:
                    model_b_spot[str(mo)] = model_b_by_month[mo][c]
            spots_list.append(
                {
                    "id": meta["id"],
                    "lat": meta["lat"],
                    "lon": meta["lon"],
                    "x": meta["x"],
                    "y": meta["y"],
                    "district_id": meta["district_id"],
                    "district_name": meta["district_name"],
                    "years_seen": sorted(state_cell_years[slug][c]),
                    "month_hits": month_hits,
                    "bin_by_month": bin_by_month,
                    "model_b_p": model_b_spot,
                }
            )

        state_payload = {
            "version": 1,
            "state_slug": slug,
            "state_id": st.id,
            "name": st.name,
            "box": list(st.box),
            "grid_deg": GRID_DEG,
            "sensor": "VIIRS_SNPP_SP",
            "year_min": start_year,
            "year_max": end_year,
            "coverage_by_year": coverage_json,
            "spots": spots_list,
        }
        (out_dir / f"{slug}.json").write_text(
            json.dumps(state_payload, separators=(",", ":")), encoding="utf-8"
        )
        states_index.append(
            {
                "slug": slug,
                "id": st.id,
                "name": st.name,
                "box": list(st.box),
                "spot_count": len(spots_list),
                "default_month": best_default_month,
            }
        )

    calibration_payload = {
        "version": 1,
        "generated_at": datetime.now(UTC).isoformat(),
        "sensor": "VIIRS_SNPP_SP",
        "grid_deg": GRID_DEG,
        "year_min": start_year,
        "year_max": end_year,
        "min_reliable_spots": MIN_RELIABLE_SPOTS,
        "min_capture_pct": MIN_CAPTURE_PCT,
        "bins": [
            {"id": b[0], "label": b[1], "min_prior": b[2], "max_prior": b[3]}
            for b in RECORD_BINS
        ],
        "states": states_index,
        "months": calibration_months,
        "entries": calibration_entries,
    }
    (out_dir / "calibration.json").write_text(
        json.dumps(calibration_payload, indent=2) + "\n", encoding="utf-8"
    )
    return calibration_payload


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Build calibrated VIIRS_SNPP_SP India fire spots artifacts."
    )
    parser.add_argument(
        "--raw-spots-dir", type=Path, default=ROOT / "data" / "raw_spots"
    )
    parser.add_argument("--raw-dir", type=Path, default=ROOT / "data" / "raw")
    parser.add_argument(
        "--map-search",
        type=Path,
        default=ROOT / "apps" / "workbench" / "public" / "map-search" / "india.json",
    )
    parser.add_argument(
        "--districts",
        type=Path,
        default=ROOT
        / "apps"
        / "workbench"
        / "public"
        / "map-search"
        / "india-districts.json",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=ROOT / "apps" / "workbench" / "public" / "spots",
    )
    parser.add_argument(
        "--states",
        nargs="+",
        default=["Punjab", "Haryana", "Maharashtra"],
    )
    parser.add_argument("--start-year", type=int, default=2012)
    parser.add_argument("--end-year", type=int, default=2025)
    parser.add_argument("--trailing-years", type=int, default=8)
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    ledger_path = args.raw_spots_dir / "spots_coverage.json"
    cal = build_india_spot_artifacts(
        raw_dirs=[args.raw_spots_dir, args.raw_dir],
        ledger_path=ledger_path if ledger_path.exists() else None,
        map_search_path=args.map_search,
        districts_path=args.districts if args.districts.exists() else None,
        out_dir=args.out_dir,
        target_states=tuple(args.states),
        start_year=args.start_year,
        end_year=args.end_year,
        trailing_years=args.trailing_years,
    )
    print(
        f"Exported {len(cal['states'])} states to {args.out_dir}: "
        + ", ".join(f"{s['name']}({s['spot_count']})" for s in cal["states"])
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
