"""REST API endpoints for dataset upload, preview, profiling, sheet selection, and deletion."""

from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status

from app.analytics.ingestion import (
    DatasetValidationError,
    build_preview,
    delete_dataset_files,
    generate_dataset_id,
    get_dataset_dir,
    load_dataframe_snapshot,
    load_raw_upload_bytes,
    parse_dataset_bytes,
    parse_excel_bytes,
    save_dataset_snapshots,
    update_working_and_original_snapshots,
    validate_dataset_id,
)
from app.analytics.profiler import profile_dataframe
from app.cleaning.operations import ensure_step_zero_snapshot, prune_step_snapshots_from
from app.cleaning.quality import analyze_dataset_quality
from app.core.config import Settings, get_settings
from app.database.sqlite import (
    clear_cleaning_history,
    count_report_exports,
    delete_dataset_record,
    get_dataset_record,
    insert_dataset,
    list_dataset_records,
    list_recent_activities,
    log_activity,
    update_dataset_profile,
)
from app.schemas.dataset import (
    ActivityLogEntry,
    DatasetDetailResponse,
    DatasetListResponse,
    DatasetPreview,
    DatasetProfile,
    DatasetSummary,
    SelectSheetRequest,
)

router = APIRouter(prefix="/datasets", tags=["Datasets"])

READ_CHUNK_BYTES = 1024 * 1024  # 1 MB


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _record_to_summary(record: dict[str, Any]) -> DatasetSummary:
    return DatasetSummary(
        id=record["id"],
        name=record["name"],
        file_format=record["file_format"],
        file_size_bytes=record["file_size_bytes"],
        encoding=record.get("encoding"),
        delimiter=record.get("delimiter"),
        has_header=record.get("has_header", True),
        selected_sheet=record.get("selected_sheet"),
        available_sheets=record.get("available_sheets", []),
        row_count=record["row_count"],
        column_count=record["column_count"],
        total_cells=record["total_cells"],
        memory_bytes=record["memory_bytes"],
        quality_score=record.get("quality_score"),
        created_at=record["created_at"],
        updated_at=record["updated_at"],
    )


async def _read_upload_with_limit(upload: UploadFile, max_upload_size_mb: int) -> bytes:
    """Read uploaded file incrementally and abort early if size exceeds limit."""
    max_bytes = max_upload_size_mb * 1024 * 1024
    chunks: list[bytes] = []
    total_read = 0

    while True:
        chunk = await upload.read(READ_CHUNK_BYTES)
        if not chunk:
            break
        total_read += len(chunk)
        if total_read > max_bytes:
            actual_mb = total_read / (1024 * 1024)
            raise DatasetValidationError(
                (
                    f"File size (>{actual_mb:.1f} MB) exceeds the configured upload limit of "
                    f"{max_upload_size_mb} MB. DataLens never silently truncates datasets. "
                    "Please split or filter the file, or raise DATALENS_MAX_UPLOAD_SIZE_MB."
                ),
                status_code=413,
            )
        chunks.append(chunk)

    return b"".join(chunks)


