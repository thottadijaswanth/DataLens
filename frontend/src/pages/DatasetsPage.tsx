import {
  Database,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { LoadingSkeletonPanel } from '../components/ui';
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
  const [filterQuery, setFilterQuery] = useState('');

  const filtered = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    if (!q) return datasets;
    return datasets.filter((d) => d.name.toLowerCase().includes(q));
  }, [datasets, filterQuery]);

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
          <h2 className="text-xl font-semibold text-[var(--text-primary)]">My Datasets</h2>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Manage uploaded datasets stored in your DataLens workspace.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {datasets.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-secondary)]" />
              <input
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Filter datasets..."
                className="dl-input min-h-[40px] w-48 rounded-xl pl-8 pr-3 text-xs placeholder:text-[var(--text-secondary)]/70"
              />
            </div>
          )}

          <button
            type="button"
            onClick={onStartNewAnalysis}
            className="dl-btn-primary inline-flex min-h-[42px] items-center gap-2 rounded-xl px-4 py-2 text-sm"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>Upload Dataset</span>
          </button>
        </div>
      </div>

      {loading ? (
        <LoadingSkeletonPanel label="Loading stored datasets..." />
      ) : datasets.length === 0 ? (
        <div className="dl-card rounded-2xl border-dashed p-10 text-center">
          <Database className="mx-auto h-10 w-10 text-[#22D3EE]" />
          <h3 className="mt-3 text-base font-semibold text-[var(--text-primary)]">
            No datasets stored yet
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-[var(--text-secondary)]">
            Upload a CSV or Excel dataset to generate its profile, inspect column statistics, and
            preview records.
          </p>
          <button
            type="button"
            onClick={onStartNewAnalysis}
            className="dl-btn-primary mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-xl px-5 py-2 text-sm"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>New Analysis</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map((ds) => (
            <div
              key={ds.id}
              className="dl-card flex flex-col gap-4 rounded-2xl p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#22D3EE]" />
                  <h3 className="truncate text-base font-semibold text-[var(--text-primary)]">
                    {ds.name}
                  </h3>
                  <span className="rounded-full border border-[#3B82F6]/35 bg-[#3B82F6]/12 px-2 py-0.5 text-[11px] font-medium uppercase text-[#60A5FA]">
                    {ds.file_format}
                  </span>
                  {ds.quality_score !== null && ds.quality_score !== undefined && (
                    <span className="rounded-full border border-[#22C55E]/35 bg-[#22C55E]/12 px-2 py-0.5 text-[11px] font-medium text-[#4ADE80]">
                      Quality {ds.quality_score}/100
                    </span>
                  )}
                </div>
                <p className="text-xs text-[var(--text-secondary)]">
                  {ds.row_count.toLocaleString()} rows · {ds.column_count} columns ·{' '}
                  {formatFileSize(ds.file_size_bytes)}
                  {ds.selected_sheet ? ` · Sheet: ${ds.selected_sheet}` : ''}
                  {ds.encoding ? ` · ${ds.encoding}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenDataset(ds.id)}
                  className="dl-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-[#22D3EE]" />
                  <span>Inspect Profile</span>
                </button>

                {confirmDeleteId === ds.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={deletingId === ds.id}
                      onClick={() => void handleConfirmDelete(ds.id)}
                      className="min-h-[40px] rounded-xl bg-[#EF4444] px-3 py-2 text-xs font-semibold text-white hover:bg-[#DC2626] disabled:opacity-60"
                    >
                      {deletingId === ds.id ? 'Deleting...' : 'Confirm Delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="dl-btn-secondary min-h-[40px] rounded-xl px-3 py-2 text-xs font-medium"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(ds.id)}
                    aria-label={`Delete ${ds.name}`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#EF4444]/35 bg-[#EF4444]/10 px-3 py-2 text-xs font-medium text-[#FCA5A5] transition-colors hover:bg-[#EF4444]/20"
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
