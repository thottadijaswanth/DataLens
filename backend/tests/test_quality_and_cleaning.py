"""Comprehensive tests for Phase 3 data quality analysis, outlier detection, and undoable cleaning."""

from pathlib import Path

from fastapi.testclient import TestClient
import pytest

from app.analytics.ingestion import get_dataset_dir, load_dataframe_snapshot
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
        yield client, test_settings

    app.dependency_overrides.clear()


def _upload_messy_dataset(client: TestClient) -> str:
    csv_data = (
        "customer_id,segment,spend,joined_at,price_str\n"
        "101, Enterprise ,100.0,2024-01-05,$100\n"
        "102,enterprise,110.0,02/10/2024,$200\n"
        "103,SMB,120.0,2024-03-15,$300\n"
        "103,SMB,120.0,2024-03-15,$300\n"
        "104,unknown,,2024-04-20,$400\n"
        "105,SMB,105.0,2024-05-01,$500\n"
        "106,Enterprise,5000.0,2024-06-12,$600\n"
    ).encode("utf-8")

    resp = client.post(
        "/api/datasets/upload",
        files={"file": ("messy.csv", csv_data, "text/csv")},
    )
    assert resp.status_code == 201
    return resp.json()["dataset"]["id"]


def test_quality_analysis_detects_issues_and_both_outlier_methods(isolated_client) -> None:
    """Verify missingness, duplicates, whitespace, case, sentinels, dates, and IQR vs Z-score outliers."""
    client, _ = isolated_client
    dataset_id = _upload_messy_dataset(client)

    # IQR outlier check
    iqr_resp = client.get(f"/api/datasets/{dataset_id}/quality?outlier_method=iqr")
    assert iqr_resp.status_code == 200
    iqr_data = iqr_resp.json()

    assert iqr_data["row_count"] == 7
    assert iqr_data["duplicate_row_count"] == 1
    assert "customer_id" in iqr_data["duplicate_identifier_columns"]
    assert 0 <= iqr_data["score"]["overall_score"] <= 100
    assert len(iqr_data["score"]["factors"]) == 4

    categories = {issue["category"] for issue in iqr_data["issues"]}
    assert "missing_values" in categories
    assert "duplicates" in categories
    assert "whitespace" in categories
    assert "inconsistent_capitalization" in categories
    assert "unexpected_values" in categories
    assert "inconsistent_dates" in categories
    assert "outliers" in categories

    spend_iqr = next(o for o in iqr_data["outliers"] if o["column"] == "spend")
    assert spend_iqr["outlier_count"] == 1
    assert 5000.0 in spend_iqr["sample_outliers"]

    # Z-score check (with threshold 1.8 to catch the 5000.0 extreme value on n=6)
    z_resp = client.get(f"/api/datasets/{dataset_id}/quality?outlier_method=zscore&z_threshold=1.8")
    assert z_resp.status_code == 200
    z_data = z_resp.json()
    spend_z = next(o for o in z_data["outliers"] if o["column"] == "spend")
    assert spend_z["method"] == "zscore"
    assert spend_z["outlier_count"] == 1
    # Outliers must never be deleted automatically
    assert z_data["row_count"] == 7