@router.post(
    "/upload",
    response_model=DatasetDetailResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload and profile a CSV or Excel dataset",
)
async def upload_dataset(
    file: UploadFile = File(...),
    sheet_name: str | None = Form(default=None),
    has_header: bool = Form(default=True),
    settings: Settings = Depends(get_settings),
) -> DatasetDetailResponse:
    """Validate, ingest, snapshot, and immediately profile an uploaded CSV or Excel file."""
    settings.ensure_directories()
    safe_filename = Path(file.filename or "uploaded_file").name

    try:
        raw_bytes = await _read_upload_with_limit(file, settings.max_upload_size_mb)
        parsed = parse_dataset_bytes(
            raw_bytes,
            filename=safe_filename,
            max_upload_size_mb=settings.max_upload_size_mb,
            max_rows_limit=settings.max_rows_limit,
            max_columns_limit=settings.max_columns_limit,
            sheet_name=sheet_name,
            has_header=has_header,
        )
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
    finally:
        await file.close()

    df = parsed["df"]
    profile = profile_dataframe(
        df,
        dataset_name=safe_filename,
        file_format=parsed["file_format"],
        file_size_bytes=len(raw_bytes),
        encoding=parsed["encoding"],
        delimiter=parsed["delimiter"],
        has_header=has_header,
        selected_sheet=parsed["selected_sheet"],
        available_sheets=parsed["available_sheets"],
        ingestion_warnings=parsed["warnings"],
    )

    dataset_id = generate_dataset_id()
    dataset_dir = get_dataset_dir(settings.datasets_dir, dataset_id)
    save_dataset_snapshots(
        dataset_dir,
        raw_bytes=raw_bytes,
        ext=parsed["ext"],
        df=df,
    )
    ensure_step_zero_snapshot(dataset_dir)

    quality = analyze_dataset_quality(
        df,
        profile,
        dataset_id=dataset_id,
        dataset_name=safe_filename,
    )

    now = _utc_now_iso()
    record = {
        "id": dataset_id,
        "name": safe_filename,
        "file_format": parsed["file_format"],
        "file_size_bytes": len(raw_bytes),
        "raw_filename": safe_filename,
        "encoding": profile.overview.encoding,
        "delimiter": profile.overview.delimiter,
        "has_header": has_header,
        "selected_sheet": profile.overview.selected_sheet,
        "available_sheets": profile.overview.available_sheets,
        "row_count": profile.overview.row_count,
        "column_count": profile.overview.column_count,
        "total_cells": profile.overview.total_cells,
        "memory_bytes": profile.overview.memory_bytes,
        "quality_score": quality.score.overall_score,
        "current_step_index": 0,
        "profile_json": profile.model_dump_json(),
        "created_at": now,
        "updated_at": now,
    }
    insert_dataset(settings.database_path, record)
    log_activity(
        settings.database_path,
        dataset_id=dataset_id,
        action="dataset_uploaded",
        details=(
            f"Uploaded {safe_filename} "
            f"({profile.overview.row_count:,} rows × {profile.overview.column_count} columns)"
        ),
        created_at=now,
    )

    preview = DatasetPreview(**build_preview(df, page=1, page_size=25))
    return DatasetDetailResponse(
        dataset=_record_to_summary(record),
        profile=profile,
        preview=preview,
    )


@router.get(
    "",
    response_model=DatasetListResponse,
    summary="List stored datasets and workspace totals",
)
def list_datasets(settings: Settings = Depends(get_settings)) -> DatasetListResponse:
    """Return stored dataset metadata, total rows processed, and recent activities."""
    records = list_dataset_records(settings.database_path)
    summaries = [_record_to_summary(r) for r in records]
    total_rows = sum(item.row_count for item in summaries)
    activities = [
        ActivityLogEntry(**entry)
        for entry in list_recent_activities(settings.database_path, limit=10)
    ]

    return DatasetListResponse(
        total_datasets=len(summaries),
        total_rows_processed=total_rows,
        total_reports_exported=count_report_exports(settings.database_path),
        datasets=summaries,
        recent_activities=activities,
    )


@router.get(
    "/{dataset_id}",
    response_model=DatasetDetailResponse,
    summary="Get dataset metadata, profile, and initial preview",
)
def get_dataset(
    dataset_id: str,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    version: str = Query(default="working", pattern="^(working|original)$"),
    settings: Settings = Depends(get_settings),
) -> DatasetDetailResponse:
    """Retrieve a dataset's metadata, cached profile, and paginated preview."""
    try:
        safe_id = validate_dataset_id(dataset_id)
        record = get_dataset_record(settings.database_path, safe_id)
        if record is None:
            raise HTTPException(status_code=404, detail="Dataset not found.")

        dataset_dir = get_dataset_dir(settings.datasets_dir, safe_id)
        df = load_dataframe_snapshot(dataset_dir, version=version)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    profile = DatasetProfile(**json.loads(record["profile_json"]))
    preview = DatasetPreview(**build_preview(df, page=page, page_size=min(page_size, settings.max_preview_rows)))

    return DatasetDetailResponse(
        dataset=_record_to_summary(record),
        profile=profile,
        preview=preview,
    )


@router.get(
    "/{dataset_id}/preview",
    response_model=DatasetPreview,
    summary="Get paginated preview rows for a dataset",
)
def get_dataset_preview(
    dataset_id: str,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
    version: str = Query(default="working", pattern="^(working|original)$"),
    settings: Settings = Depends(get_settings),
) -> DatasetPreview:
    """Return paginated preview rows from either working or original dataset snapshot."""
    try:
        safe_id = validate_dataset_id(dataset_id)
        record = get_dataset_record(settings.database_path, safe_id)
        if record is None:
            raise HTTPException(status_code=404, detail="Dataset not found.")
        dataset_dir = get_dataset_dir(settings.datasets_dir, safe_id)
        df = load_dataframe_snapshot(dataset_dir, version=version)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    capped_size = min(page_size, settings.max_preview_rows)
    return DatasetPreview(**build_preview(df, page=page, page_size=capped_size))


