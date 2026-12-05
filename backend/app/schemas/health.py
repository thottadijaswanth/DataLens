"""Pydantic schemas for the health check endpoint."""

from pydantic import BaseModel


class DatabaseStatus(BaseModel):
    """Database connectivity status."""

    connected: bool
    engine: str


class StorageStatus(BaseModel):
    """Local temporary storage status and upload constraints."""

    writable: bool
    max_upload_size_mb: int


class HealthResponse(BaseModel):
    """Response payload for GET /api/health."""

    status: str
    service: str
    version: str
    environment: str
    phase: str
    timestamp: str
    database: DatabaseStatus
    storage: StorageStatus
