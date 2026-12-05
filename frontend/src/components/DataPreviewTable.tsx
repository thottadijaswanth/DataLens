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
    <div className="dl-card overflow-hidden rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-color)] bg-[var(--bg-secondary)] px-4 py-3.5 sm:px-5">
        <div className="text-sm text-[var(--text-secondary)]">
          Showing page{' '}
          <span className="font-semibold text-[var(--text-primary)]">{preview.page}</span> of{' '}
          <span className="font-semibold text-[var(--text-primary)]">{preview.total_pages}</span>{' '}
          ({preview.total_rows.toLocaleString()} total rows)
        </div>

        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span>Rows/page</span>
            <select
              value={preview.page_size}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              className="dl-input min-h-[36px] rounded-lg px-2.5 text-xs font-medium"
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
              className="dl-btn-secondary inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onPageChange(preview.page + 1)}
              disabled={loading || preview.page >= preview.total_pages}
              aria-label="Next page"
              className="dl-btn-secondary inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-[var(--border-color)] text-left text-sm">
          <thead className="bg-[var(--bg-secondary)]">
            <tr>
              <th className="whitespace-nowrap px-3.5 py-3 text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                #
              </th>
              {preview.columns.map((col) => (
                <th key={col} className="whitespace-nowrap px-4 py-3">
                  <div className="text-xs font-semibold text-[var(--text-primary)]">{col}</div>
                  <div className="text-[11px] font-normal capitalize text-[#22D3EE]">
                    {typeByCol.get(col) ?? 'column'}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-color)]">
            {preview.rows.map((row, idx) => {
              const rowNum =
                typeof row.__row_index === 'number'
                  ? row.__row_index
                  : (preview.page - 1) * preview.page_size + idx + 1;

              return (
                <tr
                  key={rowNum}
                  className="transition-colors hover:bg-[var(--bg-elevated)]/60"
                >
                  <td className="whitespace-nowrap px-3.5 py-2.5 text-xs font-medium text-[var(--text-secondary)]">
                    {rowNum}
                  </td>
                  {preview.columns.map((col) => {
                    const val = row[col];
                    const isNull = val === null || val === undefined || val === '';
                    return (
                      <td
                        key={col}
                        className="max-w-[240px] truncate whitespace-nowrap px-4 py-2.5 text-xs text-[var(--text-primary)]"
                        title={isNull ? 'Missing value' : String(val)}
                      >
                        {isNull ? (
                          <span className="inline-block rounded-md border border-[var(--border-color)] bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[11px] italic text-[var(--text-secondary)]">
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
