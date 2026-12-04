"""NASA LANCE FIRMS REST API and Open Archive Ingestion Adapter.

Implements paced, cached querying against NASA FIRMS endpoints while respecting
the 5,000 transactions per 10-minute interval rate limit.
"""

from __future__ import annotations

import hashlib
import os
import time
from dataclasses import dataclass
from io import StringIO
from pathlib import Path
from typing import Any

import pandas as pd
import requests

# Canonical Case Study Bounding Boxes (west,south,east,north)
BBOX_MEKONG = "100.0,8.5,109.5,23.5"  # Vietnam incl. the Mekong Delta, Laos, Cambodia, E. Thailand
BBOX_AMAZON = "-62.0,-14.0,-50.0,-4.0"  # Southern Amazon Arc of Deforestation (Mato Grosso / Para)
BBOX_INDIA = "68.0,8.0,101.2,35.5"  # South Asia: India, Bangladesh and Myanmar (Indo-Gangetic Plain to the Irrawaddy)
BBOX_MARITIME = "95.0,-11.5,141.0,21.0"  # Maritime SE Asia: Indonesia, Malaysia, Singapore, Brunei, Philippines, Timor-Leste (the box also holds some mainland-edge fires)
BBOX_INDIA_NORTH = "73.0,28.0,80.0,32.5"  # North-Western India (Punjab, Haryana, NCR Agricultural Burning Belt)

FIRMS_API_BASE = "https://firms.modaps.eosdis.nasa.gov/api"
FIRMS_OPEN_CSV_BASE = "https://firms.modaps.eosdis.nasa.gov/data/active_fire"


class FIRMSAPIError(RuntimeError):
    """Raised when NASA FIRMS returns an HTTP error or non-CSV error payload."""


class FIRMSRateLimitError(FIRMSAPIError):
    """Raised when NASA FIRMS signals rate limiting / transaction exhaustion."""


@dataclass(frozen=True)
class FIRMSQuerySpec:
    """Specification for a single historical or near-real-time FIRMS area request."""

    region_tag: str
    source: str
    bbox: str
    day_range: int
    start_date: str | None = None  # YYYY-MM-DD; None fetches latest NRT window

    @property
    def cache_filename(self) -> str:
        date_part = self.start_date if self.start_date else "latest"
        return f"{self.region_tag}__{self.source}__{date_part}__{self.day_range}d.csv"


def _redact_secret(text: str, secret: str | None) -> str:
    if not secret:
        return text
    return text.replace(secret, "***")


def validate_firms_csv_payload(text: str) -> tuple[bool, int]:
    """Validate a FIRMS CSV response body and return ``(header_valid, row_count)``.

    Raises ``FIRMSRateLimitError`` or ``FIRMSAPIError`` for empty, HTML, or
    API error-text replies instead of treating them as zero-fire windows.
    """
    stripped = text.strip()
    if not stripped:
        raise FIRMSAPIError("Empty response from NASA FIRMS")

    lines = [line for line in stripped.splitlines() if line.strip()]
    header = lines[0].strip()
    header_lower = header.lower()

    if any(
        token in header_lower
        for token in ("exceeding", "rate limit", "too many requests", "transactions")
    ):
        raise FIRMSRateLimitError(f"FIRMS rate limit response: {header[:160]}")

    if (
        header_lower.startswith("<")
        or "invalid" in header_lower
        or "error" in header_lower
    ):
        raise FIRMSAPIError(f"FIRMS error payload: {header[:160]}")

    columns = [col.strip().lower() for col in header.split(",")]
    if "latitude" not in columns or "longitude" not in columns:
        raise FIRMSAPIError(
            f"Malformed FIRMS CSV header (missing latitude/longitude): {header[:160]}"
        )

    return True, max(0, len(lines) - 1)


def load_env_map_key(env_path: Path | None = None) -> str:
    """Load FIRMS_MAP_KEY from environment or workspace .env file."""
    if os.environ.get("FIRMS_MAP_KEY"):
        return os.environ["FIRMS_MAP_KEY"].strip()

    candidates = [
        env_path,
        Path.cwd() / ".env",
        Path(__file__).resolve().parents[4] / ".env",
    ]
    for path in candidates:
        if path and path.exists():
            for line in path.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if line.startswith("FIRMS_MAP_KEY="):
                    return line.split("=", 1)[1].strip().strip('"').strip("'")
    raise ValueError("FIRMS_MAP_KEY not found in environment or .env")


