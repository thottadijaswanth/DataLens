"""Deterministic, previewable, and undoable data cleaning transformations."""

from __future__ import annotations

from pathlib import Path
import re
import shutil
from typing import Any

import numpy as np
import pandas as pd

from app.analytics.ingestion import DatasetValidationError, to_json_safe_value
from app.analytics.profiler import profile_dataframe
from app.cleaning.quality import SENTINEL_NULL_STRINGS, analyze_dataset_quality
from app.schemas.cleaning import (
    CleaningPreviewResponse,
    CleaningRequest,
    OutlierMethod,
    SampleCellChange,
)


def _history_dir(dataset_dir: Path) -> Path:
    return dataset_dir / "history"


def ensure_step_zero_snapshot(dataset_dir: Path) -> None:
    """Ensure immutable step_0.pkl matches original.pkl for safe Undo/Reset."""
    hist = _history_dir(dataset_dir)
    hist.mkdir(parents=True, exist_ok=True)
    step0 = hist / "step_0.pkl"
    if not step0.exists():
        original = dataset_dir / "original.pkl"
        if original.exists():
            shutil.copy2(original, step0)


def save_step_snapshot(dataset_dir: Path, step_index: int, df: pd.DataFrame) -> None:
    """Persist DataFrame snapshot for a specific cleaning step and update working.pkl."""
    ensure_step_zero_snapshot(dataset_dir)
    hist = _history_dir(dataset_dir)
    df.to_pickle(hist / f"step_{step_index}.pkl")
    df.to_pickle(dataset_dir / "working.pkl")


def load_step_snapshot(dataset_dir: Path, step_index: int) -> pd.DataFrame:
    """Load DataFrame snapshot for step_index and restore working.pkl."""
    ensure_step_zero_snapshot(dataset_dir)
    snap_path = _history_dir(dataset_dir) / f"step_{step_index}.pkl"
    if not snap_path.exists():
        raise DatasetValidationError(
            f"Cleaning snapshot for step {step_index} was not found.",
            status_code=404,
        )
    df = pd.read_pickle(snap_path)
    df.to_pickle(dataset_dir / "working.pkl")
    return df


def prune_step_snapshots_from(dataset_dir: Path, start_step_index: int) -> None:
    """Delete step snapshots >= start_step_index (e.g., when branching after Undo)."""
    hist = _history_dir(dataset_dir)
    if not hist.exists():
        return
    for item in hist.glob("step_*.pkl"):
        try:
            idx = int(item.stem.split("_")[1])
            if idx >= start_step_index:
                item.unlink(missing_ok=True)
        except (IndexError, ValueError):
            continue


def _require_column(df: pd.DataFrame, col: str | None) -> str:
    if not col or col not in df.columns:
        raise DatasetValidationError(
            f"Column '{col}' was not found in the working dataset.",
            status_code=400,
        )
    return col


def _require_columns(df: pd.DataFrame, request: CleaningRequest) -> list[str]:
    cols = list(request.columns) if request.columns else ([request.column] if request.column else [])
    if not cols:
        raise DatasetValidationError("Please select at least one column.", status_code=400)
    missing = [c for c in cols if c not in df.columns]
    if missing:
        raise DatasetValidationError(
            f"Column(s) not found: {', '.join(missing)}.",
            status_code=400,
        )
    return cols


