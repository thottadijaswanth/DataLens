"""Dataset upload validation, parsing, snapshotting, and safe preview helpers."""

from __future__ import annotations

import csv
from datetime import date, datetime
from io import BytesIO
import math
from pathlib import Path
import re
import shutil
from typing import Any
import uuid

from charset_normalizer import from_bytes
import numpy as np
import openpyxl
from openpyxl.utils.exceptions import InvalidFileException
import pandas as pd
import xlrd
from xlrd.biffh import XLRDError
import zipfile


SUPPORTED_EXTENSIONS = {".csv", ".xlsx", ".xls"}
COMMON_CSV_DELIMITERS = [",", ";", "\t", "|"]
UUID_PATTERN = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.IGNORECASE,
)


class DatasetValidationError(Exception):
    """Raised when an uploaded or requested dataset violates validation rules."""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def validate_dataset_id(dataset_id: str) -> str:
    """Validate that dataset_id is a strict UUID to prevent path traversal."""
    if not UUID_PATTERN.match(dataset_id):
        raise DatasetValidationError("Invalid dataset identifier format.", status_code=400)
    return dataset_id


def get_dataset_dir(datasets_dir: Path, dataset_id: str) -> Path:
    """Return the private storage directory for a validated dataset ID."""
    safe_id = validate_dataset_id(dataset_id)
    return datasets_dir / safe_id


def validate_file_extension(filename: str) -> str:
    """Validate uploaded filename and return normalized lowercase extension."""
    if not filename or not filename.strip():
        raise DatasetValidationError("Uploaded file must have a valid filename.", status_code=400)
    ext = Path(filename).suffix.lower()
    if ext not in SUPPORTED_EXTENSIONS:
        raise DatasetValidationError(
            f"Unsupported file format '{ext or 'none'}'. Please upload a CSV, XLSX, or XLS file.",
            status_code=400,
        )
    return ext


def validate_file_size(raw_bytes: bytes, max_upload_size_mb: int) -> None:
    """Ensure uploaded file is non-empty and within configured size limits."""
    size_bytes = len(raw_bytes)
    if size_bytes == 0:
        raise DatasetValidationError(
            "The uploaded file is empty (0 bytes) and cannot be analyzed.",
            status_code=400,
        )

    max_bytes = max_upload_size_mb * 1024 * 1024
    if size_bytes > max_bytes:
        actual_mb = size_bytes / (1024 * 1024)
        raise DatasetValidationError(
            (
                f"File size ({actual_mb:.1f} MB) exceeds the configured upload limit of "
                f"{max_upload_size_mb} MB. DataLens never silently truncates datasets. "
                "Please split or filter the dataset, or increase DATALENS_MAX_UPLOAD_SIZE_MB."
            ),
            status_code=413,
        )


def detect_csv_encoding(raw_bytes: bytes) -> str:
    """Detect CSV text encoding safely, rejecting binary files."""
    if raw_bytes.startswith(b"\xef\xbb\xbf"):
        return "utf-8-sig"
    if raw_bytes.startswith((b"\xff\xfe", b"\xfe\xff")):
        return "utf-16"

    if b"\x00" in raw_bytes[:8192]:
        raise DatasetValidationError(
            "The uploaded CSV appears to contain binary data rather than plain text.",
            status_code=400,
        )

    sample = raw_bytes[:200_000]
    match = from_bytes(sample).best()
    candidates: list[str] = []
    if match and match.encoding:
        candidates.append(match.encoding)
    for fallback in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
        if fallback not in candidates:
            candidates.append(fallback)

    for encoding in candidates:
        try:
            raw_bytes.decode(encoding)
            return encoding
        except (UnicodeDecodeError, LookupError):
            continue

    raise DatasetValidationError(
        "Unable to decode the CSV file using standard text encodings (UTF-8, CP1252, Latin-1).",
        status_code=400,
    )


def detect_csv_delimiter(sample_text: str) -> str:
    """Infer CSV delimiter from text sample, defaulting safely to comma."""
    stripped = sample_text.strip()
    if not stripped:
        return ","

    lines = [line for line in stripped.splitlines()[:20] if line.strip()]
    snippet = "\n".join(lines)
    try:
        dialect = csv.Sniffer().sniff(snippet, delimiters="".join(COMMON_CSV_DELIMITERS))
        if dialect.delimiter in COMMON_CSV_DELIMITERS:
            return dialect.delimiter
    except csv.Error:
        pass

    counts = {delim: snippet.count(delim) for delim in COMMON_CSV_DELIMITERS}
    best_delim, best_count = max(counts.items(), key=lambda item: item[1])
    return best_delim if best_count > 0 else ","


