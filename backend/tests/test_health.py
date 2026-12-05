"""Tests for the DataLens Phase 1 health check API."""

from fastapi.testclient import TestClient

from app.main import create_app


def test_health_endpoint_returns_healthy_status() -> None:
    """Verify GET /api/health reports healthy service, SQLite DB, and storage."""
    app = create_app()
    with TestClient(app) as client:
        response = client.get("/api/health")

    assert response.status_code == 200
    payload = response.json()
    assert payload["status"] == "healthy"
    assert payload["service"] == "DataLens"
    assert payload["version"] == "0.1.0"
    assert payload["database"]["connected"] is True
    assert payload["database"]["engine"].startswith("SQLite")
    assert payload["storage"]["writable"] is True
    assert payload["storage"]["max_upload_size_mb"] > 0


def test_cors_allows_local_frontend_origin() -> None:
    """Verify CORS headers allow requests from the local Vite dev server."""
    app = create_app()
    with TestClient(app) as client:
        response = client.options(
            "/api/health",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "GET",
            },
        )

    assert response.status_code == 200
    assert response.headers.get("access-control-allow-origin") == "http://localhost:5173"


def test_unknown_route_returns_404() -> None:
    """Verify non-existent endpoints return HTTP 404."""
    app = create_app()
    with TestClient(app) as client:
        response = client.get("/api/does-not-exist")

    assert response.status_code == 404