def apply_cleaning_to_dataframe(
    df: pd.DataFrame,
    request: CleaningRequest,
) -> tuple[pd.DataFrame, str, str]:
    """
    Execute a cleaning transformation on a copy of df.
    Returns (cleaned_df, operation_label, summary).
    """
    result = df.copy()
    op = request.operation
    params = request.params

    if op == "remove_duplicates":
        keep = params.get("keep", "first")
        if keep not in ("first", "last"):
            keep = "first"
        before = len(result)
        result = result.drop_duplicates(keep=keep).reset_index(drop=True)
        removed = before - len(result)
        return result, "Remove duplicate rows", f"Removed {removed:,} duplicate row(s) (kept {keep})."

    if op in ("fill_missing_mean", "fill_missing_median"):
        col = _require_column(result, request.column)
        numeric = pd.to_numeric(result[col], errors="coerce")
        valid = numeric[np.isfinite(numeric)]
        if len(valid) == 0:
            raise DatasetValidationError(
                f"Column '{col}' has no finite numeric values to compute {op.split('_')[-1]}.",
                status_code=400,
            )
        fill_val = float(valid.mean()) if op == "fill_missing_mean" else float(valid.median())
        missing_before = int(result[col].isna().sum())
        result[col] = numeric.fillna(fill_val)
        stat_name = "mean" if op == "fill_missing_mean" else "median"
        return (
            result,
            f"Fill missing '{col}' with {stat_name}",
            f"Filled {missing_before:,} missing value(s) in '{col}' with {stat_name} ({fill_val:.4g}).",
        )

    if op == "fill_missing_mode":
        col = _require_column(result, request.column)
        modes = result[col].dropna().mode()
        if len(modes) == 0:
            raise DatasetValidationError(
                f"Column '{col}' has no non-null values to determine a mode.",
                status_code=400,
            )
        mode_val = modes.iloc[0]
        missing_before = int(result[col].isna().sum())
        result[col] = result[col].fillna(mode_val)
        return (
            result,
            f"Fill missing '{col}' with mode",
            f"Filled {missing_before:,} missing value(s) in '{col}' with mode ('{mode_val}').",
        )

    if op == "fill_missing_custom":
        col = _require_column(result, request.column)
        if "value" not in params or params["value"] is None or str(params["value"]) == "":
            raise DatasetValidationError(
                "Please provide a non-empty custom replacement value.",
                status_code=400,
            )
        raw_val = params["value"]
        fill_val: Any = raw_val
        if pd.api.types.is_numeric_dtype(result[col]):
            try:
                fill_val = float(raw_val)
                if pd.api.types.is_integer_dtype(result[col]) and fill_val.is_integer():
                    fill_val = int(fill_val)
            except (TypeError, ValueError) as exc:
                raise DatasetValidationError(
                    f"Custom value '{raw_val}' is not valid for numeric column '{col}'.",
                    status_code=400,
                ) from exc

        missing_before = int(result[col].isna().sum())
        result[col] = result[col].fillna(fill_val)
        return (
            result,
            f"Fill missing '{col}' with custom value",
            f"Filled {missing_before:,} missing value(s) in '{col}' with '{fill_val}'.",
        )

    if op == "drop_missing_rows":
        before = len(result)
        if request.column:
            col = _require_column(result, request.column)
            result = result.dropna(subset=[col]).reset_index(drop=True)
            label = f"Drop rows missing '{col}'"
        else:
            result = result.dropna().reset_index(drop=True)
            label = "Drop rows with any missing value"
        if len(result) == 0:
            raise DatasetValidationError(
                "This operation would remove all rows in the dataset. Cancelled to protect your data.",
                status_code=400,
            )
        removed = before - len(result)
        return result, label, f"Removed {removed:,} row(s) containing missing values."

    if op == "drop_columns":
        cols = _require_columns(result, request)
        if len(cols) >= len(result.columns):
            raise DatasetValidationError(
                "Cannot remove all columns from the dataset; at least one column must remain.",
                status_code=400,
            )
        result = result.drop(columns=cols)
        return (
            result,
            f"Remove {len(cols)} column(s)",
            f"Removed column(s): {', '.join(cols)}.",
        )

    if op == "trim_whitespace":
        target_cols = (
            [_require_column(result, request.column)]
            if request.column
            else [
                str(c)
                for c in result.columns
                if pd.api.types.is_object_dtype(result[c]) or pd.api.types.is_string_dtype(result[c])
            ]
        )
        if not target_cols:
            raise DatasetValidationError("No text columns selected to trim whitespace.", status_code=400)
        modified = 0
        for col in target_cols:
            mask = result[col].notna()
            before_vals = result.loc[mask, col].astype(str)
            trimmed = before_vals.str.strip()
            modified += int((before_vals != trimmed).sum())
            result.loc[mask, col] = trimmed
        return (
            result,
            f"Trim whitespace ({target_cols[0]})" if len(target_cols) == 1 else "Trim whitespace (all text)",
            f"Trimmed leading/trailing whitespace across {modified:,} cell(s).",
        )

    if op == "standardize_case":
        col = _require_column(result, request.column)
        style = params.get("case_style", "title")
        if style not in ("title", "lower", "upper"):
            raise DatasetValidationError("case_style must be 'title', 'lower', or 'upper'.", status_code=400)
        mask = result[col].notna()
        s = result.loc[mask, col].astype(str).str.strip()
        if style == "title":
            transformed = s.str.title()
        elif style == "lower":
            transformed = s.str.lower()
        else:
            transformed = s.str.upper()
        changed = int((result.loc[mask, col].astype(str) != transformed).sum())
        result.loc[mask, col] = transformed
        return (
            result,
            f"Standardize '{col}' to {style} case",
            f"Standardized casing for {changed:,} value(s) in '{col}'.",
        )

    if op == "replace_sentinel_nulls":
        target_cols = (
            [_require_column(result, request.column)]
            if request.column
            else [
                str(c)
                for c in result.columns
                if pd.api.types.is_object_dtype(result[c]) or pd.api.types.is_string_dtype(result[c])
            ]
        )
        replaced = 0
        for col in target_cols:
            mask = result[col].notna()
            lowered = result.loc[mask, col].astype(str).str.strip().str.lower()
            is_sentinel = lowered.isin(SENTINEL_NULL_STRINGS) | (lowered == "")
            cnt = int(is_sentinel.sum())
            if cnt > 0:
                idx_to_null = lowered[is_sentinel].index
                result.loc[idx_to_null, col] = np.nan
                replaced += cnt
        return (
            result,
            f"Normalize placeholder nulls in '{target_cols[0]}'" if len(target_cols) == 1 else "Normalize placeholder nulls",
            f"Converted {replaced:,} placeholder text value(s) to true missing nulls.",
        )

    if op == "remove_unwanted_chars":
        col = _require_column(result, request.column)
        chars = str(params.get("chars", "$,€£%"))
        if not chars:
            raise DatasetValidationError("Please specify characters to remove.", status_code=400)
        escaped = re.escape(chars)
        mask = result[col].notna()
        before_vals = result.loc[mask, col].astype(str)
        cleaned_vals = before_vals.str.replace(f"[{escaped}]", "", regex=True).str.strip()
        changed = int((before_vals != cleaned_vals).sum())
        result.loc[mask, col] = cleaned_vals
        return (
            result,
            f"Remove unwanted characters from '{col}'",
            f"Cleaned characters from {changed:,} cell(s) in '{col}'.",
        )

    if op == "convert_dtype":
        col = _require_column(result, request.column)
        target = params.get("target_dtype", "numeric")
        if target == "numeric":
            cleaned_str = result[col].astype(str).str.replace(",", "", regex=False).str.strip()
            converted = pd.to_numeric(cleaned_str.where(result[col].notna(), np.nan), errors="coerce")
            valid_after = int(converted.notna().sum())
            if valid_after == 0 and int(result[col].notna().sum()) > 0:
                raise DatasetValidationError(
                    f"No values in '{col}' could be converted to numeric.",
                    status_code=400,
                )
            result[col] = converted
            return result, f"Convert '{col}' to numeric", f"Converted column '{col}' to floating-point numeric."
        if target == "integer":
            cleaned_str = result[col].astype(str).str.replace(",", "", regex=False).str.strip()
            converted = pd.to_numeric(cleaned_str.where(result[col].notna(), np.nan), errors="coerce")
            result[col] = converted.round().astype("Int64")
            return result, f"Convert '{col}' to integer", f"Converted column '{col}' to nullable integer (Int64)."
        if target == "string":
            result[col] = result[col].astype("object")
            mask = result[col].notna()
            result.loc[mask, col] = result.loc[mask, col].astype(str)
            return result, f"Convert '{col}' to text", f"Converted column '{col}' to text."
        raise DatasetValidationError(f"Unsupported target_dtype '{target}'.", status_code=400)

    if op == "parse_dates":
        col = _require_column(result, request.column)
        parsed = pd.to_datetime(result[col], errors="coerce", format="mixed")
        if int(parsed.notna().sum()) == 0 and int(result[col].notna().sum()) > 0:
            raise DatasetValidationError(
                f"Unable to parse values in '{col}' as valid dates.",
                status_code=400,
            )
        result[col] = parsed
        return (
            result,
            f"Parse '{col}' as datetime",
            f"Parsed {int(parsed.notna().sum()):,} valid date/timestamp value(s) in '{col}'.",
        )

    if op == "handle_outliers":
        col = _require_column(result, request.column)
        strategy = params.get("strategy", "cap_iqr")
        numeric = pd.to_numeric(result[col], errors="coerce")
        finite = numeric[np.isfinite(numeric)]
        if len(finite) < 4:
            raise DatasetValidationError(
                f"Column '{col}' requires at least 4 finite numeric values for outlier handling.",
                status_code=400,
            )

        if strategy == "cap_iqr":
            q1 = float(finite.quantile(0.25))
            q3 = float(finite.quantile(0.75))
            iqr = q3 - q1
            lower = q1 - 1.5 * iqr
            upper = q3 + 1.5 * iqr
            affected = int(((numeric < lower) | (numeric > upper)).sum())
            result[col] = numeric.clip(lower=lower, upper=upper)
            return (
                result,
                f"Cap outliers in '{col}' (IQR)",
                f"Capped {affected:,} outlier value(s) in '{col}' to [{lower:.2f}, {upper:.2f}].",
            )
        if strategy == "remove_iqr":
            q1 = float(finite.quantile(0.25))
            q3 = float(finite.quantile(0.75))
            iqr = q3 - q1
            lower = q1 - 1.5 * iqr
            upper = q3 + 1.5 * iqr
            keep_mask = numeric.isna() | ((numeric >= lower) & (numeric <= upper))
            removed = int((~keep_mask).sum())
            result = result[keep_mask].reset_index(drop=True)
            if len(result) == 0:
                raise DatasetValidationError("Outlier removal would empty the dataset.", status_code=400)
            return (
                result,
                f"Remove IQR outliers in '{col}'",
                f"Removed {removed:,} row(s) outside [{lower:.2f}, {upper:.2f}] in '{col}'.",
            )
        if strategy == "remove_zscore":
            z_thresh = float(params.get("z_threshold", 3.0))
            mean_val = float(finite.mean())
            std_val = float(finite.std(ddof=1))
            if std_val == 0:
                return result, f"Remove Z-score outliers in '{col}'", "No outliers removed (zero standard deviation)."
            z = (numeric - mean_val).abs() / std_val
            keep_mask = numeric.isna() | (z <= z_thresh)
            removed = int((~keep_mask).sum())
            result = result[keep_mask].reset_index(drop=True)
            if len(result) == 0:
                raise DatasetValidationError("Outlier removal would empty the dataset.", status_code=400)
            return (
                result,
                f"Remove Z-score outliers in '{col}'",
                f"Removed {removed:,} row(s) with |z| > {z_thresh:.1f} in '{col}'.",
            )

        raise DatasetValidationError(f"Unsupported outlier strategy '{strategy}'.", status_code=400)

    raise DatasetValidationError(f"Unsupported cleaning operation '{op}'.", status_code=400)


