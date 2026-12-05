export type SemanticType =
  | 'numerical'
  | 'categorical'
  | 'boolean'
  | 'datetime'
  | 'text'
  | 'identifier';

export interface CategoryCount {
  value: string;
  count: number;
  percentage: number;
}

export interface NumericStats {
  min: number | null;
  max: number | null;
  mean: number | null;
  median: number | null;
  std: number | null;
  q1: number | null;
  q3: number | null;
  iqr: number | null;
}

export interface DatetimeStats {
  min: string | null;
  max: string | null;
}

export interface ColumnProfile {
  name: string;
  semantic_type: SemanticType;
  classification_reason: string;
  raw_dtype: string;
  non_null_count: number;
  missing_count: number;
  missing_percentage: number;
  unique_count: number;
  duplicate_value_count: number;
  duplicate_value_frequency: number;
  sample_values: string[];
  numeric_stats: NumericStats | null;
  datetime_stats: DatetimeStats | null;
  most_frequent: CategoryCount | null;
  least_frequent: CategoryCount[];
  category_distribution: CategoryCount[];
}

export interface DatasetOverview {
  dataset_name: string;
  file_format: string;
  file_size_bytes: number;
  row_count: number;
  column_count: number;
  total_cells: number;
  memory_bytes: number;
  memory_formatted: string;
  column_names: string[];
  detected_dtypes: Record<string, string>;
  encoding: string | null;
  delimiter: string | null;
  has_header: boolean;
  selected_sheet: string | null;
  available_sheets: string[];
}

export interface DatasetProfile {
  overview: DatasetOverview;
  type_counts: Record<string, number>;
  columns: ColumnProfile[];
  warnings: string[];
}

export interface DatasetPreview {
  page: number;
  page_size: number;
  total_rows: number;
  total_pages: number;
  columns: string[];
  rows: Array<Record<string, unknown>>;
}

export interface DatasetSummary {
  id: string;
  name: string;
  file_format: string;
  file_size_bytes: number;
  encoding: string | null;
  delimiter: string | null;
  has_header: boolean;
  selected_sheet: string | null;
  available_sheets: string[];
  row_count: number;
  column_count: number;
  total_cells: number;
  memory_bytes: number;
  quality_score: number | null;
  created_at: string;
  updated_at: string;
}

export interface ActivityLogEntry {
  id: number;
  dataset_id: string | null;
  action: string;
  details: string;
  created_at: string;
}

export interface DatasetDetailResponse {
  dataset: DatasetSummary;
  profile: DatasetProfile;
  preview: DatasetPreview;
}

export interface DatasetListResponse {
  total_datasets: number;
  total_rows_processed: number;
  total_reports_exported?: number;
  datasets: DatasetSummary[];
  recent_activities: ActivityLogEntry[];
}
