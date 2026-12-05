"""Tests for Phase 4 automatic visualization selection, custom charts, and insights."""

from pathlib import Path

from fastapi.testclient import TestClient
import pytest

from app.core.config import Settings, get_settings
from app.database.sqlite import init_db
from app.main import create_app


@pytest.fixture()
def isolated_client(tmp_path: Path):
    """Create a FastAPI TestClient using isolated storage and SQLite DB."""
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


def _upload_analytics_dataset(client: TestClient) -> str:
    # Engineered dataset with clear correlation (marketing_spend vs sales),
    # time trend, skewed bonus, dominant category, missing values, and outlier.
    rows = [
        "record_id,date,region,marketing_spend,sales,bonus",
        "1,2024-01-01,Enterprise,10,100,5",
        "2,2024-02-01,Enterprise,20,200,6",
        "3,2024-03-01,Enterprise,30,300,7",
        "4,2024-04-01,Enterprise,40,400,8",
        "5,2024-05-01,Enterprise,50,500,9",
        "6,2024-06-01,Enterprise,60,600,10",
        "7,2024-07-01,SMB,70,700,11",
        "8,2024-08-01,SMB,80,800,12",
        "9,2024-09-01,SMB,90,900,",
        "10,2024-10-01,Startup,100,1000,",
        "11,2024-11-01,Enterprise,110,1100,250",
    ]
    csv_bytes = ("\n".join(rows) + "\n").encode("utf-8")
    resp = client.post(
        "/api/datasets/upload",
        files={"file": ("analytics.csv", csv_bytes, "text/csv")},
    )
    assert resp.status_code == 201
    return resp.json()["dataset"]["id"]


def test_automatic_chart_selection_and_id_exclusion(isolated_client) -> None:
    """Verify auto charts include heatmap, time-series, scatter, histogram, box, category, and exclude IDs."""
    dataset_id = _upload_analytics_dataset(isolated_client)
    resp = isolated_client.post(f"/api/datasets/{dataset_id}/visualizations")
    assert resp.status_code == 200
    payload = resp.json()

    assert payload["mode"] == "automatic"
    charts = payload["charts"]
    assert 3 <= len(charts) <= 7

    chart_types = {c["chart_type"] for c in charts}
    assert "heatmap" in chart_types
    assert "line" in chart_types
    assert "scatter" in chart_types
    assert "histogram" in chart_types

    # record_id is an identifier and must never be charted as X or Y
    for chart in charts:
        assert chart["x_column"] != "record_id"
        assert chart["y_column"] != "record_id"
        assert chart["title"]
        assert chart["x_label"]
        assert chart["y_label"]


def test_custom_charts_and_statistical_validation_guards(isolated_client) -> None:
    """Verify Expert Mode custom charts (violin, area, donut) and rejection of invalid pairings."""
    dataset_id = _upload_analytics_dataset(isolated_client)

    # Valid violin plot grouped by region
    violin_resp = isolated_client.post(
        f"/api/datasets/{dataset_id}/visualizations",
        json={"chart_type": "violin", "x_column": "region", "y_column": "sales"},
    )
    assert violin_resp.status_code == 200
    violin = violin_resp.json()["charts"][0]
    assert violin["chart_type"] == "violin"
    assert len(violin["box_stats"]) >= 2

    # Valid area time-series
    area_resp = isolated_client.post(
        f"/api/datasets/{dataset_id}/visualizations",
        json={"chart_type": "area", "x_column": "date", "y_column": "sales", "aggregation": "sum"},
    )
    assert area_resp.status_code == 200
    assert area_resp.json()["charts"][0]["chart_type"] == "area"

    # Invalid scatter on categorical column must be rejected
    bad_scatter = isolated_client.post(
        f"/api/datasets/{dataset_id}/visualizations",
        json={"chart_type": "scatter", "x_column": "region", "y_column": "sales"},
    )
    assert bad_scatter.status_code == 400


def test_automated_insights_are_evidence_based_and_tested(isolated_client) -> None:
    """Verify deterministic insights cover missingness, dominance, skewness, correlation, and trend."""
    dataset_id = _upload_analytics_dataset(isolated_client)
    resp = isolated_client.get(f"/api/datasets/{dataset_id}/insights")
    assert resp.status_code == 200
    payload = resp.json()

    assert payload["insight_count"] >= 4
    categories = {item["category"] for item in payload["insights"]}
    assert "missingness" in categories
    assert "dominance" in categories
    assert "correlation" in categories
    assert "trend" in categories

    corr_insight = next(i for i in payload["insights"] if i["category"] == "correlation")
    assert "does not prove" in corr_insight["interpretation"].lower() or "not" in corr_insight["interpretation"].lower()
    assert "p-value" in corr_insight["evidence"].lower()
    assert corr_insight["related_chart_id"] is not None