@router.get(
    "/{dataset_id}/profile",
    response_model=DatasetProfile,
    summary="Get automated profile for a dataset",
)
def get_dataset_profile(
    dataset_id: str,
    settings: Settings = Depends(get_settings),
) -> DatasetProfile:
    """Return the automated profile for a stored dataset."""
    try:
        safe_id = validate_dataset_id(dataset_id)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    record = get_dataset_record(settings.database_path, safe_id)
    if record is None:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    return DatasetProfile(**json.loads(record["profile_json"]))


@router.post(
    "/{dataset_id}/select-sheet",
    response_model=DatasetDetailResponse,
    summary="Switch the active worksheet for an uploaded Excel dataset",
)
def select_excel_sheet(
    dataset_id: str,
    payload: SelectSheetRequest,
    settings: Settings = Depends(get_settings),
) -> DatasetDetailResponse:
    """Re-parse a different worksheet from an uploaded Excel workbook and refresh its profile."""
    try:
        safe_id = validate_dataset_id(dataset_id)
        record = get_dataset_record(settings.database_path, safe_id)
        if record is None:
            raise HTTPException(status_code=404, detail="Dataset not found.")
        if record["file_format"] not in ("xlsx", "xls"):
            raise DatasetValidationError(
                "Sheet selection is only supported for Excel (.xlsx or .xls) datasets.",
                status_code=400,
            )

        dataset_dir = get_dataset_dir(settings.datasets_dir, safe_id)
        raw_bytes = load_raw_upload_bytes(dataset_dir, record["file_format"])
        df, available_sheets, selected_sheet, warnings = parse_excel_bytes(
            raw_bytes,
            file_ext=f".{record['file_format']}",
            sheet_name=payload.sheet_name,
            has_header=payload.has_header,
            max_rows_limit=settings.max_rows_limit,
            max_columns_limit=settings.max_columns_limit,
        )
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    update_working_and_original_snapshots(dataset_dir, df)
    prune_step_snapshots_from(dataset_dir, 0)
    ensure_step_zero_snapshot(dataset_dir)
    clear_cleaning_history(settings.database_path, safe_id)

    profile = profile_dataframe(
        df,
        dataset_name=record["name"],
        file_format=record["file_format"],
        file_size_bytes=record["file_size_bytes"],
        has_header=payload.has_header,
        selected_sheet=selected_sheet,
        available_sheets=available_sheets,
        ingestion_warnings=warnings,
    )
    quality = analyze_dataset_quality(
        df,
        profile,
        dataset_id=safe_id,
        dataset_name=record["name"],
    )

    now = _utc_now_iso()
    update_dataset_profile(
        settings.database_path,
        safe_id,
        selected_sheet=selected_sheet,
        has_header=payload.has_header,
        row_count=profile.overview.row_count,
        column_count=profile.overview.column_count,
        total_cells=profile.overview.total_cells,
        memory_bytes=profile.overview.memory_bytes,
        quality_score=quality.score.overall_score,
        current_step_index=0,
        profile_json=profile.model_dump_json(),
        updated_at=now,
    )
    log_activity(
        settings.database_path,
        dataset_id=safe_id,
        action="sheet_selected",
        details=f"Selected worksheet '{selected_sheet}' in {record['name']}",
        created_at=now,
    )

    updated_record = get_dataset_record(settings.database_path, safe_id)
    assert updated_record is not None
    preview = DatasetPreview(**build_preview(df, page=1, page_size=25))

    return DatasetDetailResponse(
        dataset=_record_to_summary(updated_record),
        profile=profile,
        preview=preview,
    )


@router.delete(
    "/{dataset_id}",
    summary="Delete a stored dataset and its temporary files",
)
def delete_dataset(
    dataset_id: str,
    settings: Settings = Depends(get_settings),
) -> dict[str, Any]:
    """Delete dataset metadata and all associated files on disk."""
    try:
        safe_id = validate_dataset_id(dataset_id)
    except DatasetValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc

    deleted = delete_dataset_record(settings.database_path, safe_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Dataset not found.")

    dataset_dir = get_dataset_dir(settings.datasets_dir, safe_id)
    delete_dataset_files(dataset_dir)
    return {"deleted": True, "dataset_id": safe_id}
