import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { DatasetProfileView } from './components/DatasetProfileView';
import { StatisticsWorkspace } from './components/StatisticsWorkspace';
import { DataCleaningPage } from './pages/DataCleaningPage';
import { MachineLearningPage } from './pages/MachineLearningPage';
import { ReportsPage } from './pages/ReportsPage';
import { VisualizationsPage } from './pages/VisualizationsPage';
import {
  FILE_INPUT_ACCEPT,
  resolveUploadFilename,
  validateDatasetFile,
} from './utils/fileValidation';
import type { MLTrainResponse, StatisticsResponse } from './types/advanced';
import type { InsightsResponse, VisualizationResponse } from './types/analytics';
import type { CleaningHistoryResponse, QualityAnalysisResponse } from './types/cleaning';
import type { DatasetDetailResponse, DatasetProfile } from './types/dataset';
import type { ReportSummaryResponse } from './types/reports';

const mockHealthPayload = {
  status: 'healthy',
  service: 'DataLens',
  version: '0.1.0',
  environment: 'development',
  phase: 'Phase 1 - Foundation',
  timestamp: '2026-12-06T00:00:00Z',
  database: {
    connected: true,
    engine: 'SQLite 3.45.3',
  },
  storage: {
    writable: true,
    max_upload_size_mb: 50,
  },
};

const mockEmptyDatasetsPayload = {
  total_datasets: 0,
  total_rows_processed: 0,
  datasets: [],
  recent_activities: [],
};

const mockProfile: DatasetProfile = {
  overview: {
    dataset_name: 'sales.csv',
    file_format: 'csv',
    file_size_bytes: 2048,
    row_count: 10,
    column_count: 2,
    total_cells: 20,
    memory_bytes: 1200,
    memory_formatted: '1.2 KB',
    column_names: ['order_id', 'revenue'],
    detected_dtypes: { order_id: 'int64', revenue: 'float64' },
    encoding: 'utf-8',
    delimiter: 'Comma (,)',
    has_header: true,
    selected_sheet: null,
    available_sheets: [],
  },
  type_counts: {
    numerical: 1,
    categorical: 0,
    boolean: 0,
    datetime: 0,
    text: 0,
    identifier: 1,
  },
  columns: [
    {
      name: 'order_id',
      semantic_type: 'identifier',
      classification_reason: '100% unique sequential integer values',
      raw_dtype: 'int64',
      non_null_count: 10,
      missing_count: 0,
      missing_percentage: 0,
      unique_count: 10,
      duplicate_value_count: 0,
      duplicate_value_frequency: 0,
      sample_values: ['1', '2', '3'],
      numeric_stats: null,
      datetime_stats: null,
      most_frequent: null,
      least_frequent: [],
      category_distribution: [],
    },
    {
      name: 'revenue',
      semantic_type: 'numerical',
      classification_reason: 'Detected numeric measurements/quantities',
      raw_dtype: 'float64',
      non_null_count: 9,
      missing_count: 1,
      missing_percentage: 10,
      unique_count: 9,
      duplicate_value_count: 0,
      duplicate_value_frequency: 0,
      sample_values: ['100', '200'],
      numeric_stats: {
        min: 100,
        max: 900,
        mean: 500,
        median: 500,
        std: 273.861,
        q1: 300,
        q3: 700,
        iqr: 400,
      },
      datetime_stats: null,
      most_frequent: null,
      least_frequent: [],
      category_distribution: [],
    },
  ],
  warnings: [],
};

const mockDetail: DatasetDetailResponse = {
  dataset: {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'sales.csv',
    file_format: 'csv',
    file_size_bytes: 2048,
    encoding: 'utf-8',
    delimiter: 'Comma (,)',
    has_header: true,
    selected_sheet: null,
    available_sheets: [],
    row_count: 10,
    column_count: 2,
    total_cells: 20,
    memory_bytes: 1200,
    quality_score: 88.5,
    created_at: '2026-12-06T00:00:00Z',
    updated_at: '2026-12-06T00:00:00Z',
  },
  profile: mockProfile,
  preview: {
    page: 1,
    page_size: 25,
    total_rows: 10,
    total_pages: 1,
    columns: ['order_id', 'revenue'],
    rows: [{ __row_index: 1, order_id: 1, revenue: 100 }],
  },
};

