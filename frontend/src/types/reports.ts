export type ExportFormat = 'pdf' | 'csv' | 'xlsx';

export interface ReportExportRecord {
  id: number;
  dataset_id: string;
  export_format: ExportFormat;
  filename: string;
  created_at: string;
}

export interface ReportSummaryResponse {
  dataset_id: string;
  dataset_name: string;
  row_count: number;
  column_count: number;
  quality_score: number | null;
  cleaning_steps_count: number;
  has_ml_results: boolean;
  semantic_type_counts: Record<string, number>;
  recent_exports: ReportExportRecord[];
}
