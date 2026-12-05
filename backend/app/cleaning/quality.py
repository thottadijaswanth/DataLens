"""Automated data quality analysis, outlier detection, and cleaning recommendations."""

from __future__ import annotations

import math
import re
from typing import Any

import numpy as np
import pandas as pd

from app.schemas.cleaning import (
    CleaningRecommendation,
    ColumnOutlierSummary,
    OutlierMethod,
    QualityAnalysisResponse,
    QualityIssue,
    QualityScoreBreakdown,
    QualityScoreFactor,
)
from app.schemas.dataset import DatasetProfile


SENTINEL_NULL_STRINGS = {
    "n/a",
    "na",
    "null",
    "none",
    "nan",
    "nil",
    "?",
    "-",
    "--",
    "missing",
    "unknown",
}
DATE_PATTERN = re.compile(
    r"^(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})"
)


def _severity_from_pct(pct: float) -> str:
    if pct >= 15.0:
        return "high"
    if pct >= 5.0:
        return "medium"
    return "low"


def _grade_from_score(score: float) -> str:
    if score >= 90.0:
        return "Excellent"
    if score >= 75.0:
        return "Good"
    if score >= 55.0:
        return "Fair"
    return "Needs Attention"


def _detect_date_format_style(val: str) -> str:
    s = val.strip()
    if re.match(r"^\d{4}-\d{1,2}-\d{1,2}", s):
        return "ISO (YYYY-MM-DD)"
    if re.match(r"^\d{4}/\d{1,2}/\d{1,2}", s):
        return "Slash (YYYY/MM/DD)"
    if re.match(r"^\d{1,2}/\d{1,2}/\d{2,4}", s):
        return "Slash (MM/DD/YYYY)"
    if re.match(r"^\d{1,2}-\d{1,2}-\d{2,4}", s):
        return "Dash (DD-MM-YYYY)"
    return "Other"


def _detect_outliers_for_series(
    col_name: str,
    series: pd.Series,
    method: OutlierMethod,
    z_threshold: float,
) -> ColumnOutlierSummary:
    """Detect outliers via IQR or Z-score without modifying data."""
    numeric = pd.to_numeric(series, errors="coerce")
    finite = numeric[np.isfinite(numeric)]
    count = int(len(finite))

    if count < 4:
        return ColumnOutlierSummary(
            column=col_name,
            method=method,
            outlier_count=0,
            outlier_percentage=0.0,
            lower_bound=None,
            upper_bound=None,
            threshold_description="Insufficient non-null values (< 4) for outlier detection",
            sample_outliers=[],
            note="Outliers are informational only and are never deleted automatically.",
        )

    if method == "iqr":
        q1 = float(finite.quantile(0.25))
        q3 = float(finite.quantile(0.75))
        iqr = q3 - q1
        lower = q1 - 1.5 * iqr
        upper = q3 + 1.5 * iqr
        mask = (finite < lower) | (finite > upper) if iqr > 0 else pd.Series(False, index=finite.index)
        threshold_desc = (
            f"IQR rule: outside [{lower:.2f}, {upper:.2f}] (Q1 - 1.5×IQR to Q3 + 1.5×IQR)"
            if iqr > 0
            else "IQR is 0 (central 50% of values are identical)"
        )
    else:
        mean_val = float(finite.mean())
        std_val = float(finite.std(ddof=1))
        if std_val == 0 or math.isnan(std_val):
            lower = mean_val
            upper = mean_val
            mask = pd.Series(False, index=finite.index)
            threshold_desc = "Standard deviation is 0 (all values are identical)"
        else:
            lower = mean_val - z_threshold * std_val
            upper = mean_val + z_threshold * std_val
            z_scores = (finite - mean_val).abs() / std_val
            mask = z_scores > z_threshold
            threshold_desc = f"Z-score rule: |z| > {z_threshold:.1f} (outside [{lower:.2f}, {upper:.2f}])"

    outliers_vals = finite[mask]
    outlier_count = int(len(outliers_vals))
    outlier_pct = round((outlier_count / count) * 100, 2) if count > 0 else 0.0
    samples = [round(float(v), 4) for v in outliers_vals.head(5).tolist()]

    return ColumnOutlierSummary(
        column=col_name,
        method=method,
        outlier_count=outlier_count,
        outlier_percentage=outlier_pct,
        lower_bound=round(lower, 4) if lower is not None else None,
        upper_bound=round(upper, 4) if upper is not None else None,
        threshold_description=threshold_desc,
        sample_outliers=samples,
        note=(
            "An outlier is not necessarily an error—it may represent valid extreme behavior "
            "(such as high-value enterprise orders). Review before transforming."
        ),
    )