const mockQualityResponse: QualityAnalysisResponse = {
  dataset_id: mockDetail.dataset.id,
  dataset_name: 'sales.csv',
  row_count: 10,
  column_count: 2,
  duplicate_row_count: 0,
  duplicate_identifier_columns: [],
  score: {
    overall_score: 88.5,
    grade: 'Good',
    missing_percentage: 5.0,
    duplicate_percentage: 0.0,
    type_consistency: 100.0,
    anomaly_rate: 0.0,
    methodology_summary: 'Weighted average of Completeness (35%), Uniqueness (25%), Type & Format Consistency (25%), and Anomaly & Validity (15%).',
    factors: [
      {
        name: 'Completeness',
        weight: 0.35,
        score: 95,
        weighted_contribution: 33.25,
        explanation: '100% minus 5.0% missing or blank cells.',
      },
    ],
  },
  issues: [
    {
      id: 'missing:revenue',
      category: 'missing_values',
      severity: 'medium',
      column: 'revenue',
      affected_count: 1,
      affected_percentage: 10,
      title: "Missing values in 'revenue'",
      description: '1 of 10 records (10%) are null or blank.',
    },
  ],
  outlier_method: 'iqr',
  z_threshold: 3.0,
  outliers: [
    {
      column: 'revenue',
      method: 'iqr',
      outlier_count: 0,
      outlier_percentage: 0,
      lower_bound: -300,
      upper_bound: 1300,
      threshold_description: 'IQR rule: outside [-300.00, 1300.00]',
      sample_outliers: [],
      note: 'Outliers are informational only.',
    },
  ],
  outlier_guidance:
    'Outliers are flagged statistically for your review and are never removed automatically.',
  recommendations: [
    {
      id: 'rec:fill_missing_mean:revenue',
      issue_id: 'missing:revenue',
      issue: "Column 'revenue' has 1 missing value(s) (10%).",
      operation: 'fill_missing_mean',
      operation_label: "Fill missing 'revenue' with mean (500.00)",
      column: 'revenue',
      params: {},
      reason: 'Matches symmetric center.',
      expected_impact: "Fills 1 missing cell(s) in 'revenue'.",
      priority: 'high',
      rejected: false,
    },
  ],
};

const mockHistoryResponse: CleaningHistoryResponse = {
  dataset_id: mockDetail.dataset.id,
  current_step_index: 0,
  can_undo: false,
  can_redo: false,
  can_reset: false,
  comparison: {
    original_rows: 10,
    working_rows: 10,
    original_columns: 2,
    working_columns: 2,
    original_quality_score: 88.5,
    working_quality_score: 88.5,
    original_missing_percentage: 5.0,
    working_missing_percentage: 5.0,
    original_duplicate_percentage: 0.0,
    working_duplicate_percentage: 0.0,
  },
  operations: [],
};

const mockVizResponse: VisualizationResponse = {
  dataset_id: mockDetail.dataset.id,
  dataset_name: 'sales.csv',
  mode: 'automatic',
  charts: [
    {
      id: 'hist:revenue',
      chart_type: 'histogram',
      title: 'Distribution of revenue',
      subtitle: 'Frequency histogram across 4 bins (n = 9)',
      x_label: 'revenue',
      y_label: 'Count',
      x_column: 'revenue',
      y_column: null,
      series_name: 'Count',
      reason: 'Inspects numerical spread.',
      data: [
        { name: '100–300', value: 3 },
        { name: '300–500', value: 3 },
      ],
      box_stats: [],
      heatmap_matrix: null,
    },
    {
      id: 'heatmap:correlation',
      chart_type: 'heatmap',
      title: 'Numerical Correlation Matrix (Pearson r)',
      subtitle: 'Pairwise linear correlation',
      x_label: 'Variable',
      y_label: 'Variable',
      x_column: null,
      y_column: null,
      series_name: 'Pearson r',
      reason: 'Summarizes pairwise correlation.',
      data: [],
      box_stats: [],
      heatmap_matrix: {
        columns: ['revenue', 'cost'],
        matrix: [
          [1.0, 0.85],
          [0.85, 1.0],
        ],
      },
    },
  ],
};

