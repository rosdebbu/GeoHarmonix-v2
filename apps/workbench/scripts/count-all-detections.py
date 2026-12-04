"""Export all raw detections with physics flags (no sampling) for full state counts.

Reuses the exact parsing, SZA, SAA, static-source, and 60-minute deduplication
logic from `flag-map-points.py` and `flare_chronos_core`, writing every
detection [lon, lat, flags] per region and measured epoch to
`apps/workbench/.cache/all-detections.json`.
"""

from __future__ import annotations

import importlib.util
import json
from pathlib import Path

_spec = importlib.util.spec_from_file_location(
    "flag_map_points", Path(__file__).resolve().with_name("flag-map-points.py")
)
assert _spec and _spec.loader
_fmp = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_fmp)
EMPIRICAL = _fmp.EMPIRICAL
RAW = _fmp.RAW
mark_duplicates = _fmp.mark_duplicates
read_rows = _fmp.read_rows

OUT = Path(__file__).resolve().parents[1] / ".cache" / "all-detections.json"


def main() -> None:
    empirical = json.loads(EMPIRICAL.read_text(encoding="utf-8"))
    output: dict[str, dict[str, list[list[float | int]]]] = {}

    for region in ("mekong", "amazon", "india", "maritime"):
        epochs = empirical[f"{region}_empirical_epochs"]
        region_out: dict[str, list[list[float | int]]] = {}
        for epoch in epochs:
            year = epoch["year"]
            window = epoch["date_window"]
            files = sorted(
                path
                for path in RAW.glob(f"{region}__*__{window}__5d.csv")
                if "_season" not in path.name
            )
            rows: list[dict] = []
            for path in files:
                rows.extend(read_rows(path))
            if not rows:
                continue
            mark_duplicates(rows)
            region_out[str(year)] = [
                [round(row["lon"], 4), round(row["lat"], 4), row["flags"]]
                for row in rows
            ]
            counted = sum(1 for row in rows if row["flags"] == 0)
            print(f"{region} {year}: {len(rows)} total · {counted} counted")
        output[region] = region_out

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(output, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
