"""REST API routes for automated visualizations and rule-based insights."""

from __future__ import annotations

import json

from fastapi import APIRouter, Body, Depends, HTTPException

from app.analytics.ingestion import (
    DatasetValidationError,
    get_dataset_dir,
    load_dataframe_snapshot,
    validate_dataset_id,
)
from app.core.config import Settings, get_settings
from app.database.sqlite import get_dataset_record
from app.insights.engine import generate_dataset_insights
from app.schemas.analytics import (
    ChartRequest,
    InsightsResponse,
    VisualizationResponse,
)
from app.schemas.dataset import DatasetProfile
from app.visualization.engine import build_custom_chart, select_automatic_charts

router = APIRouter(prefix="/datasets", tags=["Visualizations & Insights"])


def _load_dataset_and_profile(settings: Settings, dataset_id: str):
    safe_id = validate_dataset_id(dataset_id)
    record = get_dataset_record(settings.database_path, safe_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    dataset_dir = get_dataset_dir(settings.datasets_dir, safe_id)
    df = load_dataframe_snapshot(dataset_dir, version="working")
    profile = DatasetProfile(**json.loads(record["profile_json"]))
    return safe_id, record, df, profile


@router.post(
    "/{dataset_id}/visualizations",
    response_model=VisualizationResponse,
    summary="Generate automatic or custom charts for a dataset",
)
def generate_visualizations(
    dataset_id: str,
    request: ChartRequest | None = Body(default=None),
    settings: Settings = Depends(get_settings),
) -> VisualizationResponse:
    """
    Generate automatically selected visualizations when request body is omitted,
    or build a custom Expert Mode chart when ChartRequest is provided.
    """
    try:
        safe_id, record, df, profile = _load_dataset_and_profile(settings, dataset_id)
        if request is None:
            charts = select_automatic_charts(df, profile)
            return VisualizationResponse(
                dataset_id=safe_id,
                dataset_name=record["name"],
                mode="automatic",
                charts=charts,
            )

        custom_chart = build_custom_chart(df, profile, request)
        return VisualizationResponse(
            dataset_id=safe_id,
            dataset_name=record["name"],
            mode="custom",
            charts=[custom_chart],
        )
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.get(
    "/{dataset_id}/insights",
    response_model=InsightsResponse,
    summary="Generate deterministic analytical insights for a dataset",
)
def get_dataset_insights(
    dataset_id: str,
    settings: Settings = Depends(get_settings),
) -> InsightsResponse:
    """Run statistical rule checks and return evidence-backed plain-language insights."""
    try:
        safe_id, record, df, profile = _load_dataset_and_profile(settings, dataset_id)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    auto_charts = select_automatic_charts(df, profile)
    return generate_dataset_insights(
        df,
        profile,
        auto_charts,
        dataset_id=safe_id,
        dataset_name=record["name"],
    )