def _normalize_columns(
    df: pd.DataFrame,
    *,
    has_header: bool,
) -> tuple[pd.DataFrame, list[str]]:
    """Normalize column headers, handling missing or duplicate names transparently."""
    warnings: list[str] = []
    normalized = df.copy()

    if not has_header:
        normalized.columns = [f"Column_{idx + 1}" for idx in range(len(normalized.columns))]
        warnings.append(
            f"Headerless mode selected: generated Column_1 through Column_{len(normalized.columns)}."
        )
        return normalized, warnings

    seen: dict[str, int] = {}
    new_cols: list[str] = []
    unnamed_count = 0
    duplicate_count = 0

    for idx, raw_col in enumerate(normalized.columns):
        col_str = "" if raw_col is None else str(raw_col).strip()
        if not col_str or col_str.startswith("Unnamed:"):
            col_str = f"Column_{idx + 1}"
            unnamed_count += 1

        if col_str in seen:
            seen[col_str] += 1
            unique_name = f"{col_str} ({seen[col_str]})"
            seen[unique_name] = 1
            new_cols.append(unique_name)
            duplicate_count += 1
        else:
            seen[col_str] = 1
            new_cols.append(col_str)

    normalized.columns = new_cols

    if unnamed_count > 0:
        warnings.append(
            f"{unnamed_count} column(s) had missing or blank headers and were labeled automatically."
        )
    if duplicate_count > 0:
        warnings.append(
            f"{duplicate_count} duplicate column header(s) were renamed with numeric suffixes."
        )

    if len(new_cols) > 0 and all(_looks_numeric_string(name) for name in new_cols):
        warnings.append(
            "All detected column headers look like numbers. If the file lacks a header row, "
            "uncheck 'First row contains column headers' and re-upload."
        )

    return normalized, warnings


def _looks_numeric_string(value: str) -> bool:
    try:
        float(value.replace(",", ""))
        return True
    except ValueError:
        return False


def _enforce_dimension_limits(
    df: pd.DataFrame,
    *,
    max_rows_limit: int,
    max_columns_limit: int,
) -> None:
    """Validate non-empty rows/columns and enforce configured processing limits."""
    row_count, col_count = df.shape
    if col_count == 0 or row_count == 0:
        raise DatasetValidationError(
            "The dataset contains no data rows to analyze. Please upload a file with at least one row and one column.",
            status_code=400,
        )

    if row_count > max_rows_limit:
        raise DatasetValidationError(
            (
                f"Dataset contains {row_count:,} rows, exceeding the configured limit of "
                f"{max_rows_limit:,} rows. DataLens never silently truncates datasets. "
                "Please filter or split the file, or increase DATALENS_MAX_ROWS_LIMIT."
            ),
            status_code=413,
        )

    if col_count > max_columns_limit:
        raise DatasetValidationError(
            (
                f"Dataset contains {col_count:,} columns, exceeding the configured limit of "
                f"{max_columns_limit:,} columns. Please reduce column count or increase DATALENS_MAX_COLUMNS_LIMIT."
            ),
            status_code=413,
        )


def parse_csv_bytes(
    raw_bytes: bytes,
    *,
    has_header: bool,
    max_rows_limit: int,
    max_columns_limit: int,
) -> tuple[pd.DataFrame, str, str, list[str]]:
    """Parse CSV bytes with encoding and delimiter detection."""
    encoding = detect_csv_encoding(raw_bytes)
    text = raw_bytes.decode(encoding)
    if not text.strip():
        raise DatasetValidationError(
            "The uploaded CSV file contains no readable content.",
            status_code=400,
        )

    delimiter = detect_csv_delimiter(text[:16_384])

    try:
        df = pd.read_csv(
            BytesIO(raw_bytes),
            encoding=encoding,
            sep=delimiter,
            header=0 if has_header else None,
            skip_blank_lines=True,
            low_memory=False,
        )
    except pd.errors.EmptyDataError as exc:
        raise DatasetValidationError(
            "The uploaded CSV file has no columns or rows to parse.",
            status_code=400,
        ) from exc
    except pd.errors.ParserError as exc:
        raise DatasetValidationError(
            f"Malformed CSV structure: {exc}",
            status_code=400,
        ) from exc
    except Exception as exc:
        raise DatasetValidationError(
            f"Unable to parse CSV file: {exc}",
            status_code=400,
        ) from exc

    df, warnings = _normalize_columns(df, has_header=has_header)
    _enforce_dimension_limits(
        df,
        max_rows_limit=max_rows_limit,
        max_columns_limit=max_columns_limit,
    )
    return df, encoding, delimiter, warnings