const mockInsightsResponse: InsightsResponse = {
  dataset_id: mockDetail.dataset.id,
  dataset_name: 'sales.csv',
  insight_count: 1,
  methodology_note: 'Generated deterministically without generative AI APIs.',
  insights: [
    {
      id: 'insight:corr:revenue:cost',
      category: 'correlation',
      severity: 'notable',
      title: "Strong positive correlation: 'revenue' & 'cost'",
      finding: "Variables 'revenue' and 'cost' have a strong positive correlation (r = 0.850).",
      evidence: 'Pearson r = 0.850, p-value = 0.002.',
      observation: 'Revenue and cost move together linearly.',
      interpretation: 'Correlation does not prove causation.',
      significance: 'Useful for regression modeling.',
      related_chart_id: 'heatmap:correlation',
      columns: ['revenue', 'cost'],
    },
  ],
};

const mockStatisticsResponse: StatisticsResponse = {
  dataset_id: mockDetail.dataset.id,
  dataset_name: 'sales.csv',
  descriptive_stats: [
    {
      column: 'revenue',
      count: 9,
      mean: 500,
      median: 500,
      mode: 100,
      variance: 75000,
      std: 273.861,
      min: 100,
      max: 900,
      q1: 300,
      q3: 700,
      iqr: 400,
      p5: 140,
      p10: 180,
      p90: 820,
      p95: 860,
    },
  ],
  pearson_matrix: null,
  spearman_matrix: null,
  top_correlations: [],
  recommended_tests: [],
  test_result: null,
};

const mockMLResponse: MLTrainResponse = {
  dataset_id: mockDetail.dataset.id,
  dataset_name: 'sales.csv',
  target_column: 'revenue',
  task_type: 'regression',
  detected_task_type: 'regression',
  features_used: ['tenure'],
  excluded_features: { order_id: 'Excluded identifier column' },
  train_rows: 48,
  test_rows: 12,
  cv_folds_used: 5,
  warnings: [],
  limitations_note: 'Evaluation reflects a random holdout split only.',
  best_model_id: 'random_forest_regressor',
  results: [
    {
      model_id: 'random_forest_regressor',
      model_name: 'Random Forest Regressor',
      task_type: 'regression',
      train_score: 0.96,
      test_score: 0.91,
      cv_mean: 0.89,
      cv_std: 0.04,
      metrics: { r2: 0.91, mae: 12.5, rmse: 15.2, mse: 231.04 },
      confusion_matrix: null,
      feature_importances: [{ feature: 'tenure', importance: 1.0 }],
      overfitting_warning: null,
    },
  ],
};

const mockReportSummary: ReportSummaryResponse = {
  dataset_id: mockDetail.dataset.id,
  dataset_name: 'sales.csv',
  row_count: 10,
  column_count: 2,
  quality_score: 88.5,
  cleaning_steps_count: 2,
  has_ml_results: true,
  semantic_type_counts: { numerical: 1, identifier: 1 },
  recent_exports: [
    {
      id: 1,
      dataset_id: mockDetail.dataset.id,
      export_format: 'pdf',
      filename: 'sales_datalens_report.pdf',
      created_at: '2026-12-06T00:00:00Z',
    },
  ],
};

