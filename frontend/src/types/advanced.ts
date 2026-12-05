export type StatTestType =
  | 'independent_ttest'
  | 'paired_ttest'
  | 'chi_square'
  | 'one_way_anova';

export interface DescriptiveStatsSummary {
  column: string;
  count: number;
  mean: number;
  median: number;
  mode: number | null;
  variance: number;
  std: number;
  min: number;
  max: number;
  q1: number;
  q3: number;
  iqr: number;
  p5: number;
  p10: number;
  p90: number;
  p95: number;
}

export interface CorrelationPair {
  column_a: string;
  column_b: string;
  pearson_r: number | null;
  pearson_p: number | null;
  spearman_r: number | null;
  spearman_p: number | null;
  n_obs: number;
}

export interface CorrelationMatrixData {
  columns: string[];
  matrix: Array<Array<number | null>>;
}

export interface RecommendedTestSpec {
  test_type: StatTestType;
  title: string;
  column_a: string;
  column_b: string;
  reason: string;
}

export interface StatisticalTestResult {
  test_type: StatTestType;
  test_name: string;
  columns_tested: string[];
  what_it_does: string;
  when_to_use: string;
  assumptions: string[];
  assumption_warnings: string[];
  statistic_name: string;
  statistic_value: number;
  p_value: number;
  alpha: number;
  significant: boolean;
  sample_summary: string;
  interpretation: string;
}

export interface StatisticsRequest {
  test_type?: StatTestType;
  column_a?: string;
  column_b?: string;
  alpha?: number;
}

export interface StatisticsResponse {
  dataset_id: string;
  dataset_name: string;
  descriptive_stats: DescriptiveStatsSummary[];
  pearson_matrix: CorrelationMatrixData | null;
  spearman_matrix: CorrelationMatrixData | null;
  top_correlations: CorrelationPair[];
  recommended_tests: RecommendedTestSpec[];
  test_result: StatisticalTestResult | null;
}

export type MLTaskType = 'classification' | 'regression';

export type MLModelId =
  | 'logistic_regression'
  | 'decision_tree_classifier'
  | 'random_forest_classifier'
  | 'knn_classifier'
  | 'linear_regression'
  | 'decision_tree_regressor'
  | 'random_forest_regressor';

export interface MLTrainRequest {
  target_column: string;
  task_type?: MLTaskType | null;
  feature_columns?: string[];
  models?: MLModelId[];
  test_size?: number;
  cv_folds?: number;
  n_estimators?: number;
  max_depth?: number | null;
  n_neighbors?: number;
}

export interface FeatureImportanceItem {
  feature: string;
  importance: number;
}

export interface ConfusionMatrixData {
  labels: string[];
  matrix: number[][];
}

export interface MLModelResult {
  model_id: MLModelId;
  model_name: string;
  task_type: MLTaskType;
  train_score: number;
  test_score: number;
  cv_mean: number | null;
  cv_std: number | null;
  metrics: Record<string, number | null>;
  confusion_matrix: ConfusionMatrixData | null;
  feature_importances: FeatureImportanceItem[];
  overfitting_warning: string | null;
}

export interface MLTrainResponse {
  dataset_id: string;
  dataset_name: string;
  target_column: string;
  task_type: MLTaskType;
  detected_task_type: MLTaskType;
  features_used: string[];
  excluded_features: Record<string, string>;
  train_rows: number;
  test_rows: number;
  cv_folds_used: number | null;
  warnings: string[];
  limitations_note: string;
  best_model_id: string | null;
  results: MLModelResult[];
}
