"""Pydantic schemas for dataset upload, preview, and automated profiling."""

from typing import Any, Literal
from pydantic import BaseModel, Field

SemanticType = Literal[
    "numerical",
    "categorical",
    "boolean",
    "datetime",
    "text",
    "identifier",
]


class CategoryCount(BaseModel):
    """Frequency entry for categorical or discrete value distributions."""

    value: str
    count: int
    percentage: float


class NumericStats(BaseModel):
    """Descriptive statistics for numerical columns."""

    min: float | None = None
    max: float | None = None
    mean: float | None = None
    median: float | None = None
    std: float | None = None
    q1: float | None = None
    q3: float | None = None
    iqr: float | None = None


class DatetimeStats(BaseModel):
    """Range summary for datetime columns."""

    min: str | None = None
    max: str | None = None


class ColumnProfile(BaseModel):
    """Comprehensive column-level analytical profile."""

    name: str
    semantic_type: SemanticType
    classification_reason: str
    raw_dtype: str
    non_null_count: int
    missing_count: int
    missing_percentage: float
    unique_count: int
    duplicate_value_count: int
    duplicate_value_frequency: float
    sample_values: list[str] = Field(default_factory=list)
    numeric_stats: NumericStats | None = None
    datetime_stats: DatetimeStats | None = None
    most_frequent: CategoryCount | None = None
    least_frequent: list[CategoryCount] = Field(default_factory=list)
    category_distribution: list[CategoryCount] = Field(default_factory=list)


class DatasetOverview(BaseModel):
    """High-level dataset dimensions and file metadata."""

    dataset_name: str
    file_format: str
    file_size_bytes: int
    row_count: int
    column_count: int
    total_cells: int
    memory_bytes: int
    memory_formatted: str
    column_names: list[str]
    detected_dtypes: dict[str, str]
    encoding: str | None = None
    delimiter: str | None = None
    has_header: bool = True
    selected_sheet: str | None = None
    available_sheets: list[str] = Field(default_factory=list)


class DatasetProfile(BaseModel):
    """Full automated dataset profile."""

    overview: DatasetOverview
    type_counts: dict[str, int]
    columns: list[ColumnProfile]
    warnings: list[str] = Field(default_factory=list)


class DatasetPreview(BaseModel):
    """Paginated dataset row preview."""

    page: int
    page_size: int
    total_rows: int
    total_pages: int
    columns: list[str]
    rows: list[dict[str, Any]]


class DatasetSummary(BaseModel):
    """Dataset metadata summary returned in lists and headers."""

    id: str
    name: str
    file_format: str
    file_size_bytes: int
    encoding: str | None = None
    delimiter: str | None = None
    has_header: bool = True
    selected_sheet: str | None = None
    available_sheets: list[str] = Field(default_factory=list)
    row_count: int
    column_count: int
    total_cells: int
    memory_bytes: int
    quality_score: float | None = None
    created_at: str
    updated_at: str


class ActivityLogEntry(BaseModel):
    """Metadata-only analytical activity entry."""

    id: int
    dataset_id: str | None = None
    action: str
    details: str
    created_at: str


class DatasetDetailResponse(BaseModel):
    """Full response returned after upload or when opening a dataset."""

    dataset: DatasetSummary
    profile: DatasetProfile
    preview: DatasetPreview


class DatasetListResponse(BaseModel):
    """Workspace dataset list and aggregate totals."""

    total_datasets: int
    total_rows_processed: int
    total_reports_exported: int = 0
    datasets: list[DatasetSummary]
    recent_activities: list[ActivityLogEntry]


class SelectSheetRequest(BaseModel):
    """Payload to switch the active Excel sheet for an uploaded workbook."""

    sheet_name: str
    has_header: bool = True