def analyze_dataset_quality(
    df: pd.DataFrame,
    profile: DatasetProfile,
    *,
    dataset_id: str,
    dataset_name: str,
    outlier_method: OutlierMethod = "iqr",
    z_threshold: float = 3.0,
    rejected_ids: set[str] | None = None,
) -> QualityAnalysisResponse:
    """Run deterministic data quality analysis, scoring, and cleaning recommendations."""
    rejected = rejected_ids or set()
    row_count, col_count = df.shape
    total_cells = max(1, row_count * col_count)

    issues: list[QualityIssue] = []
    recommendations: list[CleaningRecommendation] = []
    outliers: list[ColumnOutlierSummary] = []

    col_meta = {col.name: col for col in profile.columns}

    # 1. Missing values (true nulls + whitespace-only strings)
    total_missing_cells = 0
    for col in df.columns:
        col_name = str(col)
        series = df[col]
        null_mask = series.isna()
        whitespace_empty_count = 0
        if pd.api.types.is_object_dtype(series) or pd.api.types.is_string_dtype(series):
            non_null_str = series.dropna().astype(str)
            whitespace_empty_count = int((non_null_str.str.strip() == "").sum())
        col_missing = int(null_mask.sum()) + whitespace_empty_count
        total_missing_cells += col_missing

        if col_missing > 0 and row_count > 0:
            pct = round((col_missing / row_count) * 100, 2)
            issue_id = f"missing:{col_name}"
            issues.append(
                QualityIssue(
                    id=issue_id,
                    category="missing_values",
                    severity=_severity_from_pct(pct),
                    column=col_name,
                    affected_count=col_missing,
                    affected_percentage=pct,
                    title=f"Missing values in '{col_name}'",
                    description=f"{col_missing:,} of {row_count:,} records ({pct}%) are null or blank.",
                )
            )

            sem_type = col_meta[col_name].semantic_type if col_name in col_meta else "text"
            if sem_type == "numerical" and col_meta[col_name].numeric_stats is not None:
                stats = col_meta[col_name].numeric_stats
                mean_val = stats.mean if stats and stats.mean is not None else 0.0
                median_val = stats.median if stats and stats.median is not None else 0.0
                std_val = stats.std if stats and stats.std is not None else 0.0
                skewed = std_val > 0 and abs(mean_val - median_val) > 0.1 * std_val

                op = "fill_missing_median" if skewed else "fill_missing_mean"
                stat_label = "median" if skewed else "mean"
                fill_val = median_val if skewed else mean_val
                rec_id = f"rec:{op}:{col_name}"
                recommendations.append(
                    CleaningRecommendation(
                        id=rec_id,
                        issue_id=issue_id,
                        issue=f"Column '{col_name}' has {col_missing:,} missing value(s) ({pct}%).",
                        operation=op,
                        operation_label=f"Fill missing '{col_name}' with {stat_label} ({fill_val:.2f})",
                        column=col_name,
                        params={},
                        reason=(
                            f"Using the {stat_label} preserves dataset size and "
                            + (
                                "resists distortion from skewness."
                                if skewed
                                else "matches the symmetric center of the distribution."
                            )
                        ),
                        expected_impact=f"Fills {col_missing:,} missing cell(s) in '{col_name}'.",
                        priority="high" if pct >= 10 else "medium",
                        rejected=rec_id in rejected,
                    )
                )
            elif sem_type in ("categorical", "boolean"):
                mode_info = col_meta[col_name].most_frequent if col_name in col_meta else None
                mode_label = f" ('{mode_info.value}')" if mode_info else ""
                rec_id = f"rec:fill_missing_mode:{col_name}"
                recommendations.append(
                    CleaningRecommendation(
                        id=rec_id,
                        issue_id=issue_id,
                        issue=f"Column '{col_name}' has {col_missing:,} missing value(s) ({pct}%).",
                        operation="fill_missing_mode",
                        operation_label=f"Fill missing '{col_name}' with mode{mode_label}",
                        column=col_name,
                        params={},
                        reason="Mode imputation replaces missing categorical/boolean values with the most common category.",
                        expected_impact=f"Fills {col_missing:,} missing cell(s) in '{col_name}'.",
                        priority="high" if pct >= 10 else "medium",
                        rejected=rec_id in rejected,
                    )
                )
            elif sem_type == "identifier" or pct >= 50:
                rec_id = f"rec:drop_missing_rows:{col_name}"
                recommendations.append(
                    CleaningRecommendation(
                        id=rec_id,
                        issue_id=issue_id,
                        issue=f"Column '{col_name}' has {col_missing:,} missing value(s) ({pct}%).",
                        operation="drop_missing_rows",
                        operation_label=f"Remove rows missing '{col_name}'",
                        column=col_name,
                        params={},
                        reason="Identifier or heavily sparse fields cannot be reliably guessed via statistical averages.",
                        expected_impact=f"Removes {col_missing:,} incomplete row(s).",
                        priority="medium",
                        rejected=rec_id in rejected,
                    )
                )

    missing_pct = round((total_missing_cells / total_cells) * 100, 2) if row_count > 0 else 0.0

    # 2. Duplicate rows and duplicate identifiers
    dup_row_count = int(df.duplicated().sum())
    dup_row_pct = round((dup_row_count / row_count) * 100, 2) if row_count > 0 else 0.0
    if dup_row_count > 0:
        issue_id = "duplicates:rows"
        issues.append(
            QualityIssue(
                id=issue_id,
                category="duplicates",
                severity=_severity_from_pct(dup_row_pct),
                column=None,
                affected_count=dup_row_count,
                affected_percentage=dup_row_pct,
                title="Exact duplicate rows detected",
                description=f"{dup_row_count:,} row(s) ({dup_row_pct}%) are identical across all columns.",
            )
        )
        rec_id = "rec:remove_duplicates"
        recommendations.append(
            CleaningRecommendation(
                id=rec_id,
                issue_id=issue_id,
                issue=f"Dataset contains {dup_row_count:,} exact duplicate row(s) ({dup_row_pct}%).",
                operation="remove_duplicates",
                operation_label="Remove duplicate rows (keep first)",
                column=None,
                params={"keep": "first"},
                reason="Duplicate rows inflate counts, distort averages, and bias downstream models.",
                expected_impact=f"Removes {dup_row_count:,} duplicate row(s) while preserving unique records.",
                priority="high" if dup_row_pct >= 5 else "medium",
                rejected=rec_id in rejected,
            )
        )

    dup_id_columns: list[str] = []
    for col_info in profile.columns:
        if col_info.semantic_type == "identifier" and col_info.duplicate_value_count > 0:
            dup_id_columns.append(col_info.name)
            pct = col_info.duplicate_value_frequency
            issues.append(
                QualityIssue(
                    id=f"duplicates:id:{col_info.name}",
                    category="duplicates",
                    severity=_severity_from_pct(pct),
                    column=col_info.name,
                    affected_count=col_info.duplicate_value_count,
                    affected_percentage=pct,
                    title=f"Duplicate identifiers in '{col_info.name}'",
                    description=(
                        f"{col_info.duplicate_value_count:,} repeated identifier value(s) detected in '{col_info.name}'."
                    ),
                )
            )

    # 3. Inconsistent data, whitespace, case, dates, mixed types, sentinels
    inconsistent_cells = 0
    sentinel_cells = 0
    inf_cells = 0

    for col in df.columns:
        col_name = str(col)
        series = df[col]
        sem_type = col_meta[col_name].semantic_type if col_name in col_meta else "text"

        if pd.api.types.is_numeric_dtype(series):
            num = pd.to_numeric(series.dropna(), errors="coerce")
            inf_cnt = int(np.isinf(num).sum())
            if inf_cnt > 0:
                inf_cells += inf_cnt
                pct = round((inf_cnt / max(1, row_count)) * 100, 2)
                issues.append(
                    QualityIssue(
                        id=f"unexpected:inf:{col_name}",
                        category="unexpected_values",
                        severity="high",
                        column=col_name,
                        affected_count=inf_cnt,
                        affected_percentage=pct,
                        title=f"Infinite values in '{col_name}'",
                        description=f"Detected {inf_cnt:,} positive/negative infinity value(s).",
                    )
                )

        if sem_type == "numerical":
            summary = _detect_outliers_for_series(col_name, series, outlier_method, z_threshold)
            outliers.append(summary)
            if summary.outlier_count > 0:
                issues.append(
                    QualityIssue(
                        id=f"outliers:{col_name}",
                        category="outliers",
                        severity="low",
                        column=col_name,
                        affected_count=summary.outlier_count,
                        affected_percentage=summary.outlier_percentage,
                        title=f"Potential outliers in '{col_name}'",
                        description=f"{summary.outlier_count:,} value(s) ({summary.outlier_percentage}%) lie outside {summary.threshold_description}.",
                    )
                )
                if summary.outlier_percentage >= 2.0:
                    rec_id = f"rec:handle_outliers:cap:{col_name}"
                    recommendations.append(
                        CleaningRecommendation(
                            id=rec_id,
                            issue_id=f"outliers:{col_name}",
                            issue=f"Column '{col_name}' has {summary.outlier_count:,} outlier(s) ({summary.outlier_percentage}%).",
                            operation="handle_outliers",
                            operation_label=f"Cap extreme outliers in '{col_name}' to IQR bounds (optional)",
                            column=col_name,
                            params={"strategy": "cap_iqr"},
                            reason="Capping (Winsorizing) limits extreme leverage without deleting valid records. Only apply if extremes are measurement noise.",
                            expected_impact=f"Clamps {summary.outlier_count:,} extreme value(s) in '{col_name}' to IQR fences.",
                            priority="low",
                            rejected=rec_id in rejected,
                        )
                    )

        # String/object inspections
        if pd.api.types.is_object_dtype(series) or pd.api.types.is_string_dtype(series):
            non_null = series.dropna().astype(str)
            n_non_null = int(len(non_null))
            if n_non_null == 0:
                continue

            # 3a. Sentinel null strings
            lowered_stripped = non_null.str.strip().str.lower()
            sentinel_mask = lowered_stripped.isin(SENTINEL_NULL_STRINGS)
            s_cnt = int(sentinel_mask.sum())
            if s_cnt > 0:
                sentinel_cells += s_cnt
                pct = round((s_cnt / max(1, row_count)) * 100, 2)
                issue_id = f"sentinel:{col_name}"
                issues.append(
                    QualityIssue(
                        id=issue_id,
                        category="unexpected_values",
                        severity=_severity_from_pct(pct),
                        column=col_name,
                        affected_count=s_cnt,
                        affected_percentage=pct,
                        title=f"Placeholder null strings in '{col_name}'",
                        description=f"Found {s_cnt:,} literal placeholder value(s) such as 'N/A', 'null', or '?' stored as text.",
                    )
                )
                rec_id = f"rec:replace_sentinel_nulls:{col_name}"
                recommendations.append(
                    CleaningRecommendation(
                        id=rec_id,
                        issue_id=issue_id,
                        issue=f"Column '{col_name}' stores {s_cnt:,} text placeholder(s) (e.g., 'N/A', 'null').",
                        operation="replace_sentinel_nulls",
                        operation_label=f"Convert text placeholders in '{col_name}' to true nulls",
                        column=col_name,
                        params={},
                        reason="Text placeholders prevent numeric/date parsing and distort category counts.",
                        expected_impact=f"Standardizes {s_cnt:,} placeholder cell(s) as missing values.",
                        priority="high",
                        rejected=rec_id in rejected,
                    )
                )

            # 3b. Leading/trailing whitespace
            ws_mask = non_null != non_null.str.strip()
            ws_cnt = int(ws_mask.sum())
            if ws_cnt > 0:
                inconsistent_cells += ws_cnt
                pct = round((ws_cnt / max(1, row_count)) * 100, 2)
                issue_id = f"whitespace:{col_name}"
                issues.append(
                    QualityIssue(
                        id=issue_id,
                        category="whitespace",
                        severity=_severity_from_pct(pct),
                        column=col_name,
                        affected_count=ws_cnt,
                        affected_percentage=pct,
                        title=f"Extra whitespace in '{col_name}'",
                        description=f"{ws_cnt:,} value(s) contain leading or trailing spaces.",
                    )
                )
                rec_id = f"rec:trim_whitespace:{col_name}"
                recommendations.append(
                    CleaningRecommendation(
                        id=rec_id,
                        issue_id=issue_id,
                        issue=f"Column '{col_name}' has {ws_cnt:,} value(s) with leading/trailing spaces.",
                        operation="trim_whitespace",
                        operation_label=f"Trim extra whitespace in '{col_name}'",
                        column=col_name,
                        params={},
                        reason="Extra spaces split identical categories into separate groups.",
                        expected_impact=f"Cleans whitespace on {ws_cnt:,} cell(s) in '{col_name}'.",
                        priority="medium",
                        rejected=rec_id in rejected,
                    )
                )

            # 3c. Inconsistent capitalization (categorical/boolean)
            stripped = non_null.str.strip()
            valid_non_empty = stripped[stripped != ""]
            if sem_type in ("categorical", "boolean") and len(valid_non_empty) > 0:
                unique_raw = int(valid_non_empty.nunique())
                unique_lower = int(valid_non_empty.str.lower().nunique())
                if unique_raw > unique_lower:
                    case_diff = unique_raw - unique_lower
                    inconsistent_cells += case_diff
                    pct = round((case_diff / max(1, unique_raw)) * 100, 2)
                    issue_id = f"case:{col_name}"
                    issues.append(
                        QualityIssue(
                            id=issue_id,
                            category="inconsistent_capitalization",
                            severity="medium",
                            column=col_name,
                            affected_count=case_diff,
                            affected_percentage=pct,
                            title=f"Inconsistent capitalization in '{col_name}'",
                            description=(
                                f"{unique_raw} raw labels collapse into {unique_lower} categories when case-normalized."
                            ),
                        )
                    )
                    rec_id = f"rec:standardize_case:{col_name}"
                    recommendations.append(
                        CleaningRecommendation(
                            id=rec_id,
                            issue_id=issue_id,
                            issue=f"Column '{col_name}' mixes letter casing across identical categories.",
                            operation="standardize_case",
                            operation_label=f"Standardize '{col_name}' text to Title Case",
                            column=col_name,
                            params={"case_style": "title"},
                            reason="Merges duplicate case variants (e.g., 'sales' and 'Sales') for accurate grouping.",
                            expected_impact=f"Consolidates {unique_raw} variants into {unique_lower} clean categories.",
                            priority="medium",
                            rejected=rec_id in rejected,
                        )
                    )

                # 3d. Punctuation/spacing category variants (e.g. 'U.S.' vs 'US')
                lower_vals = valid_non_empty.str.lower().unique().tolist()
                canonical_map: dict[str, set[str]] = {}
                for val in lower_vals:
                    canon = re.sub(r"[^a-z0-9]", "", val)
                    if canon:
                        canonical_map.setdefault(canon, set()).add(val)
                variant_groups = [v for v in canonical_map.values() if len(v) > 1]
                if variant_groups:
                    issues.append(
                        QualityIssue(
                            id=f"cat_variants:{col_name}",
                            category="inconsistent_categories",
                            severity="low",
                            column=col_name,
                            affected_count=len(variant_groups),
                            affected_percentage=round((len(variant_groups) / max(1, len(lower_vals))) * 100, 2),
                            title=f"Inconsistent category formatting in '{col_name}'",
                            description=f"Detected {len(variant_groups)} category group(s) differing only by punctuation or spacing (e.g., {', '.join(sorted(variant_groups[0])[:2])}).",
                        )
                    )

            # 3e. Mixed data types & numeric-as-text
            if sem_type in ("categorical", "text"):
                clean_nums = pd.to_numeric(valid_non_empty.str.replace(",", "", regex=False), errors="coerce")
                num_ratio = float(clean_nums.notna().mean()) if len(valid_non_empty) > 0 else 0.0
                if 0.15 <= num_ratio < 0.90:
                    non_num_cnt = int((clean_nums.isna()).sum())
                    inconsistent_cells += non_num_cnt
                    pct = round((non_num_cnt / max(1, len(valid_non_empty))) * 100, 2)
                    issues.append(
                        QualityIssue(
                            id=f"mixed_types:{col_name}",
                            category="mixed_types",
                            severity="high",
                            column=col_name,
                            affected_count=non_num_cnt,
                            affected_percentage=pct,
                            title=f"Mixed numeric and text values in '{col_name}'",
                            description=f"{num_ratio * 100:.0f}% of values are numeric while {non_num_cnt:,} value(s) contain non-numeric text.",
                        )
                    )
            elif sem_type == "numerical":
                # Numeric values stored as object/string
                issue_id = f"dtype:numeric_text:{col_name}"
                issues.append(
                    QualityIssue(
                        id=issue_id,
                        category="mixed_types",
                        severity="medium",
                        column=col_name,
                        affected_count=n_non_null,
                        affected_percentage=100.0,
                        title=f"Numeric column '{col_name}' stored as text",
                        description="Values appear numeric (possibly with commas) but are stored as text strings.",
                    )
                )
                rec_id = f"rec:convert_dtype:{col_name}"
                recommendations.append(
                    CleaningRecommendation(
                        id=rec_id,
                        issue_id=issue_id,
                        issue=f"Column '{col_name}' contains numbers stored as text.",
                        operation="convert_dtype",
                        operation_label=f"Convert '{col_name}' to numeric type",
                        column=col_name,
                        params={"target_dtype": "numeric"},
                        reason="Converting to numeric enables aggregations, statistical tests, and ML models.",
                        expected_impact=f"Converts '{col_name}' into clean floating-point numbers.",
                        priority="high",
                        rejected=rec_id in rejected,
                    )
                )

            # 3f. Inconsistent date formats
            if sem_type == "datetime":
                styles = {
                    _detect_date_format_style(v)
                    for v in valid_non_empty.head(200).tolist()
                    if DATE_PATTERN.match(v)
                }
                if len(styles) > 1 or not pd.api.types.is_datetime64_any_dtype(series):
                    issue_id = f"dates:{col_name}"
                    if len(styles) > 1:
                        inconsistent_cells += max(1, int(n_non_null * 0.1))
                    issues.append(
                        QualityIssue(
                            id=issue_id,
                            category="inconsistent_dates",
                            severity="medium" if len(styles) > 1 else "low",
                            column=col_name,
                            affected_count=n_non_null,
                            affected_percentage=100.0,
                            title=f"Unparsed or mixed date formats in '{col_name}'",
                            description=(
                                f"Detected multiple date formats ({', '.join(sorted(styles))}) stored as text."
                                if len(styles) > 1
                                else "Date values are currently stored as text strings rather than parsed timestamps."
                            ),
                        )
                    )
                    rec_id = f"rec:parse_dates:{col_name}"
                    recommendations.append(
                        CleaningRecommendation(
                            id=rec_id,
                            issue_id=issue_id,
                            issue=f"Column '{col_name}' stores dates as unstandardized text.",
                            operation="parse_dates",
                            operation_label=f"Standardize '{col_name}' as parsed datetime",
                            column=col_name,
                            params={},
                            reason="Standardizing date formats prevents sorting errors and enables time-series charts.",
                            expected_impact=f"Parses '{col_name}' into uniform ISO timestamps.",
                            priority="medium",
                            rejected=rec_id in rejected,
                        )
                    )

    # 4. Transparent Quality Score Calculation (0 - 100)
    completeness_score = max(0.0, round(100.0 - missing_pct, 2))
    dup_id_penalty = min(20.0, len(dup_id_columns) * 5.0)
    uniqueness_score = max(0.0, round(100.0 - dup_row_pct - dup_id_penalty, 2))

    inconsistent_pct = round(min(100.0, (inconsistent_cells / total_cells) * 100.0), 2)
    type_consistency = max(0.0, round(100.0 - inconsistent_pct * 1.5, 2))

    avg_outlier_pct = (
        float(np.mean([o.outlier_percentage for o in outliers])) if outliers else 0.0
    )
    sentinel_pct = round((sentinel_cells / total_cells) * 100.0, 2)
    inf_pct = round((inf_cells / total_cells) * 100.0, 2)
    anomaly_rate = round(min(100.0, avg_outlier_pct + sentinel_pct + inf_pct), 2)
    anomaly_score = max(
        0.0,
        round(100.0 - min(100.0, avg_outlier_pct * 1.5 + sentinel_pct * 3.0 + inf_pct * 5.0), 2),
    )

    factors = [
        QualityScoreFactor(
            name="Completeness",
            weight=0.35,
            score=completeness_score,
            weighted_contribution=round(0.35 * completeness_score, 2),
            explanation=f"100% minus {missing_pct}% missing or blank cells.",
        ),
        QualityScoreFactor(
            name="Uniqueness",
            weight=0.25,
            score=uniqueness_score,
            weighted_contribution=round(0.25 * uniqueness_score, 2),
            explanation=f"100% minus {dup_row_pct}% duplicate rows and duplicate-ID checks.",
        ),
        QualityScoreFactor(
            name="Type & Format Consistency",
            weight=0.25,
            score=type_consistency,
            weighted_contribution=round(0.25 * type_consistency, 2),
            explanation=f"Measures whitespace, casing, date format, and mixed-type consistency ({type_consistency}%).",
        ),
        QualityScoreFactor(
            name="Anomaly & Validity",
            weight=0.15,
            score=anomaly_score,
            weighted_contribution=round(0.15 * anomaly_score, 2),
            explanation=f"Accounts for placeholder strings, infinite values, and extreme outlier rates ({anomaly_rate}%).",
        ),
    ]

    overall_score = round(
        min(100.0, max(0.0, sum(f.weighted_contribution for f in factors))),
        1,
    )

    score_breakdown = QualityScoreBreakdown(
        overall_score=overall_score,
        grade=_grade_from_score(overall_score),
        missing_percentage=missing_pct,
        duplicate_percentage=dup_row_pct,
        type_consistency=type_consistency,
        anomaly_rate=anomaly_rate,
        methodology_summary=(
            "Weighted average of Completeness (35%), Uniqueness (25%), "
            "Type & Format Consistency (25%), and Anomaly & Validity (15%)."
        ),
        factors=factors,
    )

    return QualityAnalysisResponse(
        dataset_id=dataset_id,
        dataset_name=dataset_name,
        row_count=int(row_count),
        column_count=int(col_count),
        duplicate_row_count=dup_row_count,
        duplicate_identifier_columns=dup_id_columns,
        score=score_breakdown,
        issues=issues,
        outlier_method=outlier_method,
        z_threshold=z_threshold,
        outliers=outliers,
        outlier_guidance=(
            "Outliers are flagged statistically for your review and are never removed automatically. "
            "Extreme values are often valid business events rather than data errors."
        ),
        recommendations=recommendations,
    )
