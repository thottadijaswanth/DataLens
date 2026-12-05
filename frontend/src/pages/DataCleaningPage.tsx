import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Database,
  Eye,
  FilePlus2,
  History,
  Info,
  Loader2,
  Redo2,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Undo2,
  Wrench,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  applyCleaningOperation,
  fetchCleaningHistory,
  fetchQualityAnalysis,
  previewCleaningOperation,
  redoCleaningStep,
  rejectCleaningRecommendation,
  resetCleaningDataset,
  undoCleaningStep,
} from '../services/api';
import type {
  CleaningHistoryResponse,
  CleaningOperationType,
  CleaningPreviewResponse,
  CleaningRecommendation,
  CleaningRequest,
  OutlierMethod,
  QualityAnalysisResponse,
} from '../types/cleaning';
import type { DatasetDetailResponse, DatasetSummary } from '../types/dataset';
import type { OperatingMode } from '../types/navigation';

interface DataCleaningPageProps {
  activeDataset: DatasetDetailResponse | null;
  datasets: DatasetSummary[];
  operatingMode: OperatingMode;
  onSelectDataset: (datasetId: string) => Promise<void>;
  onRefreshActiveDataset: (datasetId: string) => Promise<void>;
  onStartNewAnalysis: () => void;
}

const OPERATION_LABELS: Array<{ value: CleaningOperationType; label: string; needsColumn: boolean }> = [
  { value: 'remove_duplicates', label: 'Remove duplicate rows', needsColumn: false },
  { value: 'fill_missing_mean', label: 'Fill missing values with mean', needsColumn: true },
  { value: 'fill_missing_median', label: 'Fill missing values with median', needsColumn: true },
  { value: 'fill_missing_mode', label: 'Fill missing values with mode', needsColumn: true },
  { value: 'fill_missing_custom', label: 'Fill missing values with custom value', needsColumn: true },
  { value: 'drop_missing_rows', label: 'Remove rows containing missing values', needsColumn: false },
  { value: 'drop_columns', label: 'Remove selected column', needsColumn: true },
  { value: 'trim_whitespace', label: 'Trim leading/trailing whitespace', needsColumn: false },
  { value: 'standardize_case', label: 'Standardize categorical text case', needsColumn: true },
  { value: 'replace_sentinel_nulls', label: 'Convert placeholder text (N/A, null) to missing', needsColumn: false },
  { value: 'remove_unwanted_chars', label: 'Remove unwanted characters ($, commas, etc.)', needsColumn: true },
  { value: 'convert_dtype', label: 'Convert column data type', needsColumn: true },
  { value: 'parse_dates', label: 'Parse column as datetime', needsColumn: true },
  { value: 'handle_outliers', label: 'Handle detected outliers (cap or remove)', needsColumn: true },
];