def _compute_sample_changes(
    before_df: pd.DataFrame,
    after_df: pd.DataFrame,
    max_samples: int = 8,
) -> tuple[int, list[SampleCellChange]]:
    """Compute modified cell count and sample before/after diffs cleanly."""
    samples: list[SampleCellChange] = []

    # Row deletion case
    if len(after_df) < len(before_df) and list(before_df.columns) == list(after_df.columns):
        removed_count = len(before_df) - len(after_df)
        target_col = str(before_df.columns[0])
        for row_idx in range(min(max_samples, removed_count)):
            samples.append(
                SampleCellChange(
                    row_index=row_idx + 1,
                    column=target_col,
                    before=str(to_json_safe_value(before_df.iloc[row_idx][target_col])),
                    after="(row removed)",
                )
            )
        return removed_count * len(before_df.columns), samples

    # Column deletion case
    dropped_cols = [str(c) for c in before_df.columns if c not in after_df.columns]
    if dropped_cols:
        for col in dropped_cols[:max_samples]:
            samples.append(
                SampleCellChange(
                    row_index=1,
                    column=col,
                    before="(column present)",
                    after="(column removed)",
                )
            )
        return len(before_df) * len(dropped_cols), samples

    # Cell-level modification case (same dimensions)
    common_cols = [c for c in before_df.columns if c in after_df.columns]
    modified_cells = 0
    row_limit = min(len(before_df), len(after_df))

    for col in common_cols:
        col_name = str(col)
        s_before = before_df[col].iloc[:row_limit]
        s_after = after_df[col].iloc[:row_limit]
        for idx in range(row_limit):
            v_before = to_json_safe_value(s_before.iloc[idx])
            v_after = to_json_safe_value(s_after.iloc[idx])
            if v_before != v_after:
                modified_cells += 1
                if len(samples) < max_samples:
                    samples.append(
                        SampleCellChange(
                            row_index=idx + 1,
                            column=col_name,
                            before=None if v_before is None else str(v_before),
                            after=None if v_after is None else str(v_after),
                        )
                    )

    return modified_cells, samples


