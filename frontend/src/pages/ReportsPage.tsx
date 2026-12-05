import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Database,
  Download,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Loader2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { downloadReportOrExport, fetchReportSummary } from '../services/api';
import type { DatasetDetailResponse, DatasetSummary } from '../types/dataset';
import type { ExportFormat, ReportSummaryResponse } from '../types/reports';

interface ReportsPageProps {
  activeDataset: DatasetDetailResponse | null;
  datasets: DatasetSummary[];
  onSelectDataset: (datasetId: string) => Promise<void>;
  onExportCompleted: () => Promise<void>;
  onStartNewAnalysis: () => void;
}

export function ReportsPage({
  activeDataset,
  datasets,
  onSelectDataset,
  onExportCompleted,
  onStartNewAnalysis,
}: ReportsPageProps) {
  const [summary, setSummary] = useState<ReportSummaryResponse | null>(null);
  const [downloadingFormat, setDownloadingFormat] = useState<ExportFormat | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const datasetId = activeDataset?.dataset.id ?? null;

  const loadSummary = useCallback(async (id: string, signal?: AbortSignal) => {
    setErrorMessage(null);
    try {
      const data = await fetchReportSummary(id, signal);
      setSummary(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load export history.'
      );
    }
  }, []);

  useEffect(() => {
    if (!datasetId) {
      setSummary(null);
      return;
    }
    const controller = new AbortController();
    void loadSummary(datasetId, controller.signal);
    return () => controller.abort();
  }, [datasetId, loadSummary]);

  const handleDownload = async (format: ExportFormat) => {
    if (!activeDataset) return;
    setDownloadingFormat(format);
    setErrorMessage(null);
    setStatusMessage(null);
    const stem = activeDataset.dataset.name.replace(/\.[^.]+$/, '');
    const fallback =
      format === 'pdf'
        ? `${stem}_datalens_report.pdf`
        : `${stem}_cleaned.${format}`;

    try {
      const savedName = await downloadReportOrExport(
        activeDataset.dataset.id,
        format,
        fallback
      );
      setStatusMessage(`Downloaded ${savedName} successfully.`);
      await Promise.all([loadSummary(activeDataset.dataset.id), onExportCompleted()]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : `Failed to download ${format.toUpperCase()} export.`
      );
    } finally {
      setDownloadingFormat(null);
    }
  };

  if (!activeDataset) {
    return (
      <div className="dl-card mx-auto max-w-2xl rounded-2xl border-dashed p-8 text-center">
        <Database className="mx-auto h-10 w-10 text-indigo-600 dark:text-indigo-400" />
        <h2 className="mt-4 text-xl font-semibold text-slate-900 dark:text-white">
          Select or Upload a Dataset to Export
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Choose an analyzed dataset to download its cleaned CSV/Excel file or compile a full
          analytical PDF report.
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
      {/* Header */}
      <section className="dl-card rounded-2xl p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white sm:text-xl">
                Reports &amp; Data Export — {activeDataset.dataset.name}
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Export your working dataset or download an analytical PDF report.
            </p>
          </div>

          {datasets.length > 1 && (
            <select
              aria-label="Active dataset"
              value={activeDataset.dataset.id}
              onChange={(e) => void onSelectDataset(e.target.value)}
              className="min-h-[40px] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium"
            >
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.name}
                </option>
              ))}
            </select>
          )}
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

      {/* Export Action Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="dl-card flex flex-col justify-between rounded-2xl border-indigo-200 p-6 dark:border-indigo-900/60">
          <div>
            <div className="inline-flex rounded-xl bg-indigo-50 p-2.5 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
              <FileText className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
              Analytical PDF Report
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Downloads a complete formatted PDF report with summary statistics, charts, and
              modeling outcomes.
            </p>
          </div>
          <button
            type="button"
            disabled={downloadingFormat !== null}
            onClick={() => void handleDownload('pdf')}
            className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {downloadingFormat === 'pdf' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>{downloadingFormat === 'pdf' ? 'Compiling PDF...' : 'Download PDF Report'}</span>
          </button>
        </section>

        <section className="dl-card flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="inline-flex rounded-xl bg-teal-50 p-2.5 text-teal-600 dark:bg-teal-950/60 dark:text-teal-300">
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
              Cleaned Dataset (CSV)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Exports the working dataset in UTF-8 CSV format while keeping your original upload
              intact.
            </p>
          </div>
          <button
            type="button"
            disabled={downloadingFormat !== null}
            onClick={() => void handleDownload('csv')}
            className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-[var(--bg-subtle)] disabled:opacity-60 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            {downloadingFormat === 'csv' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>{downloadingFormat === 'csv' ? 'Exporting CSV...' : 'Export Cleaned CSV'}</span>
          </button>
        </section>

        <section className="dl-card flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="inline-flex rounded-xl bg-blue-50 p-2.5 text-blue-600 dark:bg-blue-950/60 dark:text-blue-300">
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
              Cleaned Dataset (Excel)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Exports the working dataset as a standard `.xlsx` spreadsheet for Excel or BI tools.
            </p>
          </div>
          <button
            type="button"
            disabled={downloadingFormat !== null}
            onClick={() => void handleDownload('xlsx')}
            className="mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-[var(--bg-subtle)] disabled:opacity-60 dark:text-slate-100 dark:hover:bg-slate-800"
          >
            {downloadingFormat === 'xlsx' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>{downloadingFormat === 'xlsx' ? 'Exporting XLSX...' : 'Export Cleaned Excel'}</span>
          </button>
        </section>
      </div>

      {/* Recent Exports */}
      <section className="dl-card rounded-2xl p-6">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          Recent Exports for This Dataset
        </h3>
        {!summary || summary.recent_exports.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            No exports generated for this dataset yet.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--border-subtle)] text-xs">
            {summary.recent_exports.map((exp) => (
              <li key={exp.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                    {exp.filename}
                  </span>
                </div>
                <span className="shrink-0 rounded-md bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold uppercase text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  {exp.export_format}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