export function DataCleaningPage({
  activeDataset,
  datasets,
  operatingMode,
  onSelectDataset,
  onRefreshActiveDataset,
  onStartNewAnalysis,
}: DataCleaningPageProps) {
  const [outlierMethod, setOutlierMethod] = useState<OutlierMethod>('iqr');
  const [zThreshold, setZThreshold] = useState<number>(3.0);
  const [quality, setQuality] = useState<QualityAnalysisResponse | null>(null);
  const [history, setHistory] = useState<CleaningHistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [showRejected, setShowRejected] = useState(false);

  // Preview modal/panel state
  const [previewData, setPreviewData] = useState<CleaningPreviewResponse | null>(null);
  const [previewRequest, setPreviewRequest] = useState<CleaningRequest | null>(null);

  // Expert manual form state
  const [manualOp, setManualOp] = useState<CleaningOperationType>('trim_whitespace');
  const [manualColumn, setManualColumn] = useState<string>('');
  const [customValue, setCustomValue] = useState<string>('');
  const [caseStyle, setCaseStyle] = useState<'title' | 'lower' | 'upper'>('title');
  const [targetDtype, setTargetDtype] = useState<'numeric' | 'integer' | 'string'>('numeric');
  const [unwantedChars, setUnwantedChars] = useState<string>('$,€£%');
  const [outlierStrategy, setOutlierStrategy] = useState<'cap_iqr' | 'remove_iqr' | 'remove_zscore'>('cap_iqr');

  const datasetId = activeDataset?.dataset.id ?? null;
  const columns = activeDataset?.profile.overview.column_names ?? [];

  useEffect(() => {
    if (columns.length > 0 && !columns.includes(manualColumn)) {
      setManualColumn(columns[0]);
    }
  }, [columns, manualColumn]);

  const loadQualityAndHistory = useCallback(
    async (id: string, signal?: AbortSignal) => {
      setLoading(true);
      setErrorMessage(null);
      try {
        const [qResp, hResp] = await Promise.all([
          fetchQualityAnalysis(id, outlierMethod, zThreshold, signal),
          fetchCleaningHistory(id, outlierMethod, zThreshold, signal),
        ]);
        setQuality(qResp);
        setHistory(hResp);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Unable to analyze dataset quality.'
        );
      } finally {
        setLoading(false);
      }
    },
    [outlierMethod, zThreshold]
  );

  useEffect(() => {
    if (!datasetId) {
      setQuality(null);
      setHistory(null);
      setPreviewData(null);
      return;
    }
    const controller = new AbortController();
    void loadQualityAndHistory(datasetId, controller.signal);
    return () => controller.abort();
  }, [datasetId, loadQualityAndHistory]);

  const buildRequestForRecommendation = (rec: CleaningRecommendation): CleaningRequest => ({
    operation: rec.operation,
    column: rec.column,
    params: rec.params,
    recommendation_id: rec.id,
  });

  const buildManualRequest = (): CleaningRequest => {
    const params: Record<string, unknown> = {};
    if (manualOp === 'fill_missing_custom') params.value = customValue;
    if (manualOp === 'standardize_case') params.case_style = caseStyle;
    if (manualOp === 'convert_dtype') params.target_dtype = targetDtype;
    if (manualOp === 'remove_unwanted_chars') params.chars = unwantedChars;
    if (manualOp === 'handle_outliers') {
      params.strategy = outlierStrategy;
      params.z_threshold = zThreshold;
    }
    return {
      operation: manualOp,
      column: manualColumn || null,
      columns: manualOp === 'drop_columns' && manualColumn ? [manualColumn] : [],
      params,
    };
  };

  const handlePreview = async (req: CleaningRequest) => {
    if (!datasetId) return;
    setBusyAction(true);
    setErrorMessage(null);
    try {
      const preview = await previewCleaningOperation(datasetId, req, outlierMethod, zThreshold);
      setPreviewData(preview);
      setPreviewRequest(req);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to generate cleaning preview.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleApply = async (req: CleaningRequest) => {
    if (!datasetId) return;
    setBusyAction(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await applyCleaningOperation(datasetId, req, outlierMethod, zThreshold);
      setQuality(res.quality);
      setHistory(res.history);
      setStatusMessage(res.message);
      setPreviewData(null);
      setPreviewRequest(null);
      await onRefreshActiveDataset(datasetId);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to apply cleaning operation.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleUndo = async () => {
    if (!datasetId) return;
    setBusyAction(true);
    setErrorMessage(null);
    try {
      const res = await undoCleaningStep(datasetId, outlierMethod, zThreshold);
      setQuality(res.quality);
      setHistory(res.history);
      setStatusMessage(res.message);
      setPreviewData(null);
      await onRefreshActiveDataset(datasetId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Undo failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleRedo = async () => {
    if (!datasetId) return;
    setBusyAction(true);
    setErrorMessage(null);
    try {
      const res = await redoCleaningStep(datasetId, outlierMethod, zThreshold);
      setQuality(res.quality);
      setHistory(res.history);
      setStatusMessage(res.message);
      setPreviewData(null);
      await onRefreshActiveDataset(datasetId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Redo failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleReset = async () => {
    if (!datasetId) return;
    setBusyAction(true);
    setErrorMessage(null);
    try {
      const res = await resetCleaningDataset(datasetId, outlierMethod, zThreshold);
      setQuality(res.quality);
      setHistory(res.history);
      setStatusMessage(res.message);
      setPreviewData(null);
      await onRefreshActiveDataset(datasetId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleReject = async (recId: string) => {
    if (!datasetId) return;
    setBusyAction(true);
    setErrorMessage(null);
    try {
      await rejectCleaningRecommendation(datasetId, recId);
      await loadQualityAndHistory(datasetId);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to dismiss recommendation.'
      );
    } finally {
      setBusyAction(false);
    }
  };

  if (!activeDataset) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-dashed border-slate-300 bg-[var(--bg-surface)] p-8 text-center dark:border-slate-700">
        <Database className="mx-auto h-10 w-10 text-indigo-600 dark:text-indigo-400" />
        <h2 className="mt-4 text-xl font-semibold text-slate-900 dark:text-white">
          Select or Upload a Dataset to Clean
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Choose a previously uploaded dataset or upload a new CSV/Excel file to inspect quality
          issues and run undoable cleaning operations.
        </p>

        {datasets.length > 0 ? (
          <div className="mt-6 space-y-2 text-left">
            {datasets.map((ds) => (
              <button
                key={ds.id}
                type="button"
                onClick={() => void onSelectDataset(ds.id)}
                className="flex min-h-[48px] w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-4 py-3 text-sm hover:border-indigo-500"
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
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-indigo-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-800"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>Upload Dataset</span>
          </button>
        )}
      </div>
    );
  }

  const visibleRecommendations =
    quality?.recommendations.filter((rec) => (showRejected ? true : !rec.rejected)) ?? [];

  const scoreTone =
    (quality?.score.overall_score ?? 0) >= 85
      ? 'text-emerald-700 dark:text-emerald-300'
      : (quality?.score.overall_score ?? 0) >= 65
        ? 'text-amber-700 dark:text-amber-300'
        : 'text-red-700 dark:text-red-300';

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Dataset Switcher + Undo / Redo / Reset */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Wrench className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="truncate text-lg font-semibold text-slate-900 dark:text-white sm:text-xl">
                Data Quality & Cleaning — {activeDataset.dataset.name}
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Original upload is preserved untouched. All edits modify only your working dataset.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {datasets.length > 1 && (
              <select
                aria-label="Active dataset"
                value={activeDataset.dataset.id}
                onChange={(e) => void onSelectDataset(e.target.value)}
                className="min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-slate-800 dark:text-slate-100"
              >
                {datasets.map((ds) => (
                  <option key={ds.id} value={ds.id}>
                    {ds.name}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              disabled={busyAction || !history?.can_undo}
              onClick={() => void handleUndo()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Undo2 className="h-3.5 w-3.5" />
              <span>Undo</span>
            </button>

            <button
              type="button"
              disabled={busyAction || !history?.can_redo}
              onClick={() => void handleRedo()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Redo2 className="h-3.5 w-3.5" />
              <span>Redo</span>
            </button>

            <button
              type="button"
              disabled={busyAction || !history?.can_reset}
              onClick={() => void handleReset()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </section>

      {statusMessage && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Preview Drawer / Banner */}
      {previewData && previewRequest && (
        <section
          aria-label="Cleaning preview"
          className="rounded-2xl border-2 border-indigo-500 bg-[var(--bg-surface)] p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                Change Preview (Dry Run)
              </div>
              <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
                {previewData.operation_label}
              </h3>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                {previewData.summary}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPreviewData(null);
                setPreviewRequest(null);
              }}
              aria-label="Close preview"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
              <div className="text-slate-500 dark:text-slate-400">Rows</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                {previewData.rows_before.toLocaleString()} → {previewData.rows_after.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
              <div className="text-slate-500 dark:text-slate-400">Columns</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                {previewData.columns_before} → {previewData.columns_after}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
              <div className="text-slate-500 dark:text-slate-400">Cells Affected</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                {previewData.cells_modified.toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
              <div className="text-slate-500 dark:text-slate-400">Projected Quality</div>
              <div className="mt-1 font-semibold text-indigo-700 dark:text-indigo-300">
                {previewData.quality_score_before} → {previewData.quality_score_after}
              </div>
            </div>
          </div>

          {previewData.sample_changes.length > 0 && (
            <div className="mt-4 overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
              <table className="min-w-full divide-y divide-[var(--border-subtle)] text-left text-xs">
                <thead className="bg-[var(--bg-subtle)]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Row</th>
                    <th className="px-3 py-2 font-semibold">Column</th>
                    <th className="px-3 py-2 font-semibold">Before</th>
                    <th className="px-3 py-2 font-semibold">After</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {previewData.sample_changes.map((chg, i) => (
                    <tr key={`${chg.row_index}-${chg.column}-${i}`}>
                      <td className="px-3 py-2 text-slate-500">{chg.row_index}</td>
                      <td className="px-3 py-2 font-medium">{chg.column}</td>
                      <td className="px-3 py-2 text-red-700 dark:text-red-300">
                        {chg.before ?? 'null'}
                      </td>
                      <td className="px-3 py-2 text-emerald-700 dark:text-emerald-300">
                        {chg.after ?? 'null'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void handleApply(previewRequest)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-60"
            >
              <Check className="h-4 w-4" />
              <span>Confirm & Apply</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPreviewData(null);
                setPreviewRequest(null);
              }}
              className="min-h-[40px] rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
          </div>
        </section>
      )}

      {loading && !quality ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" />
          <span>Analyzing dataset quality...</span>
        </div>
      ) : quality ? (
        <>
          {/* Transparent Quality Score + Before-and-After Comparison */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 lg:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                      Transparent Data Quality Score
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {quality.score.methodology_summary}
                  </p>
                </div>

                <div className="text-right">
                  <div className={`text-3xl font-bold ${scoreTone}`}>
                    {quality.score.overall_score}
                    <span className="text-base font-normal text-slate-400"> / 100</span>
                  </div>
                  <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {quality.score.grade}
                  </div>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
                  <div className="text-slate-500 dark:text-slate-400">Missing Values</div>
                  <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                    {quality.score.missing_percentage}%
                  </div>
                </div>
                <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
                  <div className="text-slate-500 dark:text-slate-400">Duplicate Rows</div>
                  <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                    {quality.score.duplicate_percentage}%
                  </div>
                </div>
                <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
                  <div className="text-slate-500 dark:text-slate-400">Type Consistency</div>
                  <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                    {quality.score.type_consistency}%
                  </div>
                </div>
                <div className="rounded-lg bg-[var(--bg-subtle)] p-3">
                  <div className="text-slate-500 dark:text-slate-400">Anomaly Rate</div>
                  <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                    {quality.score.anomaly_rate}%
                  </div>
                </div>
              </div>

              <div className="mt-5 space-y-2.5">
                {quality.score.factors.map((factor) => (
                  <div key={factor.name} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-800 dark:text-slate-100">
                        {factor.name} ({Math.round(factor.weight * 100)}% weight)
                      </span>
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {factor.score}% (+{factor.weighted_contribution} pts)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400"
                        style={{ width: `${Math.min(100, factor.score)}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {factor.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Before vs After Comparison */}
            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Before vs. After
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Compares your unmodified upload against the working dataset.
              </p>

              {history && (
                <dl className="mt-4 space-y-3 text-xs">
                  <ComparisonRow
                    label="Quality Score"
                    before={String(history.comparison.original_quality_score)}
                    after={String(history.comparison.working_quality_score)}
                  />
                  <ComparisonRow
                    label="Row Count"
                    before={history.comparison.original_rows.toLocaleString()}
                    after={history.comparison.working_rows.toLocaleString()}
                  />
                  <ComparisonRow
                    label="Columns"
                    before={String(history.comparison.original_columns)}
                    after={String(history.comparison.working_columns)}
                  />
                  <ComparisonRow
                    label="Missing %"
                    before={`${history.comparison.original_missing_percentage}%`}
                    after={`${history.comparison.working_missing_percentage}%`}
                  />
                  <ComparisonRow
                    label="Duplicates %"
                    before={`${history.comparison.original_duplicate_percentage}%`}
                    after={`${history.comparison.working_duplicate_percentage}%`}
                  />
                </dl>
              )}
            </section>
          </div>

          {/* Recommendations */}
          <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Recommended Cleaning Actions ({visibleRecommendations.length})
                </h3>
              </div>

              {quality.recommendations.some((r) => r.rejected) && (
                <button
                  type="button"
                  onClick={() => setShowRejected((prev) => !prev)}
                  className="text-xs font-medium text-indigo-700 hover:underline dark:text-indigo-300"
                >
                  {showRejected ? 'Hide dismissed' : 'Show dismissed'}
                </button>
              )}
            </div>

            {visibleRecommendations.length === 0 ? (
              <div className="mt-4 rounded-xl bg-[var(--bg-subtle)] p-5 text-sm text-slate-600 dark:text-slate-300">
                No active cleaning recommendations. Your dataset looks clean!
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {visibleRecommendations.map((rec) => (
                  <div
                    key={rec.id}
                    className={`rounded-xl border border-[var(--border-subtle)] p-4 ${
                      rec.rejected ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium uppercase ${
                              rec.priority === 'high'
                                ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
                                : rec.priority === 'medium'
                                  ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {rec.priority} priority
                          </span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-white">
                            {rec.operation_label}
                          </span>
                        </div>
                        <p className="text-xs text-slate-700 dark:text-slate-200">
                          <strong>Issue:</strong> {rec.issue}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          <strong>Reason:</strong> {rec.reason}
                        </p>
                        <p className="text-xs text-teal-700 dark:text-teal-300">
                          <strong>Expected Impact:</strong> {rec.expected_impact}
                        </p>
                      </div>

                      {!rec.rejected && (
                        <div className="flex shrink-0 flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handlePreview(buildRequestForRecommendation(rec))}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleApply(buildRequestForRecommendation(rec))}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-60"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Apply</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleReject(rec.id)}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                          >
                            <X className="h-3.5 w-3.5" />
                            <span>Reject</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Expert Mode Manual Operation Builder */}
          {operatingMode === 'expert' && (
            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
              <div className="flex items-center gap-2">
                <Sliders className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Expert Manual Cleaning Controls
                </h3>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Configure custom cleaning operations, imputation values, type conversions, and outlier handling.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <span>Operation</span>
                  <select
                    value={manualOp}
                    onChange={(e) => setManualOp(e.target.value as CleaningOperationType)}
                    className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs"
                  >
                    {OPERATION_LABELS.map((item) => (
                      <option key={item.value} value={item.value}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                  <span>Target Column</span>
                  <select
                    value={manualColumn}
                    onChange={(e) => setManualColumn(e.target.value)}
                    disabled={manualOp === 'remove_duplicates'}
                    className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs disabled:opacity-50"
                  >
                    {columns.map((col) => (
                      <option key={col} value={col}>
                        {col}
                      </option>
                    ))}
                  </select>
                </label>

                {manualOp === 'fill_missing_custom' && (
                  <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                    <span>Custom Value</span>
                    <input
                      type="text"
                      value={customValue}
                      onChange={(e) => setCustomValue(e.target.value)}
                      placeholder="e.g. 0 or Unknown"
                      className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs"
                    />
                  </label>
                )}

                {manualOp === 'standardize_case' && (
                  <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                    <span>Case Style</span>
                    <select
                      value={caseStyle}
                      onChange={(e) => setCaseStyle(e.target.value as 'title' | 'lower' | 'upper')}
                      className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs"
                    >
                      <option value="title">Title Case</option>
                      <option value="lower">lowercase</option>
                      <option value="upper">UPPERCASE</option>
                    </select>
                  </label>
                )}

                {manualOp === 'convert_dtype' && (
                  <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                    <span>Target Data Type</span>
                    <select
                      value={targetDtype}
                      onChange={(e) => setTargetDtype(e.target.value as 'numeric' | 'integer' | 'string')}
                      className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs"
                    >
                      <option value="numeric">Numeric (Float)</option>
                      <option value="integer">Integer (Nullable Int64)</option>
                      <option value="string">Text (String)</option>
                    </select>
                  </label>
                )}

                {manualOp === 'remove_unwanted_chars' && (
                  <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                    <span>Characters to Strip</span>
                    <input
                      type="text"
                      value={unwantedChars}
                      onChange={(e) => setUnwantedChars(e.target.value)}
                      className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs"
                    />
                  </label>
                )}

                {manualOp === 'handle_outliers' && (
                  <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                    <span>Outlier Action</span>
                    <select
                      value={outlierStrategy}
                      onChange={(e) =>
                        setOutlierStrategy(e.target.value as 'cap_iqr' | 'remove_iqr' | 'remove_zscore')
                      }
                      className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs"
                    >
                      <option value="cap_iqr">Cap to IQR bounds (Winsorize)</option>
                      <option value="remove_iqr">Remove IQR outlier rows</option>
                      <option value="remove_zscore">Remove Z-score outlier rows</option>
                    </select>
                  </label>
                )}
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => void handlePreview(buildManualRequest())}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>Preview Impact</span>
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => void handleApply(buildManualRequest())}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-700 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-800 disabled:opacity-60"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Apply Operation</span>
                </button>
              </div>
            </section>
          )}

          {/* Outliers + Detected Issues + Cleaning History */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Outlier Detection */}
            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Outlier Detection
                </h3>

                <div className="flex items-center gap-2">
                  <select
                    aria-label="Outlier detection method"
                    value={outlierMethod}
                    onChange={(e) => setOutlierMethod(e.target.value as OutlierMethod)}
                    className="min-h-[36px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs font-medium"
                  >
                    <option value="iqr">IQR Method</option>
                    <option value="zscore">Z-Score Method</option>
                  </select>
                  {outlierMethod === 'zscore' && (
                    <select
                      aria-label="Z-score threshold"
                      value={zThreshold}
                      onChange={(e) => setZThreshold(Number(e.target.value))}
                      className="min-h-[36px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs font-medium"
                    >
                      <option value={2.0}>|z| &gt; 2.0</option>
                      <option value={2.5}>|z| &gt; 2.5</option>
                      <option value={3.0}>|z| &gt; 3.0</option>
                      <option value={3.5}>|z| &gt; 3.5</option>
                    </select>
                  )}
                </div>
              </div>

              <div className="mt-3 flex items-start gap-2 rounded-lg bg-blue-50 p-3 text-xs text-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{quality.outlier_guidance}</span>
              </div>

              {quality.outliers.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
                  No numerical columns available for outlier analysis.
                </p>
              ) : (
                <div className="mt-4 space-y-2.5">
                  {quality.outliers.map((item) => (
                    <div
                      key={item.column}
                      className="rounded-lg border border-[var(--border-subtle)] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {item.column}
                        </span>
                        <span
                          className={`font-medium ${
                            item.outlier_count > 0
                              ? 'text-amber-700 dark:text-amber-300'
                              : 'text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {item.outlier_count} outlier(s) ({item.outlier_percentage}%)
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {item.threshold_description}
                      </p>
                      {item.sample_outliers.length > 0 && (
                        <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                          Sample extremes: {item.sample_outliers.join(', ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Detected Issues & History */}
            <div className="space-y-6">
              <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-amber-500" />
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Detected Quality Issues ({quality.issues.length})
                  </h3>
                </div>

                {quality.issues.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    No quality anomalies detected.
                  </p>
                ) : (
                  <ul className="mt-3 max-h-64 space-y-2 overflow-y-auto pr-1 text-xs">
                    {quality.issues.map((issue) => (
                      <li
                        key={issue.id}
                        className="rounded-lg bg-[var(--bg-subtle)] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {issue.title}
                          </span>
                          <span className="uppercase text-[10px] font-semibold text-slate-500">
                            {issue.severity}
                          </span>
                        </div>
                        <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                          {issue.description}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
                <div className="flex items-center gap-2">
                  <History className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Cleaning Operation History
                  </h3>
                </div>

                {!history || history.operations.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                    No cleaning operations applied yet.
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2 text-xs">
                    {history.operations.map((op) => (
                      <li
                        key={op.id}
                        className={`rounded-lg border border-[var(--border-subtle)] p-3 ${
                          op.is_active ? '' : 'opacity-45 line-through'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            Step {op.step_index}: {op.operation_label}
                          </span>
                          <span className="text-[11px] text-indigo-700 dark:text-indigo-300">
                            Score {op.quality_before} → {op.quality_after}
                          </span>
                        </div>
                        <p className="mt-0.5 text-slate-600 dark:text-slate-300">{op.summary}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

function ComparisonRow({
  label,
  before,
  after,
}: {
  label: string;
  before: string;
  after: string;
}) {
  return (
    <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2 last:border-b-0 last:pb-0">
      <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
        <span className="text-slate-500 dark:text-slate-400">{before}</span>
        <ArrowRight className="h-3 w-3 text-indigo-500" />
        <span>{after}</span>
      </dd>
    </div>
  );
}
