"""REST API routes for exporting cleaned datasets and compiling PDF analytical reports."""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response

from app.analytics.ingestion import (
    DatasetValidationError,
    get_dataset_dir,
    load_dataframe_snapshot,
    validate_dataset_id,
)
from app.cleaning.operations import ensure_step_zero_snapshot
from app.cleaning.quality import analyze_dataset_quality
from app.core.config import Settings, get_settings
from app.database.sqlite import (
    get_dataset_record,
    list_cleaning_operations,
    list_rejected_recommendations,
    list_report_exports,
    log_activity,
    record_report_export,
)
from app.insights.engine import generate_dataset_insights
from app.reports.generator import (
    export_dataframe_csv,
    export_dataframe_excel,
    generate_pdf_report,
)
from app.schemas.advanced import MLTrainResponse
from app.schemas.cleaning import (
    BeforeAfterComparison,
    CleaningHistoryEntry,
    CleaningHistoryResponse,
)
from app.schemas.dataset import DatasetProfile
from app.analytics.profiler import profile_dataframe
from app.visualization.engine import select_automatic_charts

router = APIRouter(prefix="/datasets", tags=["Reports & Export"])


def _safe_stem(filename: str) -> str:
    stem = Path(filename).stem.strip().replace(" ", "_")
    return "".join(ch for ch in stem if ch.isalnum() or ch in ("_", "-")) or "dataset"


def _load_report_context(settings: Settings, dataset_id: str):
    safe_id = validate_dataset_id(dataset_id)
    record = get_dataset_record(settings.database_path, safe_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    dataset_dir = get_dataset_dir(settings.datasets_dir, safe_id)
    ensure_step_zero_snapshot(dataset_dir)
    working_df = load_dataframe_snapshot(dataset_dir, version="working")
    original_df = load_dataframe_snapshot(dataset_dir, version="original")
    profile = DatasetProfile(**json.loads(record["profile_json"]))
    return safe_id, record, dataset_dir, working_df, original_df, profile


@router.get(
    "/{dataset_id}/reports/summary",
    summary="Get report readiness and recent export history for a dataset",
)
def get_report_summary(
    dataset_id: str,
    settings: Settings = Depends(get_settings),
) -> dict:
    """Return report section readiness flags and past export records for this dataset."""
    try:
        safe_id, record, dataset_dir, working_df, _orig, profile = _load_report_context(
            settings, dataset_id
        )
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    ml_path = dataset_dir / "ml_latest.json"
    ops = [op for op in list_cleaning_operations(settings.database_path, safe_id) if op["is_active"]]
    exports = list_report_exports(settings.database_path, dataset_id=safe_id, limit=15)

    return {
        "dataset_id": safe_id,
        "dataset_name": record["name"],
        "row_count": int(len(working_df)),
        "column_count": int(len(working_df.columns)),
        "quality_score": record.get("quality_score"),
        "cleaning_steps_count": len(ops),
        "has_ml_results": ml_path.exists(),
        "semantic_type_counts": profile.type_counts,
        "recent_exports": exports,
    }


@router.get(
    "/{dataset_id}/reports",
    summary="Export cleaned dataset (CSV/XLSX) or full analytical PDF report",
)
def download_report_or_export(
    dataset_id: str,
    format: Literal["pdf", "csv", "xlsx"] = Query(default="pdf"),
    settings: Settings = Depends(get_settings),
) -> Response:
    """Generate and download a PDF analytical report or cleaned CSV/Excel dataset."""
    try:
        safe_id, record, dataset_dir, working_df, original_df, profile = _load_report_context(
            settings, dataset_id
        )
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    stem = _safe_stem(record["name"])
    now = datetime.now(timezone.utc).isoformat()

    if format == "csv":
        out_bytes = export_dataframe_csv(working_df)
        out_name = f"{stem}_cleaned.csv"
        media_type = "text/csv; charset=utf-8"
    elif format == "xlsx":
        out_bytes = export_dataframe_excel(working_df, sheet_name=record.get("selected_sheet") or "CleanedData")
        out_name = f"{stem}_cleaned.xlsx"
        media_type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        rejected = list_rejected_recommendations(settings.database_path, safe_id)
        working_quality = analyze_dataset_quality(
            working_df,
            profile,
            dataset_id=safe_id,
            dataset_name=record["name"],
            rejected_ids=rejected,
        )
        orig_profile = profile_dataframe(
            original_df,
            dataset_name=record["name"],
            file_format=record["file_format"],
            file_size_bytes=record["file_size_bytes"],
        )
        orig_quality = analyze_dataset_quality(
            original_df,
            orig_profile,
            dataset_id=safe_id,
            dataset_name=record["name"],
        )
        ops_raw = list_cleaning_operations(settings.database_path, safe_id)
        current_step = int(record.get("current_step_index", 0))
        history = CleaningHistoryResponse(
            dataset_id=safe_id,
            current_step_index=current_step,
            can_undo=current_step > 0,
            can_redo=False,
            can_reset=current_step > 0 or len(ops_raw) > 0,
            comparison=BeforeAfterComparison(
                original_rows=int(len(original_df)),
                working_rows=working_quality.row_count,
                original_columns=int(len(original_df.columns)),
                working_columns=working_quality.column_count,
                original_quality_score=orig_quality.score.overall_score,
                working_quality_score=working_quality.score.overall_score,
                original_missing_percentage=orig_quality.score.missing_percentage,
                working_missing_percentage=working_quality.score.missing_percentage,
                original_duplicate_percentage=orig_quality.score.duplicate_percentage,
                working_duplicate_percentage=working_quality.score.duplicate_percentage,
            ),
            operations=[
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
            ],
        )
        charts = select_automatic_charts(working_df, profile)
        insights = generate_dataset_insights(
            working_df,
            profile,
            charts,
            dataset_id=safe_id,
            dataset_name=record["name"],
        )
        ml_path = dataset_dir / "ml_latest.json"
        ml_result = (
            MLTrainResponse(**json.loads(ml_path.read_text(encoding="utf-8")))
            if ml_path.exists()
            else None
        )
        out_bytes = generate_pdf_report(
            profile=profile,
            quality=working_quality,
            history=history,
            charts=charts,
            insights=insights,
            ml_result=ml_result,
        )
        out_name = f"{stem}_datalens_report.pdf"
        media_type = "application/pdf"

    record_report_export(
        settings.database_path,
        dataset_id=safe_id,
        export_format=format,
        filename=out_name,
        created_at=now,
    )
    log_activity(
        settings.database_path,
        dataset_id=safe_id,
        action="report_exported",
        details=f"Exported {format.upper()} ({out_name})",
        created_at=now,
    )

    return Response(
        content=out_bytes,
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{out_name}"'},
    )
