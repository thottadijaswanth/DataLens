"""Tests for Phase 5 statistical testing and Scikit-learn machine learning pipelines."""

from pathlib import Path

from fastapi.testclient import TestClient
import numpy as np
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
        max_rows_limit=1000,
        max_columns_limit=50,
    )
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: test_settings
    test_settings.ensure_directories()
    init_db(test_settings.database_path)

    with TestClient(app) as client:
        yield client

    app.dependency_overrides.clear()


def _upload_ml_and_stats_dataset(client: TestClient) -> str:
    rng = np.random.default_rng(42)
    lines = ["user_id,plan,region,before_score,after_score,tenure_months,spend,churned"]
    for i in range(1, 61):
        plan = "Pro" if i % 2 == 0 else "Free"
        region = ["North", "South", "West"][i % 3]
        before = 50 + (i % 10) + float(rng.normal(0, 1.5))
        after = before + (12.0 if plan == "Pro" else 2.0) + float(rng.normal(0, 1.5))
        tenure = 1 + (i % 24)
        spend = round(25.0 * tenure + (80.0 if plan == "Pro" else 10.0) + float(rng.normal(0, 5.0)), 2)
        churned = "No" if (plan == "Pro" and tenure > 6) or tenure > 15 else "Yes"
        lines.append(
            f"{i},{plan},{region},{before:.2f},{after:.2f},{tenure},{spend},{churned}"
        )

    csv_bytes = ("\n".join(lines) + "\n").encode("utf-8")
    resp = client.post(
        "/api/datasets/upload",
        files={"file": ("saas_metrics.csv", csv_bytes, "text/csv")},
    )
    assert resp.status_code == 201
    return resp.json()["dataset"]["id"]


def test_descriptive_stats_correlations_and_hypothesis_tests(isolated_client) -> None:
    """Verify descriptive stats, Pearson/Spearman matrices, and all 4 hypothesis tests."""
    dataset_id = _upload_ml_and_stats_dataset(isolated_client)

    # 1. Summary request
    summary_resp = isolated_client.post(f"/api/datasets/{dataset_id}/statistics")
    assert summary_resp.status_code == 200
    summary = summary_resp.json()
    assert len(summary["descriptive_stats"]) >= 3
    assert summary["pearson_matrix"] is not None
    assert summary["spearman_matrix"] is not None
    assert len(summary["recommended_tests"]) >= 3

    spend_stats = next(s for s in summary["descriptive_stats"] if s["column"] == "spend")
    assert spend_stats["count"] == 60
    assert spend_stats["p5"] <= spend_stats["q1"] <= spend_stats["median"] <= spend_stats["q3"] <= spend_stats["p95"]

    # 2. Independent t-test (after_score by plan: Pro vs Free)
    ttest_resp = isolated_client.post(
        f"/api/datasets/{dataset_id}/statistics",
        json={"test_type": "independent_ttest", "column_a": "after_score", "column_b": "plan"},
    )
    assert ttest_resp.status_code == 200
    t_res = ttest_resp.json()["test_result"]
    assert t_res["significant"] is True
    assert t_res["p_value"] < 0.05
    assert len(t_res["assumptions"]) >= 2

    # 3. Paired t-test (before_score vs after_score)
    paired_resp = isolated_client.post(
        f"/api/datasets/{dataset_id}/statistics",
        json={"test_type": "paired_ttest", "column_a": "before_score", "column_b": "after_score"},
    )
    assert paired_resp.status_code == 200
    assert paired_resp.json()["test_result"]["significant"] is True

    # 4. Chi-square (plan vs churned)
    chi_resp = isolated_client.post(
        f"/api/datasets/{dataset_id}/statistics",
        json={"test_type": "chi_square", "column_a": "plan", "column_b": "churned"},
    )
    assert chi_resp.status_code == 200
    assert chi_resp.json()["test_result"]["p_value"] < 0.05

    # 5. One-way ANOVA (spend across region)
    anova_resp = isolated_client.post(
        f"/api/datasets/{dataset_id}/statistics",
        json={"test_type": "one_way_anova", "column_a": "spend", "column_b": "region"},
    )
    assert anova_resp.status_code == 200
    assert anova_resp.json()["test_result"]["statistic_name"] == "F-statistic"

    # 6. Invalid test column pairing returns 400
    bad_resp = isolated_client.post(
        f"/api/datasets/{dataset_id}/statistics",
        json={"test_type": "chi_square", "column_a": "spend", "column_b": "tenure_months"},
    )
    assert bad_resp.status_code == 400


def test_ml_classification_and_regression_with_leakage_safeguards(isolated_client) -> None:
    """Verify ML classification, regression, ID exclusion, CV, confusion matrix, and saved results."""
    dataset_id = _upload_ml_and_stats_dataset(isolated_client)

    # 1. Classification on churned
    cls_resp = isolated_client.post(
        f"/api/datasets/{dataset_id}/ml/train",
        json={"target_column": "churned", "test_size": 0.25, "cv_folds": 4},
    )
    assert cls_resp.status_code == 200
    cls_data = cls_resp.json()

    assert cls_data["task_type"] == "classification"
    assert "user_id" in cls_data["excluded_features"]
    assert "user_id" not in cls_data["features_used"]
    assert cls_data["train_rows"] == 45
    assert cls_data["test_rows"] == 15
    assert len(cls_data["results"]) == 4

    for model in cls_data["results"]:
        assert 0.0 <= model["metrics"]["accuracy"] <= 1.0
        assert "precision" in model["metrics"]
        assert "recall" in model["metrics"]
        assert "f1_score" in model["metrics"]
        assert model["confusion_matrix"] is not None
        assert model["cv_mean"] is not None

    # 2. Regression on spend
    reg_resp = isolated_client.post(
        f"/api/datasets/{dataset_id}/ml/train",
        json={"target_column": "spend", "test_size": 0.2, "cv_folds": 4},
    )
    assert reg_resp.status_code == 200
    reg_data = reg_resp.json()

    assert reg_data["task_type"] == "regression"
    assert len(reg_data["results"]) == 3
    best_reg = reg_data["results"][0]
    assert best_reg["metrics"]["r2"] > 0.85
    assert "mae" in best_reg["metrics"]
    assert "rmse" in best_reg["metrics"]
    assert len(best_reg["feature_importances"]) > 0

    # 3. Latest ML result persisted for reporting
    latest_resp = isolated_client.get(f"/api/datasets/{dataset_id}/ml/latest")
    assert latest_resp.status_code == 200
    assert latest_resp.json()["target_column"] == "spend"
