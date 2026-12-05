"""REST API routes for advanced statistical analysis and optional machine learning."""

from __future__ import annotations

from datetime import datetime, timezone
import json

from fastapi import APIRouter, Body, Depends, HTTPException

from app.analytics.ingestion import (
    DatasetValidationError,
    get_dataset_dir,
    load_dataframe_snapshot,
    validate_dataset_id,
)
from app.core.config import Settings, get_settings
from app.database.sqlite import get_dataset_record, log_activity
from app.machine_learning.engine import train_and_evaluate_models
from app.schemas.advanced import (
    MLTrainRequest,
    MLTrainResponse,
    StatisticsRequest,
    StatisticsResponse,
)
from app.schemas.dataset import DatasetProfile
from app.statistics.engine import analyze_statistics

router = APIRouter(prefix="/datasets", tags=["Statistics & Machine Learning"])


def _load_context(settings: Settings, dataset_id: str):
    safe_id = validate_dataset_id(dataset_id)
    record = get_dataset_record(settings.database_path, safe_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    dataset_dir = get_dataset_dir(settings.datasets_dir, safe_id)
    df = load_dataframe_snapshot(dataset_dir, version="working")
    profile = DatasetProfile(**json.loads(record["profile_json"]))
    return safe_id, record, dataset_dir, df, profile


@router.post(
    "/{dataset_id}/statistics",
    response_model=StatisticsResponse,
    summary="Compute descriptive statistics, correlations, and run hypothesis tests",
)
def run_statistics(
    dataset_id: str,
    request: StatisticsRequest | None = Body(default=None),
    settings: Settings = Depends(get_settings),
) -> StatisticsResponse:
    """Return descriptive statistics, Pearson/Spearman matrices, and optional test results."""
    try:
        safe_id, record, _dir, df, profile = _load_context(settings, dataset_id)
        return analyze_statistics(
            df,
            profile,
            dataset_id=safe_id,
            dataset_name=record["name"],
            request=request,
        )
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.post(
    "/{dataset_id}/ml/train",
    response_model=MLTrainResponse,
    summary="Train and compare Scikit-learn classification or regression models",
)
def train_ml_models(
    dataset_id: str,
    request: MLTrainRequest,
    settings: Settings = Depends(get_settings),
) -> MLTrainResponse:
    """Execute leakage-safe preprocessing, train/test split, CV, and model evaluation."""
    try:
        safe_id, record, dataset_dir, df, profile = _load_context(settings, dataset_id)
        result = train_and_evaluate_models(
            df,
            profile,
            request,
            dataset_id=safe_id,
            dataset_name=record["name"],
        )
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    # Persist latest ML run summary for UI retrieval and Phase 6 PDF reporting
    (dataset_dir / "ml_latest.json").write_text(result.model_dump_json(), encoding="utf-8")
    log_activity(
        settings.database_path,
        dataset_id=safe_id,
        action="ml_trained",
        details=(
            f"Trained {len(result.results)} {result.task_type} model(s) on {record['name']} "
            f"(target: {result.target_column})"
        ),
        created_at=datetime.now(timezone.utc).isoformat(),
    )
    return result


@router.get(
    "/{dataset_id}/ml/latest",
    response_model=MLTrainResponse | None,
    summary="Retrieve the latest saved ML training results for a dataset",
)
def get_latest_ml_result(
    dataset_id: str,
    settings: Settings = Depends(get_settings),
) -> MLTrainResponse | None:
    """Return latest saved ML training evaluation for this dataset if available."""
    try:
        safe_id = validate_dataset_id(dataset_id)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    record = get_dataset_record(settings.database_path, safe_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    ml_path = get_dataset_dir(settings.datasets_dir, safe_id) / "ml_latest.json"
    if not ml_path.exists():
        return None
    return MLTrainResponse(**json.loads(ml_path.read_text(encoding="utf-8")))
