import {
  AlertCircle,
  BarChart2,
  FileSpreadsheet,
  FileUp,
  Layers,
  Loader2,
  Table2,
  UploadCloud,
} from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { DataPreviewTable } from '../components/DataPreviewTable';
import { DatasetProfileView } from '../components/DatasetProfileView';
import {
  fetchDatasetPreview,
  selectDatasetSheet,
  uploadDataset,
} from '../services/api';
import type { DatasetDetailResponse } from '../types/dataset';
import type { OperatingMode } from '../types/navigation';

interface NewAnalysisPageProps {
  activeDataset: DatasetDetailResponse | null;
  onDatasetLoaded: (detail: DatasetDetailResponse) => void;
  onClearActiveDataset: () => void;
  maxUploadSizeMb: number;
  operatingMode: OperatingMode;
}

const ACCEPTED_EXTENSIONS = ['.csv', '.xlsx', '.xls'];

export function NewAnalysisPage({
  activeDataset,
  onDatasetLoaded,
  onClearActiveDataset,
  maxUploadSizeMb,
  operatingMode,
}: NewAnalysisPageProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [hasHeader, setHasHeader] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'profile' | 'preview'>('profile');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [sheetSwitching, setSheetSwitching] = useState(false);

  const validateAndUpload = async (file: File) => {
    setErrorMessage(null);
    const lowerName = file.name.toLowerCase();
    const hasValidExt = ACCEPTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));

    if (!hasValidExt) {
      setErrorMessage(
        `Unsupported file format for "${file.name}". Please select a CSV, XLSX, or XLS file.`
      );
      return;
    }

    if (file.size === 0) {
      setErrorMessage(`"${file.name}" is empty (0 bytes) and cannot be analyzed.`);
      return;
    }

    const maxBytes = maxUploadSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      const actualMb = (file.size / (1024 * 1024)).toFixed(1);
      setErrorMessage(
        `File size (${actualMb} MB) exceeds the configured ${maxUploadSizeMb} MB limit. DataLens never silently truncates datasets.`
      );
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    try {
      const detail = await uploadDataset(file, {
        hasHeader,
        onProgress: (pct) => setUploadProgress(pct),
      });
      onDatasetLoaded(detail);
      setActiveTab('profile');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to upload and profile the dataset.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void validateAndUpload(file);
    }
  };

  const handlePageChange = async (nextPage: number) => {
    if (!activeDataset) return;
    setPreviewLoading(true);
    try {
      const updatedPreview = await fetchDatasetPreview(
        activeDataset.dataset.id,
        nextPage,
        activeDataset.preview.page_size
      );
      onDatasetLoaded({ ...activeDataset, preview: updatedPreview });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to load requested page.'
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const handlePageSizeChange = async (newPageSize: number) => {
    if (!activeDataset) return;
    setPreviewLoading(true);
    try {
      const updatedPreview = await fetchDatasetPreview(
        activeDataset.dataset.id,
        1,
        newPageSize
      );
      onDatasetLoaded({ ...activeDataset, preview: updatedPreview });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to update preview page size.'
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleSheetChange = async (sheetName: string) => {
    if (!activeDataset) return;
    setSheetSwitching(true);
    setErrorMessage(null);
    try {
      const updated = await selectDatasetSheet(
        activeDataset.dataset.id,
        sheetName,
        activeDataset.dataset.has_header
      );
      onDatasetLoaded(updated);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to switch Excel worksheet.'
      );
    } finally {
      setSheetSwitching(false);
    }
  };

  if (activeDataset) {
    const { dataset, profile, preview } = activeDataset;
    return (
      <div className="space-y-6">
        {/* Active Dataset Header Bar */}
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h2 className="truncate text-xl font-semibold text-slate-900 dark:text-white">
                  {dataset.name}
                </h2>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium uppercase text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                  {dataset.file_format}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
                {dataset.row_count.toLocaleString()} rows · {dataset.column_count} columns ·{' '}
                {profile.overview.memory_formatted} in memory
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {dataset.available_sheets.length > 1 && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                  <Layers className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  <span>Sheet:</span>
                  <select
                    value={dataset.selected_sheet ?? ''}
                    disabled={sheetSwitching}
                    onChange={(e) => void handleSheetChange(e.target.value)}
                    className="min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-slate-800 dark:text-slate-100"
                  >
                    {dataset.available_sheets.map((sheet) => (
                      <option key={sheet} value={sheet}>
                        {sheet}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  onClearActiveDataset();
                }}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-4 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 sm:text-sm"
              >
                <FileUp className="h-4 w-4" />
                <span>Upload New File</span>
              </button>
            </div>
          </div>

          {/* Workspace Sub-tabs */}
          <div className="mt-5 flex gap-2 border-t border-[var(--border-subtle)] pt-4">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium transition-colors sm:text-sm ${
                activeTab === 'profile'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-[var(--bg-subtle)] text-slate-700 hover:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <BarChart2 className="h-4 w-4" />
              <span>Automated Profile</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium transition-colors sm:text-sm ${
                activeTab === 'preview'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-[var(--bg-subtle)] text-slate-700 hover:bg-slate-200 dark:text-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              <Table2 className="h-4 w-4" />
              <span>Data Preview</span>
            </button>
          </div>
        </section>

        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {activeTab === 'profile' ? (
          <DatasetProfileView profile={profile} operatingMode={operatingMode} />
        ) : (
          <DataPreviewTable
            preview={preview}
            columnsMeta={profile.columns}
            loading={previewLoading}
            onPageChange={(page) => void handlePageChange(page)}
            onPageSizeChange={(size) => void handlePageSizeChange(size)}
          />
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white sm:text-2xl">
          Upload a Dataset for Automated Profiling
        </h2>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
          Upload a CSV or Excel file to inspect its structure, data types, missing values,
          and statistical distributions. Files are validated and processed locally.
        </p>

        {/* Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`mt-6 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors sm:p-12 ${
            isDragging
              ? 'border-indigo-600 bg-indigo-50/60 dark:bg-indigo-950/30'
              : 'border-slate-300 bg-[var(--bg-subtle)]/50 hover:border-indigo-400 dark:border-slate-700'
          }`}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
            {uploading ? (
              <Loader2 className="h-7 w-7 animate-spin" />
            ) : (
              <UploadCloud className="h-7 w-7" />
            )}
          </div>

          <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
            {uploading
              ? uploadProgress < 100
                ? `Uploading file (${uploadProgress}%)...`
                : 'Parsing & profiling dataset...'
              : 'Drag and drop your dataset here'}
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
            Supports CSV, XLSX, and XLS · Up to {maxUploadSizeMb} MB
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            aria-label="Choose dataset file"
            className="hidden"
            onChange={(e) => {
              const selected = e.target.files?.[0];
              if (selected) {
                void validateAndUpload(selected);
              }
              e.target.value = '';
            }}
          />

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-60"
          >
            <FileUp className="h-4 w-4" />
            <span>{uploading ? 'Processing...' : 'Browse Files'}</span>
          </button>

          {uploading && (
            <div className="mt-5 w-full max-w-xs">
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Upload Options */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={hasHeader}
              onChange={(e) => setHasHeader(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>First row contains column headers</span>
          </label>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Automatic encoding & delimiter detection enabled
          </span>
        </div>

        {errorMessage && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}
      </div>
    </div>
  );
}