class FIRMSClient:
    """Adapter for NASA LANCE FIRMS REST API and Open CSV endpoints with disk caching."""

    def __init__(
        self,
        map_key: str | None = None,
        cache_dir: Path | None = None,
        min_request_interval_sec: float = 0.35,
        timeout_sec: int = 30,
    ) -> None:
        self.map_key = map_key or load_env_map_key()
        self.cache_dir = cache_dir or (
            Path(__file__).resolve().parents[4] / "data" / "raw"
        )
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.min_request_interval_sec = min_request_interval_sec
        self.timeout_sec = timeout_sec
        self._last_request_ts = 0.0
        self.session = requests.Session()
        self.session.headers.update(
            {
                "User-Agent": (
                    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
                ),
                "Accept": "text/csv,text/plain,*/*",
            }
        )

    def _pace(self) -> None:
        elapsed = time.monotonic() - self._last_request_ts
        if elapsed < self.min_request_interval_sec:
            time.sleep(self.min_request_interval_sec - elapsed)
        self._last_request_ts = time.monotonic()

    def check_data_availability(self, force_refresh: bool = False) -> pd.DataFrame:
        """Query /api/data_availability/csv/{MAP_KEY}/all to verify sensor date ranges."""
        cache_file = self.cache_dir / "firms_data_availability.csv"
        if cache_file.exists() and not force_refresh:
            return pd.read_csv(cache_file)

        self._pace()
        url = f"{FIRMS_API_BASE}/data_availability/csv/{self.map_key}/all"
        resp = self.session.get(url, timeout=self.timeout_sec)
        resp.raise_for_status()
        text = resp.text.strip()
        cache_file.write_text(text + "\n", encoding="utf-8")
        return pd.read_csv(StringIO(text))

    def _build_area_url(self, spec: FIRMSQuerySpec) -> str:
        if spec.start_date:
            return (
                f"{FIRMS_API_BASE}/area/csv/{self.map_key}/{spec.source}/"
                f"{spec.bbox}/{spec.day_range}/{spec.start_date}"
            )
        return (
            f"{FIRMS_API_BASE}/area/csv/{self.map_key}/{spec.source}/"
            f"{spec.bbox}/{spec.day_range}"
        )

    def fetch_area_csv_with_status(
        self, spec: FIRMSQuerySpec, force_refresh: bool = False
    ) -> tuple[pd.DataFrame, dict[str, Any]]:
        """Fetch active-fire CSV and return ``(DataFrame, coverage_record)``.

        Validates CSV headers strictly so API errors or rate-limit messages
        raise ``FIRMSAPIError`` / ``FIRMSRateLimitError`` instead of silently
        returning an empty DataFrame. A valid CSV header with zero rows returns
        status ``"checked_zero"``.
        """
        cache_file = (self.cache_dir / Path(spec.cache_filename).name).resolve()
        if self.cache_dir.resolve() not in cache_file.parents:
            raise ValueError("cache filename escapes cache_dir")

        if cache_file.exists() and not force_refresh:
            content = cache_file.read_text(encoding="utf-8")
            header_valid, row_count = validate_firms_csv_payload(content)
            digest = hashlib.sha256(cache_file.read_bytes()).hexdigest()
            df = pd.read_csv(StringIO(content))
            df["region_tag"] = spec.region_tag
            df["source_code"] = spec.source
            return df, {
                "window_start": spec.start_date or "latest",
                "day_range": spec.day_range,
                "source": spec.source,
                "bbox": spec.bbox,
                "http_status": 200,
                "header_valid": header_valid,
                "row_count": row_count,
                "status": "ok" if row_count > 0 else "checked_zero",
                "sha256": digest,
                "filename": cache_file.name,
                "cached": True,
            }

        self._pace()
        url = self._build_area_url(spec)
        try:
            resp = self.session.get(url, timeout=self.timeout_sec)
            http_status = resp.status_code
            if http_status == 429:
                raise FIRMSRateLimitError("HTTP 429 rate limited by NASA FIRMS")
            resp.raise_for_status()
        except FIRMSAPIError:
            raise
        except requests.RequestException as exc:
            raise FIRMSAPIError(
                _redact_secret(f"FIRMS request failed: {exc}", self.map_key)
            ) from exc

        text = resp.text.strip()
        header_valid, row_count = validate_firms_csv_payload(text)
        payload = text + "\n"
        cache_file.write_text(payload, encoding="utf-8")
        digest = hashlib.sha256(cache_file.read_bytes()).hexdigest()
        df = pd.read_csv(StringIO(payload))
        df["region_tag"] = spec.region_tag
        df["source_code"] = spec.source
        return df, {
            "window_start": spec.start_date or "latest",
            "day_range": spec.day_range,
            "source": spec.source,
            "bbox": spec.bbox,
            "http_status": http_status,
            "header_valid": header_valid,
            "row_count": row_count,
            "status": "ok" if row_count > 0 else "checked_zero",
            "sha256": digest,
            "filename": cache_file.name,
            "cached": False,
        }

    def fetch_area_csv(
        self, spec: FIRMSQuerySpec, force_refresh: bool = False
    ) -> pd.DataFrame:
        """Fetch active fire Thermal Detections for a bounding box and date window."""
        df, _ = self.fetch_area_csv_with_status(spec, force_refresh=force_refresh)
        return df

    def fetch_open_7d_feed(self, sensor_path: str, filename: str) -> pd.DataFrame:
        """Fetch direct 7-day regional CSV feed (no API transaction cost)."""
        cache_file = self.cache_dir / f"open7d__{filename}"
        if cache_file.exists():
            content = cache_file.read_text(encoding="utf-8")
            validate_firms_csv_payload(content)
            return pd.read_csv(StringIO(content))

        self._pace()
        url = f"{FIRMS_OPEN_CSV_BASE}/{sensor_path}/csv/{filename}"
        resp = self.session.get(url, timeout=self.timeout_sec)
        resp.raise_for_status()
        text = resp.text.strip()
        validate_firms_csv_payload(text)
        cache_file.write_text(text + "\n", encoding="utf-8")
        return pd.read_csv(StringIO(text))

    def fetch_batch_progressively(
        self,
        specs: list[FIRMSQuerySpec],
        pause_between_specs_sec: float = 0.5,
    ) -> dict[str, int]:
        """Fetch a list of FIRMSQuerySpecs progressively with caching and status counts."""
        summary: dict[str, int] = {}
        for spec in specs:
            try:
                df = self.fetch_area_csv(spec)
                summary[spec.cache_filename] = len(df)
                time.sleep(pause_between_specs_sec)
            except Exception as exc:  # noqa: BLE001
                summary[spec.cache_filename] = -1
                safe_msg = _redact_secret(str(exc), self.map_key)
                print(f"[WARN] Failed {spec.cache_filename}: {safe_msg}")
        return summary
