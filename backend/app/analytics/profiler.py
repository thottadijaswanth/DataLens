"""Deterministic automated dataset profiling and semantic column classification."""

from __future__ import annotations

import math
import re
from typing import Any

import numpy as np
import pandas as pd

from app.schemas.dataset import (
    CategoryCount,
    ColumnProfile,
    DatasetOverview,
    DatasetProfile,
    DatetimeStats,
    NumericStats,
    SemanticType,
)


ID_NAME_PATTERN = re.compile(
    r"(^id$|_id$|^id_|uuid|guid|identifier|account_?no|invoice_?no|order_?no|"
    r"user_?id|customer_?id|employee_?id|record_?id|serial|sku|code$)",
    re.IGNORECASE,
)
ID_TOKEN_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$")
PURE_NUMBER_PATTERN = re.compile(r"^[+-]?\d+(\.\d+)?$")
BOOLEAN_TEXT_PAIRS = {
    frozenset({"true", "false"}),
    frozenset({"yes", "no"}),
    frozenset({"y", "n"}),
    frozenset({"t", "f"}),
    frozenset({"true"}),
    frozenset({"false"}),
    frozenset({"yes"}),
    frozenset({"no"}),
}
DELIMITER_DISPLAY_NAMES = {
    ",": "Comma (,)",
    ";": "Semicolon (;)",
    "\t": "Tab (\\t)",
    "|": "Pipe (|)",
}


def format_bytes(num_bytes: int) -> str:
    """Format byte counts into readable B/KB/MB strings."""
    if num_bytes < 1024:
        return f"{num_bytes} B"
    if num_bytes < 1024 * 1024:
        return f"{num_bytes / 1024:.1f} KB"
    return f"{num_bytes / (1024 * 1024):.2f} MB"


def _round_optional(value: float | None, digits: int = 4) -> float | None:
    if value is None:
        return None
    if math.isnan(value) or math.isinf(value):
        return None
    return round(float(value), digits)


