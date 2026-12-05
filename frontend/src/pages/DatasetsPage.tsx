import {
  Database,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import type { DatasetSummary } from '../types/dataset';

interface DatasetsPageProps {
  datasets: DatasetSummary[];
  loading: boolean;
  onOpenDataset: (datasetId: string) => void;
  onDeleteDataset: (datasetId: string) => Promise<void>;
  onStartNewAnalysis: () => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DatasetsPage({
  datasets,
  loading,
  onOpenDataset,
  onDeleteDataset,
  onStartNewAnalysis,
}: DatasetsPageProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleConfirmDelete = async (datasetId: string) => {
    setDeletingId(datasetId);
    try {
      await onDeleteDataset(datasetId);
      setConfirmDeleteId(null);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">My Datasets</h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Manage uploaded datasets stored locally in your private DataLens workspace.
          </p>
        </div>

        <button
          type="button"
          onClick={onStartNewAnalysis}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
        >
          <FilePlus2 className="h-4 w-4" />
          <span>Upload Dataset</span>
        </button>
      </div>

      {loading ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading stored datasets...
        </div>
      ) : datasets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-[var(--bg-surface)] p-10 text-center dark:border-slate-700">
          <Database className="mx-auto h-10 w-10 text-slate-400" />
          <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-white">
            No datasets stored yet
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600 dark:text-slate-300">
            Upload a CSV or Excel dataset to generate its profile, inspect column statistics,
            and preview records.
          </p>
          <button
            type="button"
            onClick={onStartNewAnalysis}
            className="mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>New Analysis</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {datasets.map((ds) => (
            <div
              key={ds.id}
              className="flex flex-col gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                  <h3 className="truncate text-base font-semibold text-slate-900 dark:text-white">
                    {ds.name}
                  </h3>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {ds.file_format}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {ds.row_count.toLocaleString()} rows · {ds.column_count} columns ·{' '}
                  {formatFileSize(ds.file_size_bytes)}
                  {ds.quality_score !== null && ds.quality_score !== undefined
                    ? ` · Quality: ${ds.quality_score}/100`
                    : ''}
                  {ds.selected_sheet ? ` · Sheet: ${ds.selected_sheet}` : ''}
                  {ds.encoding ? ` · ${ds.encoding}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenDataset(ds.id)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-indigo-50 px-3.5 py-2 text-xs font-medium text-indigo-700 transition-colors hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-200 dark:hover:bg-indigo-900/60"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Inspect Profile</span>
                </button>

                {confirmDeleteId === ds.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={deletingId === ds.id}
                      onClick={() => void handleConfirmDelete(ds.id)}
                      className="min-h-[40px] rounded-lg bg-red-600 px-3 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      {deletingId === ds.id ? 'Deleting...' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="min-h-[40px] rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(ds.id)}
                    aria-label={`Delete ${ds.name}`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs font-medium text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
