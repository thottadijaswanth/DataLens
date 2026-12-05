import {
  AlertCircle,
  BarChart3,
  Calculator,
  Database,
  FilePlus2,
  Loader2,
  Plus,
  Sliders,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ChartRenderer } from '../components/ChartRenderer';
import { StatisticsWorkspace } from '../components/StatisticsWorkspace';
import {
  buildCustomVisualization,
  fetchAutoVisualizations,
} from '../services/api';
import type {
  AggregationType,
  ChartConfigSpec,
  ChartType,
} from '../types/analytics';
import type { DatasetDetailResponse, DatasetSummary } from '../types/dataset';
import type { OperatingMode } from '../types/navigation';

interface VisualizationsPageProps {
  activeDataset: DatasetDetailResponse | null;
  datasets: DatasetSummary[];
  operatingMode: OperatingMode;
  onSelectDataset: (datasetId: string) => Promise<void>;
  onStartNewAnalysis: () => void;
}

const CHART_TYPES: Array<{ value: ChartType; label: string }> = [
  { value: 'bar', label: 'Bar Chart' },
  { value: 'horizontal_bar', label: 'Horizontal Bar Chart' },
  { value: 'line', label: 'Line Chart' },
  { value: 'area', label: 'Area Chart' },
  { value: 'pie', label: 'Pie Chart' },
  { value: 'donut', label: 'Donut Chart' },
  { value: 'histogram', label: 'Histogram' },
  { value: 'box', label: 'Box Plot' },
  { value: 'violin', label: 'Violin Plot' },
  { value: 'scatter', label: 'Scatter Plot' },
  { value: 'heatmap', label: 'Correlation Heatmap' },
];