def _classify_column(
    series: pd.Series,
    col_name: str,
) -> tuple[SemanticType, str, pd.Series | None, pd.Series | None]:
    """
    Classify a column into one of:
    numerical, categorical, boolean, datetime, text, identifier.
    Returns (semantic_type, reason, parsed_numeric_series, parsed_datetime_series).
    """
    non_null = series.dropna()
    non_null_count = int(len(non_null))

    if non_null_count == 0:
        return "text", "All values are missing; defaulted to text", None, None

    # 1. Native boolean dtype
    if pd.api.types.is_bool_dtype(series):
        return "boolean", "Detected native boolean values", None, None

    # 2. Native datetime dtype
    if pd.api.types.is_datetime64_any_dtype(series):
        return "datetime", "Detected native date/time values", None, non_null

    unique_count = int(non_null.nunique())
    unique_ratio = unique_count / non_null_count

    # 3. Native numeric dtype: distinguish boolean 0/1, identifiers, and measurements
    if pd.api.types.is_numeric_dtype(series):
        finite_numeric = pd.to_numeric(non_null, errors="coerce")
        finite_numeric = finite_numeric[np.isfinite(finite_numeric)]

        if len(finite_numeric) > 0:
            unique_vals = set(finite_numeric.unique().tolist())
            if unique_vals.issubset({0, 1, 0.0, 1.0}) and len(unique_vals) <= 2:
                if ID_NAME_PATTERN.search(col_name) is None:
                    return "boolean", "Binary numeric values (0/1)", None, None

            is_integer_like = bool((finite_numeric % 1 == 0).all())
            if is_integer_like:
                if ID_NAME_PATTERN.search(col_name) and unique_ratio >= 0.85 and non_null_count >= 3:
                    return (
                        "identifier",
                        f"Identifier-like column name with {unique_ratio * 100:.0f}% unique integers",
                        None,
                        None,
                    )

                if non_null_count >= 10 and unique_ratio == 1.0:
                    sorted_vals = np.sort(finite_numeric.to_numpy())
                    diffs = np.diff(sorted_vals)
                    is_sequential = bool(len(diffs) > 0 and np.all(diffs == 1))
                    if is_sequential or ID_NAME_PATTERN.search(col_name):
                        return (
                            "identifier",
                            "100% unique sequential integer values",
                            None,
                            None,
                        )

        return "numerical", "Detected numeric measurements/quantities", finite_numeric, None

    # 4. Object / string column analysis
    str_values = non_null.astype(str).str.strip()
    lower_unique = frozenset(str_values.str.lower().unique().tolist())

    if len(lower_unique) <= 2 and lower_unique in BOOLEAN_TEXT_PAIRS:
        return "boolean", "Binary boolean text labels (e.g., True/False or Yes/No)", None, None

    # 5. Check datetime strings (exclude pure integer/decimal strings like years or IDs)
    sample_str = str_values.head(200)
    non_pure_numeric = sample_str[~sample_str.str.match(PURE_NUMBER_PATTERN)]
    if len(non_pure_numeric) >= max(1, int(len(sample_str) * 0.8)):
        parsed_sample = pd.to_datetime(sample_str, errors="coerce", format="mixed")
        success_rate = float(parsed_sample.notna().mean())
        if success_rate >= 0.85:
            full_parsed = pd.to_datetime(str_values, errors="coerce", format="mixed")
            if float(full_parsed.notna().mean()) >= 0.85:
                return (
                    "datetime",
                    f"Parsed {full_parsed.notna().mean() * 100:.0f}% of values as dates/timestamps",
                    None,
                    full_parsed.dropna(),
                )

    # 6. Check numeric strings (e.g., formatted numbers stored as text)
    cleaned_num_str = str_values.str.replace(",", "", regex=False)
    parsed_num = pd.to_numeric(cleaned_num_str, errors="coerce")
    finite_mask = parsed_num.notna() & np.isfinite(parsed_num)
    if float(finite_mask.mean()) >= 0.90:
        valid_nums = parsed_num[finite_mask]
        if ID_NAME_PATTERN.search(col_name) and unique_ratio >= 0.85 and non_null_count >= 3:
            return (
                "identifier",
                f"Identifier-like column name with {unique_ratio * 100:.0f}% unique numeric codes",
                None,
                None,
            )
        return (
            "numerical",
            "Numeric values stored as text strings",
            valid_nums,
            None,
        )

    # 7. Check identifier strings (UUIDs, IDs, codes)
    if ID_NAME_PATTERN.search(col_name) and unique_ratio >= 0.85 and non_null_count >= 3:
        return (
            "identifier",
            f"Identifier-like name with {unique_ratio * 100:.0f}% unique values",
            None,
            None,
        )

    if non_null_count >= 10 and unique_ratio == 1.0:
        token_ratio = float(sample_str.str.match(ID_TOKEN_PATTERN).mean())
        if token_ratio >= 0.90:
            return (
                "identifier",
                "100% unique structured alphanumeric tokens",
                None,
                None,
            )

    # 8. Categorical vs free-form Text
    avg_len = float(str_values.str.len().mean())
    if avg_len > 50 or (unique_count > 30 and unique_ratio > 0.70):
        return (
            "text",
            f"High-cardinality or long text (avg {avg_len:.0f} chars, {unique_count} unique)",
            None,
            None,
        )

    return (
        "categorical",
        f"Discrete categories ({unique_count} unique values)",
        None,
        None,
    )


def _compute_category_summary(
    series: pd.Series,
    non_null_count: int,
) -> tuple[CategoryCount | None, list[CategoryCount], list[CategoryCount]]:
    """Compute most frequent, least frequent, and top category distribution."""
    if non_null_count == 0:
        return None, [], []

    counts = series.dropna().astype(str).value_counts()
    if len(counts) == 0:
        return None, [], []

    entries = [
        CategoryCount(
            value=str(val),
            count=int(cnt),
            percentage=round((int(cnt) / non_null_count) * 100, 2),
        )
        for val, cnt in counts.items()
    ]

    most_frequent = entries[0]
    least_frequent = list(reversed(entries[-3:])) if len(entries) > 1 else []
    distribution = entries[:10]
    return most_frequent, least_frequent, distribution


