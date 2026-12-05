import {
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
import { AlertBanner } from '../components/ui';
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
      setErrorMessage(err instanceof Error ? err.message : 'Unable to load requested page.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handlePageSizeChange = async (newPageSize: number) => {
    if (!activeDataset) return;
    setPreviewLoading(true);
    try {
      const updatedPreview = await fetchDatasetPreview(activeDataset.dataset.id, 1, newPageSize);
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
      setErrorMessage(err instanceof Error ? err.message : 'Failed to switch Excel worksheet.');
    } finally {
      setSheetSwitching(false);
    }
  };

  if (activeDataset) {
    const { dataset, profile, preview } = activeDataset;
    return (
      <div className="space-y-6">
        <section className="dl-card rounded-2xl p-5 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <FileSpreadsheet className="h-5 w-5 text-[#22D3EE]" />
                <h2 className="truncate text-xl font-semibold text-[var(--text-primary)]">
                  {dataset.name}
                </h2>
                <span className="rounded-full border border-[#22D3EE]/35 bg-[#22D3EE]/12 px-2.5 py-0.5 text-xs font-medium uppercase text-[#22D3EE]">
                  {dataset.file_format}
                </span>
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)] sm:text-sm">
                {dataset.row_count.toLocaleString()} rows · {dataset.column_count} columns ·{' '}
                {profile.overview.memory_formatted} in memory
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {dataset.available_sheets.length > 1 && (
                <label className="flex items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
                  <Layers className="h-4 w-4 text-[#8B5CF6]" />
                  <span>Sheet:</span>
                  <select
                    value={dataset.selected_sheet ?? ''}
                    disabled={sheetSwitching}
                    onChange={(e) => void handleSheetChange(e.target.value)}
                    className="dl-input min-h-[40px] rounded-xl px-3 text-xs font-medium"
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
                className="dl-btn-secondary inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium sm:text-sm"
              >
                <FileUp className="h-4 w-4 text-[#22D3EE]" />
                <span>Upload New File</span>
              </button>
            </div>
          </div>

          <div className="mt-5 flex gap-2 border-t border-[var(--border-color)] pt-4">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium transition-colors sm:text-sm ${
                activeTab === 'profile'
                  ? 'dl-btn-primary'
                  : 'dl-btn-secondary'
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
                  ? 'dl-btn-primary'
                  : 'dl-btn-secondary'
              }`}
            >
              <Table2 className="h-4 w-4" />
              <span>Data Preview</span>
            </button>
          </div>
        </section>

        {errorMessage && <AlertBanner tone="error">{errorMessage}</AlertBanner>}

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
      <div className="dl-card rounded-2xl p-6 sm:p-8">
        <h2 className="text-xl font-semibold text-[var(--text-primary)] sm:text-2xl">
          Upload a Dataset for Automated Profiling
        </h2>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          Upload a CSV or Excel file to inspect its structure, data types, missing values, and
          statistical distributions.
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
              ? 'border-[#22D3EE] bg-[#22D3EE]/10'
              : 'border-[var(--border-color)] bg-[var(--bg-secondary)]/70 hover:border-[#22D3EE]/60'
          }`}
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#22D3EE]/30 bg-[#22D3EE]/12 text-[#22D3EE]">
            {uploading ? (
              <Loader2 className="h-7 w-7 animate-spin" />
            ) : (
              <UploadCloud className="h-7 w-7" />
            )}
          </div>

          <h3 className="mt-4 text-base font-semibold text-[var(--text-primary)]">
            {uploading
              ? uploadProgress < 100
                ? `Uploading file (${uploadProgress}%)...`
                : 'Parsing & profiling dataset...'
              : 'Drag and drop your dataset here'}
          </h3>
          <p className="mt-1 text-xs text-[var(--text-secondary)] sm:text-sm">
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
            className="dl-btn-primary mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm disabled:opacity-60"
          >
            <FileUp className="h-4 w-4" />
            <span>{uploading ? 'Processing...' : 'Browse Files'}</span>
          </button>

          {uploading && (
            <div className="mt-5 w-full max-w-xs">
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-primary)]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#3B82F6] transition-all duration-150"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Upload Options */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-color)] pt-4">
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={hasHeader}
              onChange={(e) => setHasHeader(e.target.checked)}
              className="h-4 w-4 rounded border-[var(--border-color)] accent-[#22D3EE]"
            />
            <span>First row contains column headers</span>
          </label>
          <span className="text-xs text-[var(--text-secondary)]">
            Automatic encoding &amp; delimiter detection enabled
          </span>
        </div>

        {errorMessage && (
          <div className="mt-5">
            <AlertBanner tone="error">{errorMessage}</AlertBanner>
          </div>
        )}
      </div>
    </div>
  );
}
