"""Tests for India fire spots ingestion, coverage ledger, grid filtering, and walk-forward CV."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "packages" / "firms-ingestion" / "src"))
sys.path.insert(0, str(ROOT / "packages" / "harmonization-core" / "src"))
sys.path.insert(0, str(ROOT / "apps" / "benchmark-cli" / "src"))

from benchmark_cli.india_spots import (
    detect_persistent_industrial_cells,
    evaluate_walk_forward_month,
    is_near_static_source,
    is_valid_snpp_filename,
    parse_snpp_csv_files,
    snap_to_cell,
    wilson_interval,
)
from firms_ingestion import (
    FIRMSAPIError,
    FIRMSClient,
    FIRMSQuerySpec,
    FIRMSRateLimitError,
    sync_india_spots_archive,
    validate_firms_csv_payload,
)
from firms_ingestion.coverage_ledger import build_india_snpp_plan as make_snpp_plan


class TestFirmsIngestionStrictness(unittest.TestCase):
    def test_validate_payload_distinguishes_zero_rows_from_errors(self) -> None:
        valid_zero, count_zero = validate_firms_csv_payload(
            "latitude,longitude,brightness,scan,track,acq_date,acq_time,satellite,confidence,version,bright_t31,frp,daynight\n"
        )
        self.assertTrue(valid_zero)
        self.assertEqual(count_zero, 0)

        with self.assertRaises(FIRMSAPIError):
            validate_firms_csv_payload("Invalid MAP_KEY.")
        with self.assertRaises(FIRMSRateLimitError):
            validate_firms_csv_payload("Exceeding allowed number of transactions.")
        with self.assertRaises(FIRMSAPIError):
            validate_firms_csv_payload("<html><body>Error 500</body></html>")
        with self.assertRaises(FIRMSAPIError):
            validate_firms_csv_payload("")

    def test_plan_starts_at_snpp_launch_date(self) -> None:
        specs = make_snpp_plan(start_year=2012, end_year=2012, day_range=5)
        self.assertTrue(all((s.start_date or "") >= "2012-01-20" for s in specs))
        self.assertTrue(all(s.source == "VIIRS_SNPP_SP" for s in specs))

    def test_ledger_marks_failures_missing_and_resumes_cleanly(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            ledger_path = tmp_path / "spots_coverage.json"
            client = FIRMSClient(map_key="TESTKEY123", cache_dir=tmp_path)

            s_ok = FIRMSQuerySpec("india_spots", "VIIRS_SNPP_SP", "68,8,101,35", 5, "2020-11-05")
            s_zero = FIRMSQuerySpec("india_spots", "VIIRS_SNPP_SP", "68,8,101,35", 5, "2020-07-15")
            s_fail = FIRMSQuerySpec("india_spots", "VIIRS_SNPP_SP", "68,8,101,35", 5, "2020-11-10")

            resp_ok = MagicMock(status_code=200, text="latitude,longitude,acq_date\n30.0,75.5,2020-11-06\n")
            resp_zero = MagicMock(status_code=200, text="latitude,longitude,acq_date\n")
            resp_err = MagicMock(status_code=200, text="Invalid MAP_KEY TESTKEY123")

            client.session.get = MagicMock(side_effect=[resp_ok, resp_zero, resp_err])  # type: ignore[method-assign]
            ledger = sync_india_spots_archive(
                client, [s_ok, s_zero, s_fail], ledger_path, pause_sec=0.0
            )
            self.assertEqual(ledger.status_for(s_ok), "ok")
            self.assertEqual(ledger.status_for(s_zero), "checked_zero")
            self.assertEqual(ledger.status_for(s_fail), "missing")
            # Secret redacted from ledger error
            saved = ledger_path.read_text(encoding="utf-8")
            self.assertNotIn("TESTKEY123", saved)

            # Second sync skips ok/checked_zero and retries only missing
            resp_ok2 = MagicMock(status_code=200, text="latitude,longitude,acq_date\n30.1,75.6,2020-11-11\n")
            client.session.get = MagicMock(side_effect=[resp_ok2])  # type: ignore[method-assign]
            ledger2 = sync_india_spots_archive(
                client, [s_ok, s_zero, s_fail], ledger_path, pause_sec=0.0
            )
            self.assertEqual(client.session.get.call_count, 1)
            self.assertEqual(ledger2.status_for(s_fail), "ok")


class TestIndiaSpotsCalibration(unittest.TestCase):
    def test_snap_to_cell_and_sensor_filter(self) -> None:
        self.assertEqual(snap_to_cell(29.974, 75.598), (29.975, 75.595))
        self.assertEqual(snap_to_cell(14.100, 77.200), (14.105, 77.205))
        self.assertTrue(is_valid_snpp_filename(Path("india__VIIRS_SNPP_SP__2020-11-05__5d.csv")))
        self.assertFalse(is_valid_snpp_filename(Path("india__VIIRS_NOAA20_SP__2020-11-05__5d.csv")))
        self.assertFalse(is_valid_snpp_filename(Path("india__MODIS_SP__2020-11-05__5d.csv")))

    def test_static_source_and_persistence_filtering(self) -> None:
        self.assertTrue(is_near_static_source(28.605, 77.205))  # Delhi NCR
        self.assertFalse(is_near_static_source(29.975, 75.595))

        with tempfile.TemporaryDirectory() as tmp:
            p = Path(tmp) / "india__VIIRS_SNPP_SP__2024-01-01__5d.csv"
            p.write_text(
                "latitude,longitude,acq_date,acq_time,type,daynight\n"
                "29.975,75.595,2024-11-06,0800,0,D\n"
                "29.985,75.605,2024-11-06,0800,2,D\n"
                "28.601,77.201,2024-11-06,0800,0,D\n",
                encoding="utf-8",
            )
            recs = parse_snpp_csv_files([p])
            self.assertEqual(len(recs), 1)
            self.assertEqual((recs[0].lat, recs[0].lon), (29.975, 75.595))

            # Persistent industrial cell (>= 5 distinct months in well-covered year)
            cov = {(2024, m): "complete" for m in range(1, 13)}
            from benchmark_cli.india_spots import SpotRecord

            multi_recs = [
                SpotRecord(30.105, 75.105, f"2024-{m:02d}-10", 2024, m, 1, "D")
                for m in range(1, 6)
            ] + recs
            persistent = detect_persistent_industrial_cells(multi_recs, cov)
            self.assertIn((30.105, 75.105), persistent)
            self.assertNotIn((29.975, 75.595), persistent)

    def test_walk_forward_cv_gates_and_no_leakage(self) -> None:
        # Construct 60 cells across 2012..2025: 40 high-repeat, 20 low-repeat
        years = list(range(2012, 2026))
        cell_years: dict[tuple[float, float], set[int]] = {}
        for i in range(40):
            yrs = {2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025}
            if i % 3 == 0:
                yrs.discard(2023)
            cell_years[(30.005 + i * 0.01, 75.005)] = yrs
        for i in range(40):
            cell_years[(31.005 + i * 0.01, 75.005)] = {2015, 2018}

        summary, entries, _ = evaluate_walk_forward_month(
            cell_years,
            years,
            state_slug_str="teststate",
            state_id="state-TEST",
            month=11,
        )
        self.assertTrue(summary["reliable"])
        self.assertGreater(summary["capture_pct"], 80.0)
        self.assertTrue(entries["teststate|11|1-2"]["reliable"])
        self.assertFalse(entries["teststate|11|5-6"]["reliable"])
        self.assertEqual(entries["teststate|11|5-6"]["suppress_reason"], "too_few_events")

        lo, hi = wilson_interval(29, 100)
        self.assertLess(lo, 0.29)
        self.assertGreater(hi, 0.29)

    def test_exported_spots_artifacts_contract(self) -> None:
        spots_dir = ROOT / "apps" / "workbench" / "public" / "spots"
        cal_path = spots_dir / "calibration.json"
        if not cal_path.exists():
            self.skipTest("spots artifacts not generated")
        cal = json.loads(cal_path.read_text(encoding="utf-8"))
        self.assertEqual(cal["sensor"], "VIIRS_SNPP_SP")
        self.assertTrue(cal["months"]["punjab|11"]["reliable"])
        self.assertFalse(cal["months"]["maharashtra|11"]["reliable"])
        self.assertEqual(cal["months"]["maharashtra|11"]["suppress_reason"], "low_historical_capture")
        self.assertFalse(cal["months"]["punjab|3"]["reliable"])
        self.assertEqual(cal["months"]["punjab|3"]["suppress_reason"], "insufficient_multiyear_coverage")

        punjab = json.loads((spots_dir / "punjab.json").read_text(encoding="utf-8"))
        self.assertTrue(any(s["district_name"] for s in punjab["spots"][:20]))


if __name__ == "__main__":
    unittest.main()
