import {
  BarChart3,
  Calculator,
  Database,
  Plus,
  Sliders,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ChartRenderer } from '../components/ChartRenderer';
import { StatisticsWorkspace } from '../components/StatisticsWorkspace';
import {
  AlertBanner,
  DatasetEmptyPrompt,
  LoadingSkeletonPanel,
} from '../components/ui';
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
      setErrorMessage(err instanceof Error ? err.message : 'Unable to generate visualizations.');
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
      <DatasetEmptyPrompt
        icon={Database}
        title="Select or Upload a Dataset to Visualize"
        description="Choose an uploaded dataset to view interactive charts and statistical summaries."
        datasets={datasets}
        onSelectDataset={(id) => void onSelectDataset(id)}
        onStartNewAnalysis={onStartNewAnalysis}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <section className="dl-card rounded-2xl p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <BarChart3 className="h-5 w-5 text-[#22D3EE]" />
              <h2 className="truncate text-lg font-semibold text-[var(--text-primary)] sm:text-xl">
                Visualizations — {activeDataset.dataset.name}
              </h2>
            </div>
          </div>

          {datasets.length > 1 && (
            <select
              aria-label="Active dataset"
              value={activeDataset.dataset.id}
              onChange={(e) => void onSelectDataset(e.target.value)}
              className="dl-input min-h-[40px] rounded-xl px-3 text-xs font-medium"
            >
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-[var(--border-color)] pt-4">
          <button
            type="button"
            onClick={() => setWorkspaceTab('charts')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium transition-colors sm:text-sm ${
              workspaceTab === 'charts' ? 'dl-btn-primary' : 'dl-btn-secondary'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            <span>Charts</span>
          </button>
          <button
            type="button"
            onClick={() => setWorkspaceTab('statistics')}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium transition-colors sm:text-sm ${
              workspaceTab === 'statistics' ? 'dl-btn-primary' : 'dl-btn-secondary'
            }`}
          >
            <Calculator className="h-4 w-4" />
            <span>Statistical Analysis</span>
          </button>
        </div>
      </section>

      {errorMessage && <AlertBanner tone="error">{errorMessage}</AlertBanner>}

      {workspaceTab === 'statistics' ? (
        <StatisticsWorkspace datasetId={activeDataset.dataset.id} columns={columns} />
      ) : loading ? (
        <LoadingSkeletonPanel label="Generating charts..." />
      ) : (
        <>
          {/* Expert Mode Custom Chart Builder */}
          {operatingMode === 'expert' && (
            <section className="dl-card rounded-2xl p-6">
              <div className="flex items-center gap-2">
                <Sliders className="h-5 w-5 text-[#8B5CF6]" />
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  Custom Chart Builder
                </h3>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
                  <span>Chart Type</span>
                  <select
                    value={chartType}
                    onChange={(e) => setChartType(e.target.value as ChartType)}
                    className="dl-input min-h-[40px] w-full rounded-xl px-2.5 text-xs"
                  >
                    {CHART_TYPES.map((ct) => (
                      <option key={ct.value} value={ct.value}>
                        {ct.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
                  <span>X / Category Column</span>
                  <select
                    value={xColumn}
                    onChange={(e) => setXColumn(e.target.value)}
                    disabled={chartType === 'heatmap'}
                    className="dl-input min-h-[40px] w-full rounded-xl px-2.5 text-xs disabled:opacity-50"
                  >
                    {columns.map((c) => (
                      <option key={c.name} value={c.name}>
                        {c.name} ({c.semantic_type})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
                  <span>Y / Value Column</span>
                  <select
                    value={yColumn}
                    onChange={(e) => setYColumn(e.target.value)}
                    disabled={chartType === 'histogram' || chartType === 'heatmap'}
                    className="dl-input min-h-[40px] w-full rounded-xl px-2.5 text-xs disabled:opacity-50"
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
                  <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
                    <span>Histogram Bins</span>
                    <input
                      type="number"
                      min={4}
                      max={30}
                      value={bins}
                      onChange={(e) => setBins(Number(e.target.value))}
                      className="dl-input min-h-[40px] w-full rounded-xl px-2.5 text-xs"
                    />
                  </label>
                ) : (
                  <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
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
                      className="dl-input min-h-[40px] w-full rounded-xl px-2.5 text-xs disabled:opacity-50"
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
                    className="dl-btn-primary inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs disabled:opacity-60"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{customLoading ? 'Building...' : 'Generate Chart'}</span>
                  </button>
                </div>
              </div>

              {customError && (
                <div className="mt-4">
                  <AlertBanner tone="error">{customError}</AlertBanner>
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
            <div className="dl-card rounded-2xl p-8 text-center text-sm text-[var(--text-secondary)]">
              No suitable charts could be generated automatically for this dataset&apos;s column
              types.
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
