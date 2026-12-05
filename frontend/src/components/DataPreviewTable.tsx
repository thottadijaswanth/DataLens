import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ColumnProfile, DatasetPreview } from '../types/dataset';

interface DataPreviewTableProps {
  preview: DatasetPreview;
  columnsMeta: ColumnProfile[];
  loading: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

export function DataPreviewTable({
  preview,
  columnsMeta,
  loading,
  onPageChange,
  onPageSizeChange,
}: DataPreviewTableProps) {
  const typeByCol = new Map(columnsMeta.map((col) => [col.name, col.semantic_type]));

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3 sm:px-5">
        <div className="text-sm text-slate-600 dark:text-slate-300">
          Showing page <span className="font-semibold text-slate-900 dark:text-white">{preview.page}</span> of{' '}
          <span className="font-semibold text-slate-900 dark:text-white">{preview.total_pages}</span>{' '}
          ({preview.total_rows.toLocaleString()} total rows)
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>Rows/page</span>
            <select
              value={preview.page_size}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="min-h-[36px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </label>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onPageChange(preview.page - 1)}
              disabled={loading || preview.page <= 1}
              aria-label="Previous page"
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onPageChange(preview.page + 1)}
              disabled={loading || preview.page >= preview.total_pages}
              aria-label="Next page"
              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-[var(--border-subtle)] text-slate-600 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-[var(--border-subtle)] text-left text-sm">
          <thead className="bg-[var(--bg-subtle)]">
            <tr>
              <th className="whitespace-nowrap px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                #
              </th>
              {preview.columns.map((col) => (
                <th key={col} className="whitespace-nowrap px-4 py-2.5">
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {col}
                  </div>
                  <div className="text-[11px] font-normal capitalize text-slate-500 dark:text-slate-400">
                    {typeByCol.get(col) ?? 'column'}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {preview.rows.map((row, idx) => {
              const rowNum =
                typeof row.__row_index === 'number'
                  ? row.__row_index
                  : (preview.page - 1) * preview.page_size + idx + 1;

              return (
                <tr
                  key={rowNum}
                  className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                >
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-xs font-medium text-slate-400">
                    {rowNum}
                  </td>
                  {preview.columns.map((col) => {
                    const val = row[col];
                    const isNull = val === null || val === undefined || val === '';
                    return (
                      <td
                        key={col}
                        className="max-w-[240px] truncate whitespace-nowrap px-4 py-2.5 text-xs text-slate-700 dark:text-slate-200"
                        title={isNull ? 'Missing value' : String(val)}
                      >
                        {isNull ? (
                          <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[11px] italic text-slate-400 dark:bg-slate-800 dark:text-slate-500">
                            null
                          </span>
                        ) : (
                          String(val)
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