def test_preview_apply_undo_redo_reset_and_original_immutability(isolated_client) -> None:
    """Verify preview does not mutate data, original stays intact, and undo/redo/reset work."""
    client, settings = isolated_client
    dataset_id = _upload_messy_dataset(client)
    dataset_dir = get_dataset_dir(settings.datasets_dir, dataset_id)

    # 1. Preview duplicate removal (must not change working dataset)
    preview_resp = client.post(
        f"/api/datasets/{dataset_id}/clean/preview",
        json={"operation": "remove_duplicates", "params": {"keep": "first"}},
    )
    assert preview_resp.status_code == 200
    preview = preview_resp.json()
    assert preview["rows_before"] == 7
    assert preview["rows_after"] == 6
    assert len(load_dataframe_snapshot(dataset_dir, version="working")) == 7

    # 2. Apply remove_duplicates (step 1)
    apply1 = client.post(
        f"/api/datasets/{dataset_id}/clean",
        json={"operation": "remove_duplicates", "params": {"keep": "first"}},
    )
    assert apply1.status_code == 200
    d1 = apply1.json()
    assert d1["quality"]["row_count"] == 6
    assert d1["quality"]["duplicate_row_count"] == 0
    assert d1["history"]["current_step_index"] == 1
    assert d1["history"]["can_undo"] is True
    assert d1["history"]["can_redo"] is False

    # 3. Apply trim_whitespace + standardize_case on segment (steps 2 & 3)
    apply2 = client.post(
        f"/api/datasets/{dataset_id}/clean",
        json={"operation": "trim_whitespace", "column": "segment"},
    )
    assert apply2.status_code == 200
    apply3 = client.post(
        f"/api/datasets/{dataset_id}/clean",
        json={"operation": "standardize_case", "column": "segment", "params": {"case_style": "title"}},
    )
    assert apply3.status_code == 200
    d3 = apply3.json()
    assert d3["history"]["current_step_index"] == 3
    assert d3["history"]["comparison"]["original_rows"] == 7
    assert d3["history"]["comparison"]["working_rows"] == 6

    # Original snapshot must still have all 7 unmodified rows
    assert len(load_dataframe_snapshot(dataset_dir, version="original")) == 7

    # 4. Undo back to step 2
    undo_resp = client.post(f"/api/datasets/{dataset_id}/clean/undo")
    assert undo_resp.status_code == 200
    u_data = undo_resp.json()
    assert u_data["history"]["current_step_index"] == 2
    assert u_data["history"]["can_redo"] is True

    # 5. Redo back to step 3
    redo_resp = client.post(f"/api/datasets/{dataset_id}/clean/redo")
    assert redo_resp.status_code == 200
    r_data = redo_resp.json()
    assert r_data["history"]["current_step_index"] == 3
    assert r_data["history"]["can_redo"] is False

    # 6. Reset back to original unmodified dataset
    reset_resp = client.post(f"/api/datasets/{dataset_id}/clean/reset")
    assert reset_resp.status_code == 200
    reset_data = reset_resp.json()
    assert reset_data["quality"]["row_count"] == 7
    assert reset_data["quality"]["duplicate_row_count"] == 1
    assert reset_data["history"]["current_step_index"] == 0
    assert reset_data["history"]["can_undo"] is False


def test_expert_cleaning_operations_reject_recommendation_and_safeguards(isolated_client) -> None:
    """Verify char removal, numeric conversion, date parsing, recommendation reject, and column drop guard."""
    client, _ = isolated_client
    dataset_id = _upload_messy_dataset(client)

    # Remove '$' from price_str, then convert to numeric
    r_chars = client.post(
        f"/api/datasets/{dataset_id}/clean",
        json={"operation": "remove_unwanted_chars", "column": "price_str", "params": {"chars": "$,"}},
    )
    assert r_chars.status_code == 200

    r_num = client.post(
        f"/api/datasets/{dataset_id}/clean",
        json={"operation": "convert_dtype", "column": "price_str", "params": {"target_dtype": "numeric"}},
    )
    assert r_num.status_code == 200

    # Parse mixed date formats in joined_at
    r_date = client.post(
        f"/api/datasets/{dataset_id}/clean",
        json={"operation": "parse_dates", "column": "joined_at"},
    )
    assert r_date.status_code == 200

    # Safeguard: dropping all columns must be rejected cleanly
    r_drop_all = client.post(
        f"/api/datasets/{dataset_id}/clean",
        json={
            "operation": "drop_columns",
            "columns": ["customer_id", "segment", "spend", "joined_at", "price_str"],
        },
    )
    assert r_drop_all.status_code == 400

    # Reject a recommendation and confirm it stays marked rejected
    q_data = client.get(f"/api/datasets/{dataset_id}/quality").json()
    assert len(q_data["recommendations"]) > 0
    rec_id = q_data["recommendations"][0]["id"]

    rej_resp = client.post(f"/api/datasets/{dataset_id}/recommendations/{rec_id}/reject")
    assert rej_resp.status_code == 200

    q_after = client.get(f"/api/datasets/{dataset_id}/quality").json()
    matched = next(r for r in q_after["recommendations"] if r["id"] == rec_id)
    assert matched["rejected"] is True