def inspect_excel_sheets(raw_bytes: bytes, file_ext: str) -> list[str]:
    """Return available sheet names for XLSX or XLS workbooks."""
    try:
        if file_ext == ".xlsx":
            wb = openpyxl.load_workbook(BytesIO(raw_bytes), read_only=True, data_only=True)
            try:
                sheets = list(wb.sheetnames)
            finally:
                wb.close()
            return sheets
        if file_ext == ".xls":
            book = xlrd.open_workbook(file_contents=raw_bytes)
            return list(book.sheet_names())
    except (zipfile.BadZipFile, InvalidFileException, XLRDError, OSError, ValueError) as exc:
        raise DatasetValidationError(
            f"The uploaded Excel file appears corrupted or invalid: {exc}",
            status_code=400,
        ) from exc

    raise DatasetValidationError(f"Unsupported Excel extension '{file_ext}'.", status_code=400)


def parse_excel_bytes(
    raw_bytes: bytes,
    *,
    file_ext: str,
    sheet_name: str | None,
    has_header: bool,
    max_rows_limit: int,
    max_columns_limit: int,
) -> tuple[pd.DataFrame, list[str], str, list[str]]:
    """Parse an Excel worksheet into a validated DataFrame."""
    available_sheets = inspect_excel_sheets(raw_bytes, file_ext)
    if not available_sheets:
        raise DatasetValidationError(
            "The Excel workbook contains no worksheets.",
            status_code=400,
        )

    target_sheet = sheet_name if sheet_name else available_sheets[0]
    if target_sheet not in available_sheets:
        raise DatasetValidationError(
            f"Worksheet '{target_sheet}' was not found. Available sheets: {', '.join(available_sheets)}.",
            status_code=400,
        )

    engine = "openpyxl" if file_ext == ".xlsx" else "xlrd"
    try:
        df = pd.read_excel(
            BytesIO(raw_bytes),
            sheet_name=target_sheet,
            header=0 if has_header else None,
            engine=engine,
        )
    except Exception as exc:
        raise DatasetValidationError(
            f"Unable to read worksheet '{target_sheet}': {exc}",
            status_code=400,
        ) from exc

    # Drop completely empty trailing rows/columns often left by Excel formatting
    df = df.dropna(how="all").dropna(axis=1, how="all")

    df, warnings = _normalize_columns(df, has_header=has_header)
    if len(available_sheets) > 1:
        warnings.insert(
            0,
            f"Workbook contains {len(available_sheets)} worksheets; currently displaying '{target_sheet}'.",
        )

    _enforce_dimension_limits(
        df,
        max_rows_limit=max_rows_limit,
        max_columns_limit=max_columns_limit,
    )
    return df, available_sheets, target_sheet, warnings


def parse_dataset_bytes(
    raw_bytes: bytes,
    *,
    filename: str,
    max_upload_size_mb: int,
    max_rows_limit: int,
    max_columns_limit: int,
    sheet_name: str | None = None,
    has_header: bool = True,
) -> dict[str, Any]:
    """Validate and parse CSV/XLSX/XLS bytes into a DataFrame and file metadata."""
    ext = validate_file_extension(filename)
    validate_file_size(raw_bytes, max_upload_size_mb)

    if ext == ".csv":
        df, encoding, delimiter, warnings = parse_csv_bytes(
            raw_bytes,
            has_header=has_header,
            max_rows_limit=max_rows_limit,
            max_columns_limit=max_columns_limit,
        )
        return {
            "df": df,
            "file_format": "csv",
            "ext": ext,
            "encoding": encoding,
            "delimiter": delimiter,
            "selected_sheet": None,
            "available_sheets": [],
            "warnings": warnings,
        }

    df, available_sheets, selected_sheet, warnings = parse_excel_bytes(
        raw_bytes,
        file_ext=ext,
        sheet_name=sheet_name,
        has_header=has_header,
        max_rows_limit=max_rows_limit,
        max_columns_limit=max_columns_limit,
    )
    return {
        "df": df,
        "file_format": ext.lstrip("."),
        "ext": ext,
        "encoding": None,
        "delimiter": None,
        "selected_sheet": selected_sheet,
        "available_sheets": available_sheets,
        "warnings": warnings,
    }


