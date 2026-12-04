"""CLI to download the 2012-2025 India VIIRS_SNPP_SP archive with a completeness ledger.

Stores downloads in gitignored ``data/raw_spots/`` (never ``data/raw/``) and
writes ``data/raw_spots/spots_coverage.json`` so failed pulls are tracked as
``missing`` and retried without corrupting zero-fire accounting.

Usage:
    uv run python -m benchmark_cli.fetch_india_spots --start-year 2012 --end-year 2025
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
sys.path.insert(0, str(ROOT / "packages" / "firms-ingestion" / "src"))

from firms_ingestion import (
    BBOX_INDIA,
    CoverageLedger,
    FIRMSClient,
    build_india_snpp_plan,
    sync_india_spots_archive,
)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Download India VIIRS_SNPP_SP archive into data/raw_spots/ with coverage ledger."
    )
    parser.add_argument("--start-year", type=int, default=2012)
    parser.add_argument("--end-year", type=int, default=2025)
    parser.add_argument("--day-range", type=int, default=5, choices=(5, 10))
    parser.add_argument("--bbox", type=str, default=BBOX_INDIA)
    parser.add_argument("--pause-sec", type=float, default=0.45)
    parser.add_argument("--force-refresh", action="store_true")
    parser.add_argument(
        "--verify-only",
        action="store_true",
        help="Inspect spots_coverage.json without calling the FIRMS API.",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=ROOT / "data" / "raw_spots",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    out_dir: Path = args.out_dir
    ledger_path = out_dir / "spots_coverage.json"
    specs = build_india_snpp_plan(
        start_year=args.start_year,
        end_year=args.end_year,
        day_range=args.day_range,
        bbox=args.bbox,
    )

    if args.verify_only:
        ledger = CoverageLedger(ledger_path)
        counts = {"ok": 0, "checked_zero": 0, "missing": 0}
        for spec in specs:
            st = ledger.status_for(spec)
            counts[st] = counts.get(st, 0) + 1
        print(
            f"Plan windows={len(specs)} | ok={counts['ok']} "
            f"checked_zero={counts['checked_zero']} missing={counts['missing']}"
        )
        return 0 if counts["missing"] == 0 else 1

    client = FIRMSClient(cache_dir=out_dir)
    ledger = sync_india_spots_archive(
        client,
        specs,
        ledger_path,
        pause_sec=args.pause_sec,
        force_refresh=args.force_refresh,
    )
    summary = ledger.summary()
    print(
        f"Sync complete ({ledger_path}): total={summary.get('total', 0)} "
        f"ok={summary.get('ok', 0)} checked_zero={summary.get('checked_zero', 0)} "
        f"missing={summary.get('missing', 0)}"
    )
    return 0 if summary.get("missing", 0) == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
