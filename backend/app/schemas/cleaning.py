"""Pydantic schemas for data quality analysis and intelligent data cleaning."""

from typing import Any, Literal
from pydantic import BaseModel, Field


OutlierMethod = Literal["iqr", "zscore"]
CleaningOperationType = Literal[
    "remove_duplicates",
    "fill_missing_mean",
    "fill_missing_median",
    "fill_missing_mode",
    "fill_missing_custom",
    "drop_missing_rows",
    "drop_columns",
    "standardize_case",
    "trim_whitespace",
    "replace_sentinel_nulls",
    "convert_dtype",
    "parse_dates",
    "remove_unwanted_chars",
    "handle_outliers",
]


class QualityScoreFactor(BaseModel):
    """Individual transparent factor contributing to the overall data quality score."""

    name: str
    weight: float
    score: float
    weighted_contribution: float
    explanation: str


class QualityScoreBreakdown(BaseModel):
    """Transparent, deterministic data quality score and formula breakdown."""

    overall_score: float
    grade: str
    missing_percentage: float
    duplicate_percentage: float
    type_consistency: float
    anomaly_rate: float
    methodology_summary: str
    factors: list[QualityScoreFactor]


class QualityIssue(BaseModel):
    """Detected data quality problem with clear human-readable explanation."""

    id: str
    category: Literal[
        "missing_values",
        "duplicates",
        "whitespace",
        "inconsistent_capitalization",
        "inconsistent_categories",
        "inconsistent_dates",
        "mixed_types",
        "unexpected_values",
        "outliers",
    ]
    severity: Literal["low", "medium", "high"]
    column: str | None = None
    affected_count: int
    affected_percentage: float
    title: str
    description: str


class ColumnOutlierSummary(BaseModel):
    """Outlier detection summary for a numerical column."""

    column: str
    method: OutlierMethod
    outlier_count: int
    outlier_percentage: float
    lower_bound: float | None = None
    upper_bound: float | None = None
    threshold_description: str
    sample_outliers: list[float] = Field(default_factory=list)
    note: str


class CleaningRecommendation(BaseModel):
    """Actionable cleaning recommendation with rationale and expected impact."""

    id: str
    issue_id: str
    issue: str
    operation: CleaningOperationType
    operation_label: str
    column: str | None = None
    params: dict[str, Any] = Field(default_factory=dict)
    reason: str
    expected_impact: str
    priority: Literal["high", "medium", "low"]
    rejected: bool = False


class QualityAnalysisResponse(BaseModel):
    """Complete data quality report for a dataset."""

    dataset_id: str
    dataset_name: str
    row_count: int
    column_count: int
    duplicate_row_count: int
    duplicate_identifier_columns: list[str] = Field(default_factory=list)
    score: QualityScoreBreakdown
    issues: list[QualityIssue]
    outlier_method: OutlierMethod
    z_threshold: float
    outliers: list[ColumnOutlierSummary]
    outlier_guidance: str
    recommendations: list[CleaningRecommendation]


class CleaningRequest(BaseModel):
    """Request payload for previewing or applying a cleaning operation."""

    operation: CleaningOperationType
    column: str | None = None
    columns: list[str] = Field(default_factory=list)
    params: dict[str, Any] = Field(default_factory=dict)
    recommendation_id: str | None = None


class SampleCellChange(BaseModel):
    """Concrete before-and-after example of a cell or row change."""

    row_index: int
    column: str
    before: str | None = None
    after: str | None = None


class CleaningPreviewResponse(BaseModel):
    """Dry-run impact preview before mutating the working dataset."""

    operation: CleaningOperationType
    operation_label: str
    summary: str
    rows_before: int
    rows_after: int
    columns_before: int
    columns_after: int
    cells_modified: int
    quality_score_before: float
    quality_score_after: float
    sample_changes: list[SampleCellChange] = Field(default_factory=list)


class CleaningHistoryEntry(BaseModel):
    """Recorded cleaning step in the dataset's undo/redo history."""

    id: int
    step_index: int
    operation: str
    operation_label: str
    column: str | None = None
    summary: str
    rows_before: int
    rows_after: int
    columns_before: int
    columns_after: int
    quality_before: float
    quality_after: float
    is_active: bool
    created_at: str


class BeforeAfterComparison(BaseModel):
    """Comparison between original uploaded dataset and current working dataset."""

    original_rows: int
    working_rows: int
    original_columns: int
    working_columns: int
    original_quality_score: float
    working_quality_score: float
    original_missing_percentage: float
    working_missing_percentage: float
    original_duplicate_percentage: float
    working_duplicate_percentage: float


class CleaningHistoryResponse(BaseModel):
    """Full cleaning history, undo/redo availability, and before-vs-after metrics."""

    dataset_id: str
    current_step_index: int
    can_undo: bool
    can_redo: bool
    can_reset: bool
    comparison: BeforeAfterComparison
    operations: list[CleaningHistoryEntry]


class CleaningApplyResponse(BaseModel):
    """Response returned after applying, undoing, redoing, or resetting cleaning."""

    message: str
    quality: QualityAnalysisResponse
    history: CleaningHistoryResponse
