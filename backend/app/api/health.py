"""Health check API route."""

from datetime import datetime, timezone
import os

from fastapi import APIRouter, Depends

from app.core.config import Settings, get_settings
from app.database.sqlite import check_database
from app.schemas.health import DatabaseStatus, HealthResponse, StorageStatus

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=HealthResponse, summary="Check backend health")
def health_check(settings: Settings = Depends(get_settings)) -> HealthResponse:
    """Return service health, database connectivity, and storage readiness."""
    settings.ensure_directories()
    db_connected, db_engine = check_database(settings.database_path)
    storage_writable = os.access(settings.temp_dir, os.W_OK)

    overall_status = "healthy" if (db_connected and storage_writable) else "degraded"

    return HealthResponse(
        status=overall_status,
        service=settings.app_name,
        version=settings.app_version,
        environment=settings.environment,
        phase="Full Analytics Platform",
        timestamp=datetime.now(timezone.utc).isoformat(),
        database=DatabaseStatus(connected=db_connected, engine=db_engine),
        storage=StorageStatus(
            writable=storage_writable,
            max_upload_size_mb=settings.max_upload_size_mb,
        ),
    )