def save_dataset_snapshots(
    dataset_dir: Path,
    *,
    raw_bytes: bytes,
    ext: str,
    df: pd.DataFrame,
) -> None:
    """Persist raw upload plus separate original and working dataset snapshots."""
    dataset_dir.mkdir(parents=True, exist_ok=True)
    raw_path = dataset_dir / f"raw_upload{ext}"
    raw_path.write_bytes(raw_bytes)
    df.to_pickle(dataset_dir / "original.pkl")
    df.to_pickle(dataset_dir / "working.pkl")


def update_working_and_original_snapshots(dataset_dir: Path, df: pd.DataFrame) -> None:
    """Replace original and working snapshots when switching Excel worksheets."""
    df.to_pickle(dataset_dir / "original.pkl")
    df.to_pickle(dataset_dir / "working.pkl")


def load_raw_upload_bytes(dataset_dir: Path, file_format: str) -> bytes:
    """Load the stored raw upload bytes for re-parsing another Excel worksheet."""
    raw_path = dataset_dir / f"raw_upload.{file_format}"
    if not raw_path.exists():
        raise DatasetValidationError("Original uploaded file is no longer available on disk.", status_code=404)
    return raw_path.read_bytes()


def load_dataframe_snapshot(dataset_dir: Path, version: str = "working") -> pd.DataFrame:
    """Load either the working or original DataFrame snapshot."""
    filename = "original.pkl" if version == "original" else "working.pkl"
    path = dataset_dir / filename
    if not path.exists():
        raise DatasetValidationError("Dataset snapshot was not found.", status_code=404)
    return pd.read_pickle(path)


def delete_dataset_files(dataset_dir: Path) -> None:
    """Remove all stored files for a dataset."""
    if dataset_dir.exists():
        shutil.rmtree(dataset_dir, ignore_errors=True)


def generate_dataset_id() -> str:
    """Return a new UUID4 string for dataset identification."""
    return str(uuid.uuid4())


def to_json_safe_value(value: Any) -> Any:
    """Convert Pandas/NumPy/datetime/float edge values into JSON-serializable primitives."""
    if value is None:
        return None
    if isinstance(value, (bool, np.bool_)):
        return bool(value)
    if isinstance(value, (int, np.integer)):
        return int(value)
    if isinstance(value, (float, np.floating)):
        float_val = float(value)
        if math.isnan(float_val) or math.isinf(float_val):
            return None
        return float_val
    if isinstance(value, pd.Timestamp):
        if pd.isna(value):
            return None
        return value.isoformat()
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    if pd.isna(value):
        return None
    return str(value)


def build_preview(df: pd.DataFrame, *, page: int = 1, page_size: int = 25) -> dict[str, Any]:
    """Return a paginated, JSON-safe slice of rows without copying the entire DataFrame."""
    total_rows = int(len(df))
    total_pages = max(1, math.ceil(total_rows / page_size)) if total_rows > 0 else 1
    safe_page = min(max(1, page), total_pages)

    start_idx = (safe_page - 1) * page_size
    end_idx = min(start_idx + page_size, total_rows)
    slice_df = df.iloc[start_idx:end_idx]

    columns = [str(col) for col in df.columns]
    rows: list[dict[str, Any]] = []
    for row_pos, (_, series) in enumerate(slice_df.iterrows()):
        row_dict: dict[str, Any] = {"__row_index": start_idx + row_pos + 1}
        for col in df.columns:
            row_dict[str(col)] = to_json_safe_value(series[col])
        rows.append(row_dict)

    return {
        "page": safe_page,
        "page_size": page_size,
        "total_rows": total_rows,
        "total_pages": total_pages,
        "columns": columns,
        "rows": rows,
    }
