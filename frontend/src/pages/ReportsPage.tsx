import {
  Clock,
  Database,
  Download,
  FileSpreadsheet,
  FileText,
  Loader2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { AlertBanner, DatasetEmptyPrompt } from '../components/ui';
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
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load export history.');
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
      <DatasetEmptyPrompt
        icon={Database}
        title="Select or Upload a Dataset to Export"
        description="Choose an analyzed dataset to download its cleaned CSV/Excel file or compile a full analytical PDF report."
        datasets={datasets}
        onSelectDataset={(id) => void onSelectDataset(id)}
        onStartNewAnalysis={onStartNewAnalysis}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="dl-card rounded-2xl p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <FileText className="h-5 w-5 text-[#22D3EE]" />
              <h2 className="text-lg font-semibold text-[var(--text-primary)] sm:text-xl">
                Reports &amp; Data Export — {activeDataset.dataset.name}
              </h2>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Export your working dataset or download an analytical PDF report.
            </p>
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
      </section>

      {statusMessage && <AlertBanner tone="success">{statusMessage}</AlertBanner>}
      {errorMessage && <AlertBanner tone="error">{errorMessage}</AlertBanner>}

      {/* Export Action Cards */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section className="dl-card flex flex-col justify-between rounded-2xl border-[#22D3EE]/35 p-6">
          <div>
            <div className="inline-flex rounded-xl border border-[#22D3EE]/30 bg-[#22D3EE]/12 p-2.5 text-[#22D3EE]">
              <FileText className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
              Analytical PDF Report
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              Downloads a complete formatted PDF report with summary statistics, charts, and
              modeling outcomes.
            </p>
          </div>
          <button
            type="button"
            disabled={downloadingFormat !== null}
            onClick={() => void handleDownload('pdf')}
            className="dl-btn-primary mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm disabled:opacity-60"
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
            <div className="inline-flex rounded-xl border border-[#3B82F6]/30 bg-[#3B82F6]/12 p-2.5 text-[#60A5FA]">
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
              Cleaned Dataset (CSV)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              Exports the working dataset in UTF-8 CSV format while keeping your original upload
              intact.
            </p>
          </div>
          <button
            type="button"
            disabled={downloadingFormat !== null}
            onClick={() => void handleDownload('csv')}
            className="dl-btn-secondary mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium disabled:opacity-60"
          >
            {downloadingFormat === 'csv' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4 text-[#3B82F6]" />
            )}
            <span>{downloadingFormat === 'csv' ? 'Exporting CSV...' : 'Export Cleaned CSV'}</span>
          </button>
        </section>

        <section className="dl-card flex flex-col justify-between rounded-2xl p-6">
          <div>
            <div className="inline-flex rounded-xl border border-[#8B5CF6]/30 bg-[#8B5CF6]/12 p-2.5 text-[#A78BFA]">
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <h3 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
              Cleaned Dataset (Excel)
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
              Exports the working dataset as a standard `.xlsx` spreadsheet for Excel or BI tools.
            </p>
          </div>
          <button
            type="button"
            disabled={downloadingFormat !== null}
            onClick={() => void handleDownload('xlsx')}
            className="dl-btn-secondary mt-5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium disabled:opacity-60"
          >
            {downloadingFormat === 'xlsx' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4 text-[#8B5CF6]" />
            )}
            <span>
              {downloadingFormat === 'xlsx' ? 'Exporting XLSX...' : 'Export Cleaned Excel'}
            </span>
          </button>
        </section>
      </div>

      {/* Recent Exports */}
      <section className="dl-card rounded-2xl p-6">
        <h3 className="text-base font-semibold text-[var(--text-primary)]">
          Recent Exports for This Dataset
        </h3>
        {!summary || summary.recent_exports.length === 0 ? (
          <p className="mt-3 text-xs text-[var(--text-secondary)]">
            No exports generated for this dataset yet.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-[var(--border-color)] text-xs">
            {summary.recent_exports.map((exp) => (
              <li key={exp.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <Clock className="h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
                  <span className="truncate font-medium text-[var(--text-primary)]">
                    {exp.filename}
                  </span>
                </div>
                <span className="shrink-0 rounded-md border border-[#22D3EE]/30 bg-[#22D3EE]/12 px-2 py-0.5 text-[10px] font-semibold uppercase text-[#22D3EE]">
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
