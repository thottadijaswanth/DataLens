"""REST API routes for automated data quality analysis and undoable cleaning."""

from __future__ import annotations

from datetime import datetime, timezone
import json
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query

from app.analytics.ingestion import (
    DatasetValidationError,
    get_dataset_dir,
    load_dataframe_snapshot,
    validate_dataset_id,
)
from app.analytics.profiler import profile_dataframe
from app.cleaning.operations import (
    apply_cleaning_to_dataframe,
    ensure_step_zero_snapshot,
    load_step_snapshot,
    preview_cleaning_operation,
    prune_step_snapshots_from,
    save_step_snapshot,
)
from app.cleaning.quality import analyze_dataset_quality
from app.core.config import Settings, get_settings
from app.database.sqlite import (
    add_cleaning_operation,
    clear_cleaning_history,
    get_dataset_record,
    list_cleaning_operations,
    list_rejected_recommendations,
    log_activity,
    reject_recommendation,
    set_cleaning_step_state,
    update_dataset_profile,
)
from app.schemas.cleaning import (
    BeforeAfterComparison,
    CleaningApplyResponse,
    CleaningHistoryEntry,
    CleaningHistoryResponse,
    CleaningPreviewResponse,
    CleaningRequest,
    OutlierMethod,
    QualityAnalysisResponse,
)
from app.schemas.dataset import DatasetProfile

