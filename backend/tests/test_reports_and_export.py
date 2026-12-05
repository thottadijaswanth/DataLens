"""Tests for Phase 6 CSV/Excel exports and ReportLab PDF report generation."""

from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient
import openpyxl
import pandas as pd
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


def _prepare_dataset_with_cleaning_and_ml(client: TestClient) -> str:
    rows = [
        "id,segment,spend,tenure,converted",
        "1,Enterprise,100,12,Yes",
        "1,Enterprise,100,12,Yes",
        "2,SMB,40,3,No",
        "3,SMB,45,4,No",
        "4,Enterprise,120,15,Yes",
        "5,Enterprise,130,18,Yes",
        "6,SMB,35,2,No",
        "7,SMB,50,5,No",
        "8,Enterprise,110,14,Yes",
        "9,Enterprise,140,20,Yes",
        "10,SMB,42,3,No",
        "11,SMB,48,4,No",
        "12,Enterprise,115,13,Yes",
        "13,Enterprise,125,16,Yes",
        "14,SMB,,2,No",
    ]
    csv_bytes = ("\n".join(rows) + "\n").encode("utf-8")
    upload = client.post(
        "/api/datasets/upload",
        files={"file": ("report_test.csv", csv_bytes, "text/csv")},
    )
    assert upload.status_code == 201
    dataset_id = upload.json()["dataset"]["id"]

    # Apply two cleaning steps: remove duplicate + fill missing spend
    r1 = client.post(
        f"/api/datasets/{dataset_id}/clean",
        json={"operation": "remove_duplicates", "params": {"keep": "first"}},
    )
    assert r1.status_code == 200
    r2 = client.post(
        f"/api/datasets/{dataset_id}/clean",
        json={"operation": "fill_missing_median", "column": "spend"},
    )
    assert r2.status_code == 200

    # Train ML model so optional ML section is populated
    ml = client.post(
        f"/api/datasets/{dataset_id}/ml/train",
        json={"target_column": "converted", "cv_folds": 3},
    )
    assert ml.status_code == 200
    return dataset_id


def test_csv_excel_and_pdf_exports_with_tracking(isolated_client) -> None:
    """Verify CSV, XLSX, and PDF report downloads plus export tracking."""
    dataset_id = _prepare_dataset_with_cleaning_and_ml(isolated_client)

    # 1. Summary check before export
    summary = isolated_client.get(f"/api/datasets/{dataset_id}/reports/summary")
    assert summary.status_code == 200
    s_data = summary.json()
    assert s_data["row_count"] == 14  # duplicate removed
    assert s_data["cleaning_steps_count"] == 2
    assert s_data["has_ml_results"] is True

    # 2. CSV export reflects cleaned working dataset (14 rows, no missing spend)
    csv_resp = isolated_client.get(f"/api/datasets/{dataset_id}/reports?format=csv")
    assert csv_resp.status_code == 200
    assert "text/csv" in csv_resp.headers["content-type"]
    exported_df = pd.read_csv(BytesIO(csv_resp.content))
    assert len(exported_df) == 14
    assert int(exported_df["spend"].isna().sum()) == 0

    # 3. Excel XLSX export is a valid workbook with 14 data rows
    xlsx_resp = isolated_client.get(f"/api/datasets/{dataset_id}/reports?format=xlsx")
    assert xlsx_resp.status_code == 200
    wb = openpyxl.load_workbook(BytesIO(xlsx_resp.content))
    ws = wb.active
    assert ws.max_row == 15  # 1 header + 14 rows

    # 4. PDF report contains valid PDF header and substantial rendered content
    pdf_resp = isolated_client.get(f"/api/datasets/{dataset_id}/reports?format=pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content.startswith(b"%PDF-")
    assert len(pdf_resp.content) > 4000

    # 5. Export count updated in workspace list & summary
    list_data = isolated_client.get("/api/datasets").json()
    assert list_data["total_reports_exported"] == 3

    summary_after = isolated_client.get(f"/api/datasets/{dataset_id}/reports/summary").json()
    assert len(summary_after["recent_exports"]) == 3

    # 6. Unsupported format rejected
    bad_fmt = isolated_client.get(f"/api/datasets/{dataset_id}/reports?format=docx")
    assert bad_fmt.status_code == 422