describe('DataLens Phase 3 Application', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        const strUrl = String(url);
        if (strUrl.includes('/api/health')) {
          return { ok: true, json: async () => mockHealthPayload };
        }
        if (strUrl.includes('/quality')) {
          return { ok: true, json: async () => mockQualityResponse };
        }
        if (strUrl.includes('/cleaning-history')) {
          return { ok: true, json: async () => mockHistoryResponse };
        }
        if (strUrl.includes('/visualizations')) {
          return { ok: true, json: async () => mockVizResponse };
        }
        if (strUrl.includes('/insights')) {
          return { ok: true, json: async () => mockInsightsResponse };
        }
        if (strUrl.includes('/statistics')) {
          return { ok: true, json: async () => mockStatisticsResponse };
        }
        if (strUrl.includes('/ml/latest')) {
          return { ok: true, json: async () => mockMLResponse };
        }
        if (strUrl.includes('/reports/summary')) {
          return { ok: true, json: async () => mockReportSummary };
        }
        return { ok: true, json: async () => mockEmptyDatasetsPayload };
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.classList.remove('dark');
  });

  it('renders DataLens shell, navigation, and live readiness metrics', async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('SQLite 3.45.3')).toBeInTheDocument();
    });

    expect(screen.getByText('DataLens')).toBeInTheDocument();
    expect(screen.queryByText('API Connected')).not.toBeInTheDocument();
    expect(screen.queryByText(/Processing runs locally on your machine/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Live Application/i })).not.toBeInTheDocument();

    const mainNav = screen.getByRole('navigation', { name: 'Main navigation' });
    const expectedNavLabels = [
      'Overview',
      'New Analysis',
      'My Datasets',
      'Data Cleaning',
      'Visualizations',
      'Machine Learning',
      'Reports',
      'Settings',
    ];

    for (const label of expectedNavLabels) {
      expect(
        within(mainNav).getByRole('button', { name: new RegExp(label, 'i') })
      ).toBeInTheDocument();
    }
  });

  it('validates unsupported file types in New Analysis upload workspace', async () => {
    const user = userEvent.setup({ applyAccept: false });
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('SQLite 3.45.3')).toBeInTheDocument();
    });

    const mainNav = screen.getByRole('navigation', { name: 'Main navigation' });
    await user.click(within(mainNav).getByRole('button', { name: /New Analysis/i }));

    const input = screen.getByLabelText('Choose dataset file') as HTMLInputElement;
    expect(input).toHaveAttribute('accept', FILE_INPUT_ACCEPT);
    expect(FILE_INPUT_ACCEPT).toContain('text/csv');
    expect(FILE_INPUT_ACCEPT).toContain('application/vnd.ms-excel');
    expect(FILE_INPUT_ACCEPT).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    expect(FILE_INPUT_ACCEPT).toContain('application/octet-stream');
    expect(FILE_INPUT_ACCEPT).toContain('text/plain');

    const badFile = new File(['{"test": 1}'], 'notes.json', { type: 'application/json' });
    await user.upload(input, badFile);

    expect(screen.getByRole('alert')).toHaveTextContent(/Unsupported file format/i);
  });

  it('accepts CSV and Excel across Android MIME variations while rejecting unsupported formats', () => {
    const csvMimeVariants = [
      'text/csv',
      'text/comma-separated-values',
      'application/csv',
      'application/vnd.ms-excel',
      'application/octet-stream',
      'text/plain',
      '',
    ];

    for (const mime of csvMimeVariants) {
      const f = new File(['a,b\n1,2\n'], 'sales.csv', { type: mime });
      expect(validateDatasetFile(f, 50)).toBeNull();
    }

    const upperCsv = new File(['a,b\n1,2\n'], 'DOWNLOAD_EXPORT.CSV', {
      type: 'application/octet-stream',
    });
    expect(validateDatasetFile(upperCsv, 50)).toBeNull();

    const extensionlessAndroidCsv = new File(['a,b\n1,2\n'], 'content_export', {
      type: 'text/csv',
    });
    expect(validateDatasetFile(extensionlessAndroidCsv, 50)).toBeNull();
    expect(resolveUploadFilename(extensionlessAndroidCsv)).toBe('content_export.csv');

    const xlsxFile = new File([new Uint8Array([1, 2, 3])], 'sheet.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    expect(validateDatasetFile(xlsxFile, 50)).toBeNull();

    const xlsFile = new File([new Uint8Array([1, 2, 3])], 'legacy.xls', {
      type: 'application/vnd.ms-excel',
    });
    expect(validateDatasetFile(xlsFile, 50)).toBeNull();

    const plainTextFile = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    expect(validateDatasetFile(plainTextFile, 50)).toMatch(/Unsupported file format/i);

    const emptyCsv = new File([''], 'empty.csv', { type: 'text/csv' });
    expect(validateDatasetFile(emptyCsv, 50)).toMatch(/empty \(0 bytes\)/i);

    const hugeCsv = new File([new Uint8Array(2 * 1024 * 1024)], 'huge.csv', { type: 'text/csv' });
    expect(validateDatasetFile(hugeCsv, 1)).toMatch(/exceeds the configured 1 MB limit/i);
  });

  it('renders DatasetProfileView with semantic types and filters columns', async () => {
    const user = userEvent.setup();
    render(<DatasetProfileView profile={mockProfile} operatingMode="expert" />);

    expect(screen.getByText('order_id')).toBeInTheDocument();
    expect(screen.getByText('revenue')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /identifier \(1\)/i }));
    expect(screen.getByText('order_id')).toBeInTheDocument();
    expect(screen.queryByText('revenue')).not.toBeInTheDocument();
  });

  it('renders DataCleaningPage with transparent score, recommendations, and expert controls', async () => {
    render(
      <DataCleaningPage
        activeDataset={mockDetail}
        datasets={[mockDetail.dataset]}
        operatingMode="expert"
        onSelectDataset={async () => {}}
        onRefreshActiveDataset={async () => {}}
        onStartNewAnalysis={() => {}}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Transparent Data Quality Score')).toBeInTheDocument();
    });

    expect(screen.getByText("Fill missing 'revenue' with mean (500.00)")).toBeInTheDocument();
    expect(screen.getByText('Expert Manual Cleaning Controls')).toBeInTheDocument();
    expect(
      screen.getByText(/Outliers are flagged statistically for your review/i)
    ).toBeInTheDocument();
  });

  it('renders VisualizationsPage with charts and custom builder without insights clutter', async () => {
    render(
      <VisualizationsPage
        activeDataset={mockDetail}
        datasets={[mockDetail.dataset]}
        operatingMode="expert"
        onSelectDataset={async () => {}}
        onStartNewAnalysis={() => {}}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Numerical Correlation Matrix (Pearson r)')).toBeInTheDocument();
    });

    expect(screen.getByText('Custom Chart Builder')).toBeInTheDocument();
    expect(screen.queryByText(/Automated Analytical Insights/i)).not.toBeInTheDocument();
  });

  it('renders StatisticsWorkspace and MachineLearningPage evaluation results', async () => {
    render(
      <StatisticsWorkspace
        datasetId={mockDetail.dataset.id}
        columns={mockDetail.profile.columns}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Descriptive Statistics & Percentiles')).toBeInTheDocument();
    });
    expect(screen.getByText('Statistical Hypothesis Testing')).toBeInTheDocument();

    render(
      <MachineLearningPage
        activeDataset={mockDetail}
        datasets={[mockDetail.dataset]}
        operatingMode="expert"
        onSelectDataset={async () => {}}
        onStartNewAnalysis={() => {}}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('Random Forest Regressor')).toBeInTheDocument();
    });
    expect(screen.getByText('Expert ML Configuration')).toBeInTheDocument();
    expect(screen.getByText(/Evaluation reflects a random holdout split only/i)).toBeInTheDocument();
  });

  it('renders ReportsPage with PDF, CSV, Excel exports and recent history', async () => {
    render(
      <ReportsPage
        activeDataset={mockDetail}
        datasets={[mockDetail.dataset]}
        onSelectDataset={async () => {}}
        onExportCompleted={async () => {}}
        onStartNewAnalysis={() => {}}
      />
    );

    await waitFor(() => {
      expect(screen.getByText('sales_datalens_report.pdf')).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /Download PDF Report/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Export Cleaned CSV/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Export Cleaned Excel/i })).toBeInTheDocument();
    expect(screen.queryByText(/Included PDF Report Sections/i)).not.toBeInTheDocument();
  });

  it('opens mobile navigation drawer and navigates cleanly', async () => {
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText('SQLite 3.45.3')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    const mobileDialog = screen.getByRole('dialog', { name: 'Mobile navigation' });
    expect(mobileDialog).toBeInTheDocument();

    await user.click(within(mobileDialog).getByRole('button', { name: /Settings/i }));
    expect(screen.getByText('Platform Settings')).toBeInTheDocument();
    expect(screen.getByText(/Progressive Web App \(PWA\)/i)).toBeInTheDocument();
  });
});
