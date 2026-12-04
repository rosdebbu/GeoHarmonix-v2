"""Completeness ledger and resumable India VIIRS_SNPP_SP archive planner.

Distinguishes verified zero-fire windows (``checked_zero``) from failed or
unfetched windows (``missing``) so missing archive slices are never silently
treated as zero-fire years.
"""

from __future__ import annotations

import json
import time
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Any

from .firms_client import (
    BBOX_INDIA,
    FIRMSAPIError,
    FIRMSClient,
    FIRMSQuerySpec,
    FIRMSRateLimitError,
    _redact_secret,
)

# VIIRS Suomi-NPP Science Processing continuous archive start date.
VIIRS_SNPP_START_DATE = date(2012, 1, 20)


def window_key(spec: FIRMSQuerySpec) -> str:
    """Stable lookup key for a query window in spots_coverage.json."""
    return f"{spec.source}|{spec.start_date or 'latest'}|{spec.day_range}|{spec.bbox}"


def build_india_snpp_plan(
    start_year: int = 2012,
    end_year: int = 2025,
    day_range: int = 5,
    bbox: str = BBOX_INDIA,
    region_tag: str = "india_spots",
    source: str = "VIIRS_SNPP_SP",
) -> list[FIRMSQuerySpec]:
    """Build a continuous multi-year VIIRS_SNPP_SP query plan across 12 months.

    Uses 5-day pentad-aligned windows (73 per 365-day year) or 10-day windows
    when ``day_range == 10``, skipping windows that end before ``2012-01-20``.
    """
    if day_range < 1 or day_range > 10:
        raise ValueError("FIRMS area API day_range must be between 1 and 10")

    specs: list[FIRMSQuerySpec] = []
    for year in range(start_year, end_year + 1):
        jan1 = date(year, 1, 1)
        year_end = date(year, 12, 31)
        cur = jan1
        while cur <= year_end:
            span = min(day_range, (year_end - cur).days + 1)
            win_end = cur + timedelta(days=span - 1)
            if source == "VIIRS_SNPP_SP" and win_end < VIIRS_SNPP_START_DATE:
                cur = cur + timedelta(days=span)
                continue
            effective_start = cur
            effective_span = span
            if source == "VIIRS_SNPP_SP" and cur < VIIRS_SNPP_START_DATE:
                effective_start = VIIRS_SNPP_START_DATE
                effective_span = (win_end - effective_start).days + 1

            specs.append(
                FIRMSQuerySpec(
                    region_tag=region_tag,
                    source=source,
                    bbox=bbox,
                    day_range=effective_span,
                    start_date=effective_start.isoformat(),
                )
            )
            cur = cur + timedelta(days=span)
    return specs


class CoverageLedger:
    """Persistent JSON completeness ledger (`spots_coverage.json`)."""

    def __init__(self, path: Path) -> None:
        self.path = path
        self.entries: dict[str, dict[str, Any]] = {}
        if path.exists():
            payload = json.loads(path.read_text(encoding="utf-8"))
            for row in payload.get("windows", []):
                key = row.get("key")
                if isinstance(key, str):
                    self.entries[key] = row

    def record(self, spec: FIRMSQuerySpec, entry: dict[str, Any]) -> None:
        key = window_key(spec)
        self.entries[key] = {
            "key": key,
            "region_tag": spec.region_tag,
            "window_start": spec.start_date or "latest",
            "day_range": spec.day_range,
            "source": spec.source,
            "bbox": spec.bbox,
            "http_status": entry.get("http_status"),
            "header_valid": bool(entry.get("header_valid", False)),
            "row_count": entry.get("row_count"),
            "status": entry.get("status", "missing"),
            "sha256": entry.get("sha256"),
            "filename": spec.cache_filename,
            "error": entry.get("error"),
            "updated_at": datetime.now(UTC).isoformat(),
        }

    def status_for(self, spec: FIRMSQuerySpec) -> str:
        row = self.entries.get(window_key(spec))
        if not row:
            return "missing"
        return str(row.get("status") or "missing")

    def summary(self) -> dict[str, int]:
        counts = {"ok": 0, "checked_zero": 0, "missing": 0}
        for row in self.entries.values():
            st = str(row.get("status") or "missing")
            counts[st] = counts.get(st, 0) + 1
        counts["total"] = len(self.entries)
        return counts

    def save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        ordered = [self.entries[k] for k in sorted(self.entries)]
        payload = {
            "version": 1,
            "updated_at": datetime.now(UTC).isoformat(),
            "summary": self.summary(),
            "windows": ordered,
        }
        tmp = self.path.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
        tmp.replace(self.path)


def sync_india_spots_archive(
    client: FIRMSClient,
    specs: list[FIRMSQuerySpec],
    ledger_path: Path,
    *,
    pause_sec: float = 0.45,
    force_refresh: bool = False,
    save_every: int = 20,
    max_rate_limit_retries: int = 2,
) -> CoverageLedger:
    """Download ``specs`` into ``client.cache_dir`` and persist ``spots_coverage.json``.

    Resumes cleanly across interrupted runs: windows already recorded as ``ok``
    or ``checked_zero`` are skipped unless ``force_refresh=True``. Any HTTP
    failure or non-CSV response is recorded as ``missing`` for later retry.
    """
    ledger = CoverageLedger(ledger_path)
    processed = 0

    for spec in specs:
        current = ledger.status_for(spec)
        if not force_refresh and current in ("ok", "checked_zero"):
            continue

        attempts = 0
        while True:
            try:
                _, record = client.fetch_area_csv_with_status(
                    spec, force_refresh=force_refresh
                )
                ledger.record(spec, record)
                break
            except FIRMSRateLimitError as exc:
                attempts += 1
                if attempts <= max_rate_limit_retries:
                    time.sleep(min(60.0, 5.0 * attempts))
                    continue
                ledger.record(
                    spec,
                    {
                        "http_status": 429,
                        "header_valid": False,
                        "row_count": None,
                        "status": "missing",
                        "error": _redact_secret(str(exc), client.map_key),
                    },
                )
                break
            except FIRMSAPIError as exc:
                ledger.record(
                    spec,
                    {
                        "http_status": None,
                        "header_valid": False,
                        "row_count": None,
                        "status": "missing",
                        "error": _redact_secret(str(exc), client.map_key),
                    },
                )
                break

        processed += 1
        if processed % max(1, save_every) == 0:
            ledger.save()
        if pause_sec > 0:
            time.sleep(pause_sec)

    ledger.save()
    return ledger