def profile_dataframe(
    df: pd.DataFrame,
    *,
    dataset_name: str,
    file_format: str,
    file_size_bytes: int,
    encoding: str | None = None,
    delimiter: str | None = None,
    has_header: bool = True,
    selected_sheet: str | None = None,
    available_sheets: list[str] | None = None,
    ingestion_warnings: list[str] | None = None,
) -> DatasetProfile:
    """Generate a complete dataset overview and column-level profile."""
    row_count, col_count = df.shape
    total_cells = int(row_count * col_count)
    memory_bytes = int(df.memory_usage(deep=True).sum())

    warnings = list(ingestion_warnings or [])
    columns_profile: list[ColumnProfile] = []
    type_counts: dict[str, int] = {
        "numerical": 0,
        "categorical": 0,
        "boolean": 0,
        "datetime": 0,
        "text": 0,
        "identifier": 0,
    }
    detected_dtypes: dict[str, str] = {}

    for col in df.columns:
        col_name = str(col)
        series = df[col]
        raw_dtype = str(series.dtype)
        detected_dtypes[col_name] = raw_dtype

        non_null_count = int(series.notna().sum())
        missing_count = int(row_count - non_null_count)
        missing_pct = round((missing_count / row_count) * 100, 2) if row_count > 0 else 0.0

        unique_count = int(series.dropna().nunique())
        duplicate_value_count = max(0, non_null_count - unique_count)
        duplicate_freq = (
            round((duplicate_value_count / non_null_count) * 100, 2)
            if non_null_count > 0
            else 0.0
        )

        semantic_type, reason, parsed_num, parsed_dt = _classify_column(series, col_name)
        type_counts[semantic_type] += 1

        sample_values = [str(v) for v in series.dropna().unique()[:5]]

        numeric_stats: NumericStats | None = None
        datetime_stats: DatetimeStats | None = None
        most_frequent: CategoryCount | None = None
        least_frequent: list[CategoryCount] = []
        category_distribution: list[CategoryCount] = []

        if semantic_type == "numerical" and parsed_num is not None and len(parsed_num) > 0:
            if pd.api.types.is_numeric_dtype(series):
                raw_num = pd.to_numeric(series.dropna(), errors="coerce")
                inf_count = int(np.isinf(raw_num).sum())
                if inf_count > 0:
                    warnings.append(
                        f"Column '{col_name}' contains {inf_count} infinite value(s) excluded from summary statistics."
                    )
            elif raw_dtype == "object":
                warnings.append(
                    f"Column '{col_name}' contains numeric values stored as text ({raw_dtype}); type conversion recommended."
                )

            q1 = float(parsed_num.quantile(0.25))
            q3 = float(parsed_num.quantile(0.75))
            std_val = float(parsed_num.std(ddof=1)) if len(parsed_num) > 1 else 0.0
            numeric_stats = NumericStats(
                min=_round_optional(float(parsed_num.min())),
                max=_round_optional(float(parsed_num.max())),
                mean=_round_optional(float(parsed_num.mean())),
                median=_round_optional(float(parsed_num.median())),
                std=_round_optional(std_val),
                q1=_round_optional(q1),
                q3=_round_optional(q3),
                iqr=_round_optional(q3 - q1),
            )
        elif semantic_type == "datetime" and parsed_dt is not None and len(parsed_dt) > 0:
            dt_min = parsed_dt.min()
            dt_max = parsed_dt.max()
            datetime_stats = DatetimeStats(
                min=dt_min.isoformat() if pd.notna(dt_min) else None,
                max=dt_max.isoformat() if pd.notna(dt_max) else None,
            )
            most_frequent, least_frequent, category_distribution = _compute_category_summary(
                parsed_dt.dt.strftime("%Y-%m-%d"),
                int(len(parsed_dt)),
            )
        else:
            most_frequent, least_frequent, category_distribution = _compute_category_summary(
                series,
                non_null_count,
            )

        columns_profile.append(
            ColumnProfile(
                name=col_name,
                semantic_type=semantic_type,
                classification_reason=reason,
                raw_dtype=raw_dtype,
                non_null_count=non_null_count,
                missing_count=missing_count,
                missing_percentage=missing_pct,
                unique_count=unique_count,
                duplicate_value_count=duplicate_value_count,
                duplicate_value_frequency=duplicate_freq,
                sample_values=sample_values,
                numeric_stats=numeric_stats,
                datetime_stats=datetime_stats,
                most_frequent=most_frequent,
                least_frequent=least_frequent,
                category_distribution=category_distribution,
            )
        )

    overview = DatasetOverview(
        dataset_name=dataset_name,
        file_format=file_format,
        file_size_bytes=file_size_bytes,
        row_count=int(row_count),
        column_count=int(col_count),
        total_cells=total_cells,
        memory_bytes=memory_bytes,
        memory_formatted=format_bytes(memory_bytes),
        column_names=[str(col) for col in df.columns],
        detected_dtypes=detected_dtypes,
        encoding=encoding,
        delimiter=DELIMITER_DISPLAY_NAMES.get(delimiter, delimiter) if delimiter else None,
        has_header=has_header,
        selected_sheet=selected_sheet,
        available_sheets=available_sheets or [],
    )

    return DatasetProfile(
        overview=overview,
        type_counts=type_counts,
        columns=columns_profile,
        warnings=warnings,
    )
