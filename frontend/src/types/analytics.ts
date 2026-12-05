export type ChartType =
  | 'bar'
  | 'horizontal_bar'
  | 'line'
  | 'area'
  | 'pie'
  | 'donut'
  | 'histogram'
  | 'box'
  | 'scatter'
  | 'heatmap'
  | 'violin';

export type AggregationType = 'mean' | 'median' | 'sum' | 'count';

export interface ChartRequest {
  chart_type: ChartType;
  x_column?: string | null;
  y_column?: string | null;
  columns?: string[];
  aggregation?: AggregationType;
  bins?: number;
}

export interface BoxGroupStat {
  group: string;
  count: number;
  min: number;
  whisker_low: number;
  q1: number;
  median: number;
  q3: number;
  whisker_high: number;
  max: number;
  mean: number;
  outliers: number[];
  density?: Array<{ y: number; density: number }>;
}

export interface HeatmapMatrix {
  columns: string[];
  matrix: Array<Array<number | null>>;
}

export interface ChartConfigSpec {
  id: string;
  chart_type: ChartType;
  title: string;
  subtitle: string;
  x_label: string;
  y_label: string;
  x_column: string | null;
  y_column: string | null;
  series_name: string;
  reason: string;
  data: Array<Record<string, unknown>>;
  box_stats: BoxGroupStat[];
  heatmap_matrix: HeatmapMatrix | null;
}

export interface VisualizationResponse {
  dataset_id: string;
  dataset_name: string;
  mode: 'automatic' | 'custom';
  charts: ChartConfigSpec[];
}

export interface InsightItem {
  id: string;
  category:
    | 'missingness'
    | 'dominance'
    | 'distribution'
    | 'variation'
    | 'outliers'
    | 'correlation'
    | 'trend'
    | 'group_difference';
  severity: 'info' | 'notable' | 'attention';
  title: string;
  finding: string;
  evidence: string;
  observation: string;
  interpretation: string;
  significance: string;
  related_chart_id: string | null;
  columns: string[];
}

export interface InsightsResponse {
  dataset_id: string;
  dataset_name: string;
  insight_count: number;
  methodology_note: string;
  insights: InsightItem[];
}
