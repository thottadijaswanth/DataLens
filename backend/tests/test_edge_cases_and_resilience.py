"""Phase 7 resilience and edge-case tests across the full DataLens pipeline."""

from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient
import openpyxl
import pytest

from app.core.config import Settings, get_settings
from app.database.sqlite import init_db
from app.main import create_app


@pytest.fixture()
def isolated_client(tmp_path: Path):
    """Create a FastAPI TestClient with isolated storage and SQLite DB."""
    test_settings = Settings(
        storage_dir=tmp_path / "storage",
        temp_dir=tmp_path / "storage" / "temp",
        datasets_dir=tmp_path / "storage" / "datasets",
        database_path=tmp_path / "storage" / "datalens.db",
        max_upload_size_mb=5,
        max_rows_limit=500,
        max_columns_limit=50,
    )
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: test_settings
    test_settings.ensure_directories()
    init_db(test_settings.database_path)

    with TestClient(app) as client:
        yield client

    app.dependency_overrides.clear()


def test_single_row_dataset_survives_entire_pipeline(isolated_client) -> None:
    """Verify a minimal 1-row dataset works across upload, quality, charts, insights, stats, and PDF."""
    csv_bytes = b"id,category,amount\n1,Retail,99.5\n"
    up = isolated_client.post(
        "/api/datasets/upload",
        files={"file": ("one_row.csv", csv_bytes, "text/csv")},
    )
    assert up.status_code == 201
    did = up.json()["dataset"]["id"]

    assert isolated_client.get(f"/api/datasets/{did}/quality").status_code == 200
    assert isolated_client.post(f"/api/datasets/{did}/visualizations").status_code == 200
    assert isolated_client.get(f"/api/datasets/{did}/insights").status_code == 200
    assert isolated_client.post(f"/api/datasets/{did}/statistics").status_code == 200

    # ML must refuse cleanly with 400 (too few rows), never crash with 500
    ml_resp = isolated_client.post(
        f"/api/datasets/{did}/ml/train",
        json={"target_column": "amount"},
    )
    assert ml_resp.status_code == 400

    pdf = isolated_client.get(f"/api/datasets/{did}/reports?format=pdf")
    assert pdf.status_code == 200
    assert pdf.content.startswith(b"%PDF-")


def test_all_null_column_and_constant_column_edge_cases(isolated_client) -> None:
    """Verify datasets with 100% null columns, constant numbers, and whitespace strings do not crash."""
    csv_bytes = (
        "id,empty_col,constant_num,label\n"
        "1,,42,Alpha\n"
        "2,,42,Alpha\n"
        "3,,42,Beta\n"
        "4,,42,Alpha\n"
        "5,,42,Beta\n"
    ).encode("utf-8")

    up = isolated_client.post(
        "/api/datasets/upload",
        files={"file": ("edge.csv", csv_bytes, "text/csv")},
    )
    assert up.status_code == 201
    did = up.json()["dataset"]["id"]
    profile = up.json()["profile"]

    cols = {c["name"]: c for c in profile["columns"]}
    assert cols["empty_col"]["missing_percentage"] == 100.0
    assert cols["constant_num"]["numeric_stats"]["std"] == 0.0
    assert cols["constant_num"]["numeric_stats"]["iqr"] == 0.0

    q = isolated_client.get(f"/api/datasets/{did}/quality")
    assert q.status_code == 200

    viz = isolated_client.post(f"/api/datasets/{did}/visualizations")
    assert viz.status_code == 200

    ins = isolated_client.get(f"/api/datasets/{did}/insights")
    assert ins.status_code == 200
    assert any(i["category"] == "variation" for i in ins.json()["insights"])

    stats = isolated_client.post(f"/api/datasets/{did}/statistics")
    assert stats.status_code == 200

    pdf = isolated_client.get(f"/api/datasets/{did}/reports?format=pdf")
    assert pdf.status_code == 200
    assert pdf.content.startswith(b"%PDF-")


def test_header_only_csv_and_blank_excel_sheet_rejected_cleanly(isolated_client) -> None:
    """Verify header-only CSV (0 data rows) and blank Excel sheets return HTTP 400."""
    r_csv = isolated_client.post(
        "/api/datasets/upload",
        files={"file": ("headers_only.csv", b"a,b,c\n", "text/csv")},
    )
    assert r_csv.status_code == 400

    wb = openpyxl.Workbook()
    buf = BytesIO()
    wb.save(buf)
    r_xlsx = isolated_client.post(
        "/api/datasets/upload",
        files={
            "file": (
                "blank.xlsx",
                buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert r_xlsx.status_code == 400


def test_invalid_dataset_id_path_traversal_blocked(isolated_client) -> None:
    """Verify non-UUID dataset IDs are rejected across all endpoints."""
    for url in (
        "/api/datasets/not-a-uuid",
        "/api/datasets/not-a-uuid/quality",
        "/api/datasets/not-a-uuid/insights",
        "/api/datasets/not-a-uuid/reports?format=pdf",
    ):
        resp = isolated_client.get(url)
        assert resp.status_code == 400