export function VisualizationsPage({
  activeDataset,
  datasets,
  operatingMode,
  onSelectDataset,
  onStartNewAnalysis,
}: VisualizationsPageProps) {
  const [charts, setCharts] = useState<ChartConfigSpec[]>([]);
  const [customCharts, setCustomCharts] = useState<ChartConfigSpec[]>([]);
  const [loading, setLoading] = useState(false);
  const [customLoading, setCustomLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [customError, setCustomError] = useState<string | null>(null);
  const [workspaceTab, setWorkspaceTab] = useState<'charts' | 'statistics'>('charts');

  // Expert Mode custom chart builder state
  const [chartType, setChartType] = useState<ChartType>('bar');
  const [xColumn, setXColumn] = useState<string>('');
  const [yColumn, setYColumn] = useState<string>('');
  const [aggregation, setAggregation] = useState<AggregationType>('mean');
  const [bins, setBins] = useState<number>(10);

  const datasetId = activeDataset?.dataset.id ?? null;
  const columns = activeDataset?.profile.columns ?? [];

  useEffect(() => {
    if (columns.length === 0) return;
    const firstNonId = columns.find((c) => c.semantic_type !== 'identifier') ?? columns[0];
    const firstNum = columns.find((c) => c.semantic_type === 'numerical');
    if (!xColumn || !columns.some((c) => c.name === xColumn)) {
      setXColumn(firstNonId.name);
    }
    if (firstNum && (!yColumn || !columns.some((c) => c.name === yColumn))) {
      setYColumn(firstNum.name);
    }
  }, [columns, xColumn, yColumn]);

  const loadCharts = useCallback(async (id: string, signal?: AbortSignal) => {
    setLoading(true);
    setErrorMessage(null);
    setCustomCharts([]);
    try {
      const vizResp = await fetchAutoVisualizations(id, signal);
      setCharts(vizResp.charts);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to generate visualizations.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!datasetId) {
      setCharts([]);
      return;
    }
    const controller = new AbortController();
    void loadCharts(datasetId, controller.signal);
    return () => controller.abort();
  }, [datasetId, loadCharts]);

  const handleCreateCustomChart = async () => {
    if (!datasetId) return;
    setCustomLoading(true);
    setCustomError(null);
    try {
      const resp = await buildCustomVisualization(datasetId, {
        chart_type: chartType,
        x_column: xColumn || null,
        y_column: yColumn || null,
        aggregation,
        bins,
      });
      setCustomCharts((prev) => [resp.charts[0], ...prev]);
    } catch (err) {
      setCustomError(err instanceof Error ? err.message : 'Failed to build custom chart.');
    } finally {
      setCustomLoading(false);
    }
  };

  if (!activeDataset) {
    return (
      <div className="dl-card mx-auto max-w-2xl rounded-2xl border-dashed p-8 text-center">
        <Database className="mx-auto h-10 w-10 text-indigo-600 dark:text-indigo-400" />
        <h2 className="mt-4 text-xl font-semibold text-slate-900 dark:text-white">
          Select or Upload a Dataset to Visualize
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Choose an uploaded dataset to view charts and statistical summaries.
        </p>

        {datasets.length > 0 ? (
          <div className="mt-6 space-y-2 text-left">
            {datasets.map((ds) => (
              <button
                key={ds.id}
                type="button"
                onClick={() => void onSelectDataset(ds.id)}
                className="flex min-h-[48px] w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-4 py-3 text-sm hover:border-indigo-500"
              >
                <span className="font-medium text-slate-900 dark:text-white">{ds.name}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {ds.row_count.toLocaleString()} rows · {ds.column_count} cols
                </span>
              </button>
            ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={onStartNewAnalysis}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>Upload Dataset</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <section className="dl-card rounded-2xl p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="truncate text-lg font-semibold text-slate-900 dark:text-white sm:text-xl">
                Visualizations — {activeDataset.dataset.name}
              </h2>
            </div>
          </div>

          {datasets.length > 1 && (
            <select
              aria-label="Active dataset"
              value={activeDataset.dataset.id}
              onChange={(e) => void onSelectDataset(e.target.value)}
              className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-slate-800 dark:text-slate-100"
            >
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] pt-4">
          <button
            type="button"
            onClick={() => setWorkspaceTab('charts')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium transition-colors sm:text-sm ${
              workspaceTab === 'charts'
                ? 'bg-indigo-600 text-white'
                : 'bg-[var(--bg-subtle)] text-slate-700 hover:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            <span>Charts</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceTab('statistics')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium transition-colors sm:text-sm ${
              workspaceTab === 'statistics'
                ? 'bg-indigo-600 text-white'
                : 'bg-[var(--bg-subtle)] text-slate-700 hover:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Calculator className="h-4 w-4" />
            <span>Statistical Analysis</span>
          </button>
        </div>
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {workspaceTab === 'statistics' ? (
        <StatisticsWorkspace datasetId={activeDataset.dataset.id} columns={columns} />
      ) : loading ? (
        <div className="dl-card flex items-center justify-center gap-2 rounded-xl p-12 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>Generating charts...</span>
        </div>
      ) : (
        <>
          {/* Expert Mode Custom Chart Builder */}
          {operatingMode === 'expert' && (
            <section className="dl-card rounded-2xl p-6">
              <div className="flex items-center gap-2">
                <Sliders className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Custom Chart Builder
                </h3>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <span>Chart Type</span>
                  <select
                    value={chartType}
                    onChange={(e) => setChartType(e.target.value as ChartType)}
                    className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs"
                  >
                    {CHART_TYPES.map((ct) => (
                      <option key={ct.value} value={ct.value}>
                        {ct.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <span>X / Category Column</span>
                  <select
                    value={xColumn}
                    onChange={(e) => setXColumn(e.target.value)}
                    disabled={chartType === 'heatmap'}
                    className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs disabled:opacity-50"
                  >
                    {columns.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} ({c.semantic_type})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <span>Y / Value Column</span>
                  <select
                    value={yColumn}
                    onChange={(e) => setYColumn(e.target.value)}
                    disabled={chartType === 'histogram' || chartType === 'heatmap'}
                    className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs disabled:opacity-50"
                  >
                    <option value="">None (Counts)</option>
                    {columns.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} ({c.semantic_type})
                      </option>
                    ))}
                  </select>
                </label>

                {chartType === 'histogram' ? (
                  <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                    <span>Histogram Bins</span>
                    <input
                      type="number"
                      min={4}
                      max={30}
                      value={bins}
                      onChange={(e) => setBins(Number(e.target.value))}
                      className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs"
                    />
                  </label>
                ) : (
                  <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                    <span>Aggregation</span>
                    <select
                      value={aggregation}
                      onChange={(e) => setAggregation(e.target.value as AggregationType)}
                      disabled={
                        chartType === 'scatter' ||
                        chartType === 'heatmap' ||
                        chartType === 'box' ||
                        chartType === 'violin'
                      }
                      className="min-h-[40px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs disabled:opacity-50"
                    >
                      <option value="mean">Mean</option>
                      <option value="median">Median</option>
                      <option value="sum">Sum</option>
                      <option value="count">Count</option>
                    </select>
                  </label>
                )}

                <div className="flex items-end">
                  <button
                    type="button"
                    disabled={customLoading}
                    onClick={() => void handleCreateCustomChart()}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{customLoading ? 'Building...' : 'Generate Chart'}</span>
                  </button>
                </div>
              </div>

              {customError && (
                <div
                  role="alert"
                  className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{customError}</span>
                </div>
              )}

              {customCharts.length > 0 && (
                <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
                  {customCharts.map((chart, idx) => (
                    <ChartRenderer key={`${chart.id}-${idx}`} chart={chart} />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Charts Grid */}
          {charts.length === 0 ? (
            <div className="dl-card rounded-xl p-8 text-center text-sm text-slate-500">
              No suitable charts could be generated automatically for this dataset&apos;s column types.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
              {charts.map((chart) => (
                <ChartRenderer key={chart.id} chart={chart} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
