"""Pydantic schemas for advanced statistical analysis and optional machine learning."""

from typing import Any, Literal
from pydantic import BaseModel, Field


StatTestType = Literal[
    "independent_ttest",
    "paired_ttest",
    "chi_square",
    "one_way_anova",
]

MLTaskType = Literal["classification", "regression"]

MLModelId = Literal[
    "logistic_regression",
    "decision_tree_classifier",
    "random_forest_classifier",
    "knn_classifier",
    "linear_regression",
    "decision_tree_regressor",
    "random_forest_regressor",
]


class DescriptiveStatsSummary(BaseModel):
    """Comprehensive descriptive statistics for a numerical column."""

    column: str
    count: int
    mean: float
    median: float
    mode: float | None = None
    variance: float
    std: float
    min: float
    max: float
    q1: float
    q3: float
    iqr: float
    p5: float
    p10: float
    p90: float
    p95: float


class CorrelationPair(BaseModel):
    """Pairwise Pearson and Spearman correlation summary."""

    column_a: str
    column_b: str
    pearson_r: float | None = None
    pearson_p: float | None = None
    spearman_r: float | None = None
    spearman_p: float | None = None
    n_obs: int


class CorrelationMatrixData(BaseModel):
    """Matrix payload for correlation tables."""

    columns: list[str]
    matrix: list[list[float | None]]


class RecommendedTestSpec(BaseModel):
    """Context-appropriate statistical test suggestion."""

    test_type: StatTestType
    title: str
    column_a: str
    column_b: str
    reason: str


class StatisticalTestResult(BaseModel):
    """Full hypothesis test result with assumptions, p-value, and interpretation."""

    test_type: StatTestType
    test_name: str
    columns_tested: list[str]
    what_it_does: str
    when_to_use: str
    assumptions: list[str]
    assumption_warnings: list[str] = Field(default_factory=list)
    statistic_name: str
    statistic_value: float
    p_value: float
    alpha: float
    significant: bool
    sample_summary: str
    interpretation: str


class StatisticsRequest(BaseModel):
    """Request to compute descriptive statistics, correlations, and optional hypothesis test."""

    test_type: StatTestType | None = None
    column_a: str | None = None
    column_b: str | None = None
    group_a: str | None = None
    group_b: str | None = None
    alpha: float = Field(default=0.05, ge=0.001, le=0.25)


class StatisticsResponse(BaseModel):
    """Complete response for the Advanced Statistics workspace."""

    dataset_id: str
    dataset_name: str
    descriptive_stats: list[DescriptiveStatsSummary]
    pearson_matrix: CorrelationMatrixData | None = None
    spearman_matrix: CorrelationMatrixData | None = None
    top_correlations: list[CorrelationPair] = Field(default_factory=list)
    recommended_tests: list[RecommendedTestSpec] = Field(default_factory=list)
    test_result: StatisticalTestResult | None = None


class MLTrainRequest(BaseModel):
    """Configuration for training and comparing Scikit-learn models."""

    target_column: str
    task_type: MLTaskType | None = None
    feature_columns: list[str] = Field(default_factory=list)
    models: list[MLModelId] = Field(default_factory=list)
    test_size: float = Field(default=0.2, ge=0.1, le=0.4)
    cv_folds: int = Field(default=5, ge=2, le=10)
    n_estimators: int = Field(default=100, ge=10, le=300)
    max_depth: int | None = Field(default=10, ge=1, le=30)
    n_neighbors: int = Field(default=5, ge=1, le=25)


class FeatureImportanceItem(BaseModel):
    """Feature importance score aggregated back to source feature or encoded term."""

    feature: str
    importance: float


class ConfusionMatrixData(BaseModel):
    """Labeled confusion matrix for classification models."""

    labels: list[str]
    matrix: list[list[int]]


class MLModelResult(BaseModel):
    """Evaluation summary for a single trained model."""

    model_id: MLModelId
    model_name: str
    task_type: MLTaskType
    train_score: float
    test_score: float
    cv_mean: float | None = None
    cv_std: float | None = None
    metrics: dict[str, float | None]
    confusion_matrix: ConfusionMatrixData | None = None
    feature_importances: list[FeatureImportanceItem] = Field(default_factory=list)
    overfitting_warning: str | None = None


class MLTrainResponse(BaseModel):
    """Full ML training, evaluation, and safeguards report."""

    dataset_id: str
    dataset_name: str
    target_column: str
    task_type: MLTaskType
    detected_task_type: MLTaskType
    features_used: list[str]
    excluded_features: dict[str, str] = Field(default_factory=dict)
    train_rows: int
    test_rows: int
    cv_folds_used: int | None = None
    warnings: list[str] = Field(default_factory=list)
    limitations_note: str
    best_model_id: str | None = None
    results: list[MLModelResult]