def preview_cleaning_operation(
    working_df: pd.DataFrame,
    *,
    dataset_id: str,
    dataset_name: str,
    file_format: str,
    file_size_bytes: int,
    quality_score_before: float,
    request: CleaningRequest,
    outlier_method: OutlierMethod = "iqr",
    z_threshold: float = 3.0,
) -> CleaningPreviewResponse:
    """Dry-run cleaning operation on a copy and return exact impact preview."""
    cleaned_df, op_label, summary = apply_cleaning_to_dataframe(working_df, request)

    new_profile = profile_dataframe(
        cleaned_df,
        dataset_name=dataset_name,
        file_format=file_format,
        file_size_bytes=file_size_bytes,
    )
    new_quality = analyze_dataset_quality(
        cleaned_df,
        new_profile,
        dataset_id=dataset_id,
        dataset_name=dataset_name,
        outlier_method=outlier_method,
        z_threshold=z_threshold,
    )

    cells_modified, samples = _compute_sample_changes(working_df, cleaned_df)

    return CleaningPreviewResponse(
        operation=request.operation,
        operation_label=op_label,
        summary=summary,
        rows_before=int(len(working_df)),
        rows_after=int(len(cleaned_df)),
        columns_before=int(len(working_df.columns)),
        columns_after=int(len(cleaned_df.columns)),
        cells_modified=cells_modified,
        quality_score_before=quality_score_before,
        quality_score_after=new_quality.score.overall_score,
        sample_changes=samples,
    )
