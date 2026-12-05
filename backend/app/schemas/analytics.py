"""Pydantic schemas for automated visualizations and rule-based insights."""

from typing import Any, Literal
from pydantic import BaseModel, Field


ChartType = Literal[
    "bar",
    "horizontal_bar",
    "line",
    "area",
    "pie",
    "donut",
    "histogram",
    "box",
    "scatter",
    "heatmap",
    "violin",
]

AggregationType = Literal["mean", "median", "sum", "count"]


class ChartRequest(BaseModel):
    """Expert Mode request to generate a customized visualization."""

    chart_type: ChartType
    x_column: str | None = None
    y_column: str | None = None
    columns: list[str] = Field(default_factory=list)
    aggregation: AggregationType = "mean"
    bins: int = Field(default=10, ge=4, le=30)


class ChartConfigSpec(BaseModel):
    """Structured chart specification and payload ready for interactive rendering."""

    id: str
    chart_type: ChartType
    title: str
    subtitle: str
    x_label: str
    y_label: str
    x_column: str | None = None
    y_column: str | None = None
    series_name: str = "Value"
    reason: str
    data: list[dict[str, Any]] = Field(default_factory=list)
    # Optional metadata for specialized statistical charts (box, violin, heatmap)
    box_stats: list[dict[str, Any]] = Field(default_factory=list)
    heatmap_matrix: dict[str, Any] | None = None


class VisualizationResponse(BaseModel):
    """Response returned for automatic or custom chart generation."""

    dataset_id: str
    dataset_name: str
    mode: Literal["automatic", "custom"]
    charts: list[ChartConfigSpec]


class InsightItem(BaseModel):
    """Deterministic, evidence-backed analytical insight."""

    id: str
    category: Literal[
        "missingness",
        "dominance",
        "distribution",
        "variation",
        "outliers",
        "correlation",
        "trend",
        "group_difference",
    ]
    severity: Literal["info", "notable", "attention"]
    title: str
    finding: str
    evidence: str
    observation: str
    interpretation: str
    significance: str
    related_chart_id: str | None = None
    columns: list[str] = Field(default_factory=list)


class InsightsResponse(BaseModel):
    """Response containing deterministic automated insights for a dataset."""

    dataset_id: str
    dataset_name: str
    insight_count: int
    methodology_note: str
    insights: list[InsightItem]
