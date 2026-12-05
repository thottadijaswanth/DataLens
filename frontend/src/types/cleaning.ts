export type OutlierMethod = 'iqr' | 'zscore';

export type CleaningOperationType =
  | 'remove_duplicates'
  | 'fill_missing_mean'
  | 'fill_missing_median'
  | 'fill_missing_mode'
  | 'fill_missing_custom'
  | 'drop_missing_rows'
  | 'drop_columns'
  | 'standardize_case'
  | 'trim_whitespace'
  | 'replace_sentinel_nulls'
  | 'convert_dtype'
  | 'parse_dates'
  | 'remove_unwanted_chars'
  | 'handle_outliers';

export interface QualityScoreFactor {
  name: string;
  weight: number;
  score: number;
  weighted_contribution: number;
  explanation: string;
}

export interface QualityScoreBreakdown {
  overall_score: number;
  grade: string;
  missing_percentage: number;
  duplicate_percentage: number;
  type_consistency: number;
  anomaly_rate: number;
  methodology_summary: string;
  factors: QualityScoreFactor[];
}

export interface QualityIssue {
  id: string;
  category: string;
  severity: 'low' | 'medium' | 'high';
  column: string | null;
  affected_count: number;
  affected_percentage: number;
  title: string;
  description: string;
}

export interface ColumnOutlierSummary {
  column: string;
  method: OutlierMethod;
  outlier_count: number;
  outlier_percentage: number;
  lower_bound: number | null;
  upper_bound: number | null;
  threshold_description: string;
  sample_outliers: number[];
  note: string;
}

export interface CleaningRecommendation {
  id: string;
  issue_id: string;
  issue: string;
  operation: CleaningOperationType;
  operation_label: string;
  column: string | null;
  params: Record<string, unknown>;
  reason: string;
  expected_impact: string;
  priority: 'high' | 'medium' | 'low';
  rejected: boolean;
}

export interface QualityAnalysisResponse {
  dataset_id: string;
  dataset_name: string;
  row_count: number;
  column_count: number;
  duplicate_row_count: number;
  duplicate_identifier_columns: string[];
  score: QualityScoreBreakdown;
  issues: QualityIssue[];
  outlier_method: OutlierMethod;
  z_threshold: number;
  outliers: ColumnOutlierSummary[];
  outlier_guidance: string;
  recommendations: CleaningRecommendation[];
}

export interface CleaningRequest {
  operation: CleaningOperationType;
  column?: string | null;
  columns?: string[];
  params?: Record<string, unknown>;
  recommendation_id?: string | null;
}

export interface SampleCellChange {
  row_index: number;
  column: string;
  before: string | null;
  after: string | null;
}

export interface CleaningPreviewResponse {
  operation: CleaningOperationType;
  operation_label: string;
  summary: string;
  rows_before: number;
  rows_after: number;
  columns_before: number;
  columns_after: number;
  cells_modified: number;
  quality_score_before: number;
  quality_score_after: number;
  sample_changes: SampleCellChange[];
}

export interface CleaningHistoryEntry {
  id: number;
  step_index: number;
  operation: string;
  operation_label: string;
  column: string | null;
  summary: string;
  rows_before: number;
  rows_after: number;
  columns_before: number;
  columns_after: number;
  quality_before: number;
  quality_after: number;
  is_active: boolean;
  created_at: string;
}

export interface BeforeAfterComparison {
  original_rows: number;
  working_rows: number;
  original_columns: number;
  working_columns: number;
  original_quality_score: number;
  working_quality_score: number;
  original_missing_percentage: number;
  working_missing_percentage: number;
  original_duplicate_percentage: number;
  working_duplicate_percentage: number;
}

export interface CleaningHistoryResponse {
  dataset_id: string;
  current_step_index: number;
  can_undo: boolean;
  can_redo: boolean;
  can_reset: boolean;
  comparison: BeforeAfterComparison;
  operations: CleaningHistoryEntry[];
}

export interface CleaningApplyResponse {
  message: string;
  quality: QualityAnalysisResponse;
  history: CleaningHistoryResponse;
}
