"""NASA LANCE FIRMS Ingestion Adapter Package."""

from .coverage_ledger import (
    VIIRS_SNPP_START_DATE,
    CoverageLedger,
    build_india_snpp_plan,
    sync_india_spots_archive,
    window_key,
)
from .firms_client import (
    BBOX_AMAZON,
    BBOX_INDIA,
    BBOX_INDIA_NORTH,
    BBOX_MARITIME,
    BBOX_MEKONG,
    FIRMSAPIError,
    FIRMSClient,
    FIRMSQuerySpec,
    FIRMSRateLimitError,
    load_env_map_key,
    validate_firms_csv_payload,
)

__all__ = [
    "BBOX_AMAZON",
    "BBOX_INDIA",
    "BBOX_INDIA_NORTH",
    "BBOX_MARITIME",
    "BBOX_MEKONG",
    "VIIRS_SNPP_START_DATE",
    "CoverageLedger",
    "FIRMSAPIError",
    "FIRMSClient",
    "FIRMSQuerySpec",
    "FIRMSRateLimitError",
    "build_india_snpp_plan",
    "load_env_map_key",
    "sync_india_spots_archive",
    "validate_firms_csv_payload",
    "window_key",
]

__author__ = "debbjitttt__ <rossdebb452@gmail.com>"