router = APIRouter(prefix="/datasets", tags=["Data Quality & Cleaning"])


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _load_validated_context(
    settings: Settings,
    dataset_id: str,
) -> tuple[str, dict[str, Any], Any, Any]:
    safe_id = validate_dataset_id(dataset_id)
    record = get_dataset_record(settings.database_path, safe_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")
    dataset_dir = get_dataset_dir(settings.datasets_dir, safe_id)
    working_df = load_dataframe_snapshot(dataset_dir, version="working")
    return safe_id, record, dataset_dir, working_df


def _build_history_response(
    settings: Settings,
    *,
    dataset_id: str,
    record: dict[str, Any],
    dataset_dir: Any,
    working_quality: QualityAnalysisResponse,
) -> CleaningHistoryResponse:
    original_df = load_dataframe_snapshot(dataset_dir, version="original")
    original_profile = profile_dataframe(
        original_df,
        dataset_name=record["name"],
        file_format=record["file_format"],
        file_size_bytes=record["file_size_bytes"],
    )
    original_quality = analyze_dataset_quality(
        original_df,
        original_profile,
        dataset_id=dataset_id,
        dataset_name=record["name"],
    )

    ops_raw = list_cleaning_operations(settings.database_path, dataset_id)
    current_step = int(record.get("current_step_index", 0))
    max_step = max((op["step_index"] for op in ops_raw), default=0)

    operations = [
        CleaningHistoryEntry(
            id=op["id"],
            step_index=op["step_index"],
            operation=op["operation"],
            operation_label=op["operation_label"],
            column=op["column"],
            summary=op["summary"],
            rows_before=op["rows_before"],
            rows_after=op["rows_after"],
            columns_before=op["columns_before"],
            columns_after=op["columns_after"],
            quality_before=op["quality_before"],
            quality_after=op["quality_after"],
            is_active=op["is_active"],
            created_at=op["created_at"],
        )
        for op in ops_raw
    ]

    comparison = BeforeAfterComparison(
        original_rows=int(len(original_df)),
        working_rows=working_quality.row_count,
        original_columns=int(len(original_df.columns)),
        working_columns=working_quality.column_count,
        original_quality_score=original_quality.score.overall_score,
        working_quality_score=working_quality.score.overall_score,
        original_missing_percentage=original_quality.score.missing_percentage,
        working_missing_percentage=working_quality.score.missing_percentage,
        original_duplicate_percentage=original_quality.score.duplicate_percentage,
        working_duplicate_percentage=working_quality.score.duplicate_percentage,
    )

    return CleaningHistoryResponse(
        dataset_id=dataset_id,
        current_step_index=current_step,
        can_undo=current_step > 0,
        can_redo=current_step < max_step,
        can_reset=current_step > 0 or len(operations) > 0,
        comparison=comparison,
        operations=operations,
    )


def _reprofile_and_save_metadata(
    settings: Settings,
    *,
    dataset_id: str,
    record: dict[str, Any],
    df: Any,
    new_step_index: int,
    outlier_method: OutlierMethod = "iqr",
    z_threshold: float = 3.0,
) -> tuple[DatasetProfile, QualityAnalysisResponse]:
    new_profile = profile_dataframe(
        df,
        dataset_name=record["name"],
        file_format=record["file_format"],
        file_size_bytes=record["file_size_bytes"],
        encoding=record.get("encoding"),
        delimiter=record.get("delimiter"),
        has_header=record.get("has_header", True),
        selected_sheet=record.get("selected_sheet"),
        available_sheets=record.get("available_sheets", []),
    )
    rejected = list_rejected_recommendations(settings.database_path, dataset_id)
    new_quality = analyze_dataset_quality(
        df,
        new_profile,
        dataset_id=dataset_id,
        dataset_name=record["name"],
        outlier_method=outlier_method,
        z_threshold=z_threshold,
        rejected_ids=rejected,
    )

    update_dataset_profile(
        settings.database_path,
        dataset_id,
        selected_sheet=record.get("selected_sheet"),
        has_header=record.get("has_header", True),
        row_count=new_profile.overview.row_count,
        column_count=new_profile.overview.column_count,
        total_cells=new_profile.overview.total_cells,
        memory_bytes=new_profile.overview.memory_bytes,
        quality_score=new_quality.score.overall_score,
        current_step_index=new_step_index,
        profile_json=new_profile.model_dump_json(),
        updated_at=_utc_now_iso(),
    )
    return new_profile, new_quality


@router.get(
    "/{dataset_id}/quality",
    response_model=QualityAnalysisResponse,
    summary="Run automated data quality analysis and outlier detection",
)
def get_dataset_quality(
    dataset_id: str,
    outlier_method: OutlierMethod = Query(default="iqr"),
    z_threshold: float = Query(default=3.0, ge=1.5, le=6.0),
    settings: Settings = Depends(get_settings),
) -> QualityAnalysisResponse:
    """Analyze missing values, duplicates, inconsistencies, outliers, and score."""
    try:
        safe_id, record, _dir, working_df = _load_validated_context(settings, dataset_id)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    profile = DatasetProfile(**json.loads(record["profile_json"]))
    rejected = list_rejected_recommendations(settings.database_path, safe_id)
    quality = analyze_dataset_quality(
        working_df,
        profile,
        dataset_id=safe_id,
        dataset_name=record["name"],
        outlier_method=outlier_method,
        z_threshold=z_threshold,
        rejected_ids=rejected,
    )
    return quality


@router.post(
    "/{dataset_id}/clean/preview",
    response_model=CleaningPreviewResponse,
    summary="Preview the impact of a cleaning operation without modifying data",
)
def preview_cleaning(
    dataset_id: str,
    payload: CleaningRequest,
    outlier_method: OutlierMethod = Query(default="iqr"),
    z_threshold: float = Query(default=3.0, ge=1.5, le=6.0),
    settings: Settings = Depends(get_settings),
) -> CleaningPreviewResponse:
    """Return before-and-after impact summary and sample diffs for a cleaning step."""
    try:
        safe_id, record, _dir, working_df = _load_validated_context(settings, dataset_id)
        profile = DatasetProfile(**json.loads(record["profile_json"]))
        current_quality = analyze_dataset_quality(
            working_df,
            profile,
            dataset_id=safe_id,
            dataset_name=record["name"],
            outlier_method=outlier_method,
            z_threshold=z_threshold,
        )
        return preview_cleaning_operation(
            working_df,
            dataset_id=safe_id,
            dataset_name=record["name"],
            file_format=record["file_format"],
            file_size_bytes=record["file_size_bytes"],
            quality_score_before=current_quality.score.overall_score,
            request=payload,
            outlier_method=outlier_method,
            z_threshold=z_threshold,
        )
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc


@router.post(
    "/{dataset_id}/clean",
    response_model=CleaningApplyResponse,
    summary="Apply a cleaning operation to the working dataset",
)
def apply_cleaning(
    dataset_id: str,
    payload: CleaningRequest,
    outlier_method: OutlierMethod = Query(default="iqr"),
    z_threshold: float = Query(default=3.0, ge=1.5, le=6.0),
    settings: Settings = Depends(get_settings),
) -> CleaningApplyResponse:
    """Apply a cleaning operation, snapshot for undo, and recalculate profile & quality."""
    try:
        safe_id, record, dataset_dir, working_df = _load_validated_context(settings, dataset_id)
        ensure_step_zero_snapshot(dataset_dir)

        old_profile = DatasetProfile(**json.loads(record["profile_json"]))
        old_quality = analyze_dataset_quality(
            working_df,
            old_profile,
            dataset_id=safe_id,
            dataset_name=record["name"],
            outlier_method=outlier_method,
            z_threshold=z_threshold,
        )

        cleaned_df, op_label, summary = apply_cleaning_to_dataframe(working_df, payload)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    next_step = int(record.get("current_step_index", 0)) + 1
    prune_step_snapshots_from(dataset_dir, next_step)
    save_step_snapshot(dataset_dir, next_step, cleaned_df)

    _, new_quality = _reprofile_and_save_metadata(
        settings,
        dataset_id=safe_id,
        record=record,
        df=cleaned_df,
        new_step_index=next_step,
        outlier_method=outlier_method,
        z_threshold=z_threshold,
    )

    now = _utc_now_iso()
    add_cleaning_operation(
        settings.database_path,
        {
            "dataset_id": safe_id,
            "step_index": next_step,
            "operation": payload.operation,
            "operation_label": op_label,
            "column": payload.column or (", ".join(payload.columns) if payload.columns else None),
            "params": payload.params,
            "summary": summary,
            "rows_before": int(len(working_df)),
            "rows_after": int(len(cleaned_df)),
            "columns_before": int(len(working_df.columns)),
            "columns_after": int(len(cleaned_df.columns)),
            "quality_before": old_quality.score.overall_score,
            "quality_after": new_quality.score.overall_score,
            "created_at": now,
        },
    )
    log_activity(
        settings.database_path,
        dataset_id=safe_id,
        action="cleaning_applied",
        details=f"{record['name']}: {summary}",
        created_at=now,
    )

    updated_record = get_dataset_record(settings.database_path, safe_id)
    assert updated_record is not None
    history = _build_history_response(
        settings,
        dataset_id=safe_id,
        record=updated_record,
        dataset_dir=dataset_dir,
        working_quality=new_quality,
    )
    return CleaningApplyResponse(message=summary, quality=new_quality, history=history)


@router.post(
    "/{dataset_id}/clean/undo",
    response_model=CleaningApplyResponse,
    summary="Undo the most recent cleaning operation",
)
def undo_cleaning(
    dataset_id: str,
    outlier_method: OutlierMethod = Query(default="iqr"),
    z_threshold: float = Query(default=3.0, ge=1.5, le=6.0),
    settings: Settings = Depends(get_settings),
) -> CleaningApplyResponse:
    """Restore working dataset to the previous snapshot step."""
    try:
        safe_id, record, dataset_dir, _df = _load_validated_context(settings, dataset_id)
        current_step = int(record.get("current_step_index", 0))
        if current_step <= 0:
            raise DatasetValidationError("Nothing to undo; dataset is already at baseline.", status_code=400)
        target_step = current_step - 1
        restored_df = load_step_snapshot(dataset_dir, target_step)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    set_cleaning_step_state(settings.database_path, safe_id, target_step)
    _, new_quality = _reprofile_and_save_metadata(
        settings,
        dataset_id=safe_id,
        record=record,
        df=restored_df,
        new_step_index=target_step,
        outlier_method=outlier_method,
        z_threshold=z_threshold,
    )

    updated_record = get_dataset_record(settings.database_path, safe_id)
    assert updated_record is not None
    history = _build_history_response(
        settings,
        dataset_id=safe_id,
        record=updated_record,
        dataset_dir=dataset_dir,
        working_quality=new_quality,
    )
    return CleaningApplyResponse(
        message=f"Undid cleaning step {current_step}.",
        quality=new_quality,
        history=history,
    )


@router.post(
    "/{dataset_id}/clean/redo",
    response_model=CleaningApplyResponse,
    summary="Redo a previously undone cleaning operation",
)
def redo_cleaning(
    dataset_id: str,
    outlier_method: OutlierMethod = Query(default="iqr"),
    z_threshold: float = Query(default=3.0, ge=1.5, le=6.0),
    settings: Settings = Depends(get_settings),
) -> CleaningApplyResponse:
    """Restore working dataset to the next undone snapshot step."""
    try:
        safe_id, record, dataset_dir, _df = _load_validated_context(settings, dataset_id)
        ops = list_cleaning_operations(settings.database_path, safe_id)
        max_step = max((op["step_index"] for op in ops), default=0)
        current_step = int(record.get("current_step_index", 0))
        if current_step >= max_step:
            raise DatasetValidationError("No undone cleaning steps available to redo.", status_code=400)
        target_step = current_step + 1
        restored_df = load_step_snapshot(dataset_dir, target_step)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    set_cleaning_step_state(settings.database_path, safe_id, target_step)
    _, new_quality = _reprofile_and_save_metadata(
        settings,
        dataset_id=safe_id,
        record=record,
        df=restored_df,
        new_step_index=target_step,
        outlier_method=outlier_method,
        z_threshold=z_threshold,
    )

    updated_record = get_dataset_record(settings.database_path, safe_id)
    assert updated_record is not None
    history = _build_history_response(
        settings,
        dataset_id=safe_id,
        record=updated_record,
        dataset_dir=dataset_dir,
        working_quality=new_quality,
    )
    return CleaningApplyResponse(
        message=f"Redid cleaning step {target_step}.",
        quality=new_quality,
        history=history,
    )


@router.post(
    "/{dataset_id}/clean/reset",
    response_model=CleaningApplyResponse,
    summary="Reset working dataset back to the unmodified original upload",
)
def reset_cleaning(
    dataset_id: str,
    outlier_method: OutlierMethod = Query(default="iqr"),
    z_threshold: float = Query(default=3.0, ge=1.5, le=6.0),
    settings: Settings = Depends(get_settings),
) -> CleaningApplyResponse:
    """Restore working dataset to the original immutable snapshot and clear history."""
    try:
        safe_id, record, dataset_dir, _df = _load_validated_context(settings, dataset_id)
        ensure_step_zero_snapshot(dataset_dir)
        original_df = load_step_snapshot(dataset_dir, 0)
        prune_step_snapshots_from(dataset_dir, 1)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    clear_cleaning_history(settings.database_path, safe_id)
    _, new_quality = _reprofile_and_save_metadata(
        settings,
        dataset_id=safe_id,
        record=record,
        df=original_df,
        new_step_index=0,
        outlier_method=outlier_method,
        z_threshold=z_threshold,
    )
    log_activity(
        settings.database_path,
        dataset_id=safe_id,
        action="cleaning_reset",
        details=f"Reset {record['name']} to original unmodified dataset",
        created_at=_utc_now_iso(),
    )

    updated_record = get_dataset_record(settings.database_path, safe_id)
    assert updated_record is not None
    history = _build_history_response(
        settings,
        dataset_id=safe_id,
        record=updated_record,
        dataset_dir=dataset_dir,
        working_quality=new_quality,
    )
    return CleaningApplyResponse(
        message="Working dataset reset to original unmodified state.",
        quality=new_quality,
        history=history,
    )


@router.post(
    "/{dataset_id}/recommendations/{recommendation_id}/reject",
    summary="Dismiss a cleaning recommendation for this dataset",
)
def dismiss_recommendation(
    dataset_id: str,
    recommendation_id: str,
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    """Mark a cleaning recommendation as rejected so it stays dismissed."""
    try:
        safe_id = validate_dataset_id(dataset_id)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    record = get_dataset_record(settings.database_path, safe_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    reject_recommendation(settings.database_path, safe_id, recommendation_id)
    return {"rejected": True, "recommendation_id": recommendation_id}


@router.get(
    "/{dataset_id}/cleaning-history",
    response_model=CleaningHistoryResponse,
    summary="Retrieve cleaning operation history and before-vs-after comparison",
)
def get_cleaning_history(
    dataset_id: str,
    outlier_method: OutlierMethod = Query(default="iqr"),
    z_threshold: float = Query(default=3.0, ge=1.5, le=6.0),
    settings: Settings = Depends(get_settings),
) -> CleaningHistoryResponse:
    """Return applied/undone cleaning steps and original-vs-working comparison."""
    try:
        safe_id, record, dataset_dir, working_df = _load_validated_context(settings, dataset_id)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    profile = DatasetProfile(**json.loads(record["profile_json"]))
    rejected = list_rejected_recommendations(settings.database_path, safe_id)
    working_quality = analyze_dataset_quality(
        working_df,
        profile,
        dataset_id=safe_id,
        dataset_name=record["name"],
        outlier_method=outlier_method,
        z_threshold=z_threshold,
        rejected_ids=rejected,
    )
    return _build_history_response(
        settings,
        dataset_id=safe_id,
        record=record,
        dataset_dir=dataset_dir,
        working_quality=working_quality,
    )
