import {
  AlertTriangle,
  Calendar,
  Hash,
  KeyRound,
  Search,
  Tag,
  ToggleLeft,
  Type,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ColumnProfile, DatasetProfile, SemanticType } from '../types/dataset';
import type { OperatingMode } from '../types/navigation';

interface DatasetProfileViewProps {
  profile: DatasetProfile;
  operatingMode: OperatingMode;
}

const TYPE_BADGE_STYLES: Record<SemanticType, string> = {
  numerical:
    'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-900',
  categorical:
    'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-900',
  boolean:
    'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-900',
  datetime:
    'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:border-purple-900',
  text: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  identifier:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900',
};

const TYPE_ICONS: Record<SemanticType, typeof Hash> = {
  numerical: Hash,
  categorical: Tag,
  boolean: ToggleLeft,
  datetime: Calendar,
  text: Type,
  identifier: KeyRound,
};

function formatNumber(val: number | null | undefined): string {
  if (val === null || val === undefined) {
    return '—';
  }
  return Number.isInteger(val)
    ? val.toLocaleString()
    : val.toLocaleString(undefined, { maximumFractionDigits: 3 });
}

export function DatasetProfileView({ profile, operatingMode }: DatasetProfileViewProps) {
  const [selectedType, setSelectedType] = useState<'all' | SemanticType>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredColumns = useMemo(() => {
    return profile.columns.filter((col) => {
      const matchesType = selectedType === 'all' || col.semantic_type === selectedType;
      const matchesQuery = col.name.toLowerCase().includes(searchQuery.trim().toLowerCase());
      return matchesType && matchesQuery;
    });
  }, [profile.columns, selectedType, searchQuery]);

  const { overview, type_counts: typeCounts, warnings } = profile;

  const overviewCards = [
    { label: 'Rows', value: overview.row_count.toLocaleString() },
    { label: 'Columns', value: overview.column_count.toLocaleString() },
    { label: 'Total Cells', value: overview.total_cells.toLocaleString() },
    { label: 'Memory Usage', value: overview.memory_formatted },
  ];

  const semanticTypesOrder: SemanticType[] = [
    'numerical',
    'categorical',
    'boolean',
    'datetime',
    'text',
    'identifier',
  ];

  return (
    <div className="space-y-6">
      {/* Dataset Warnings */}
      {warnings.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Ingestion & Schema Notes</span>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Dataset Overview Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {overviewCards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
          >
            <div className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
              {card.label}
            </div>
            <div className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
              {card.value}
            </div>
          </div>
        ))}
      </div>

      {/* File Metadata & Column Type Breakdown */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Detected Column Types
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Format: <span className="uppercase">{overview.file_format}</span>
              {overview.encoding ? ` · Encoding: ${overview.encoding}` : ''}
              {overview.delimiter ? ` · Delimiter: ${overview.delimiter}` : ''}
              {overview.selected_sheet ? ` · Sheet: ${overview.selected_sheet}` : ''}
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter columns..."
              className="min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] pl-9 pr-3 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none dark:text-slate-100"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedType('all')}
            className={`min-h-[34px] rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              selectedType === 'all'
                ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                : 'border-[var(--border-subtle)] text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            All ({profile.columns.length})
          </button>

          {semanticTypesOrder.map((typeKey) => {
            const count = typeCounts[typeKey] ?? 0;
            return (
              <button
                key={typeKey}
                type="button"
                onClick={() => setSelectedType(typeKey)}
                className={`min-h-[34px] rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors ${
                  selectedType === typeKey
                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                    : 'border-[var(--border-subtle)] text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                {typeKey} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Column-Level Profile Cards */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {filteredColumns.map((col) => (
          <ColumnProfileCard
            key={col.name}
            column={col}
            operatingMode={operatingMode}
          />
        ))}
      </div>

      {filteredColumns.length === 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          No columns match the current filter.
        </div>
      )}
    </div>
  );
}

function ColumnProfileCard({
  column,
  operatingMode,
}: {
  column: ColumnProfile;
  operatingMode: OperatingMode;
}) {
  const Icon = TYPE_ICONS[column.semantic_type];
  const badgeStyle = TYPE_BADGE_STYLES[column.semantic_type];

  return (
    <article className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="truncate text-base font-semibold text-slate-900 dark:text-white">
            {column.name}
          </h4>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {column.classification_reason}
            {operatingMode === 'expert' ? ` · Raw dtype: ${column.raw_dtype}` : ''}
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium capitalize ${badgeStyle}`}
        >
          <Icon className="h-3.5 w-3.5" />
          <span>{column.semantic_type}</span>
        </span>
      </div>

      {/* Completeness & Uniqueness Summary */}
      <div className="mt-4 grid grid-cols-3 gap-3 rounded-lg bg-[var(--bg-subtle)] p-3 text-xs">
        <div>
          <div className="text-slate-500 dark:text-slate-400">Non-Null</div>
          <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">
            {column.non_null_count.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-slate-500 dark:text-slate-400">Missing</div>
          <div
            className={`mt-0.5 font-semibold ${
              column.missing_count > 0
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-slate-900 dark:text-white'
            }`}
          >
            {column.missing_count.toLocaleString()} ({column.missing_percentage}%)
          </div>
        </div>
        <div>
          <div className="text-slate-500 dark:text-slate-400">Unique / Dupes</div>
          <div className="mt-0.5 font-semibold text-slate-900 dark:text-white">
            {column.unique_count.toLocaleString()} / {column.duplicate_value_frequency}%
          </div>
        </div>
      </div>

      {/* Numerical Statistics */}
      {column.numeric_stats && (
        <div className="mt-4 grid grid-cols-4 gap-2 text-xs">
          <StatMini label="Min" value={formatNumber(column.numeric_stats.min)} />
          <StatMini label="Max" value={formatNumber(column.numeric_stats.max)} />
          <StatMini label="Mean" value={formatNumber(column.numeric_stats.mean)} />
          <StatMini label="Median" value={formatNumber(column.numeric_stats.median)} />
          <StatMini label="Std Dev" value={formatNumber(column.numeric_stats.std)} />
          <StatMini label="Q1 (25%)" value={formatNumber(column.numeric_stats.q1)} />
          <StatMini label="Q3 (75%)" value={formatNumber(column.numeric_stats.q3)} />
          <StatMini label="IQR" value={formatNumber(column.numeric_stats.iqr)} />
        </div>
      )}

      {/* Datetime Range */}
      {column.datetime_stats && (
        <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <StatMini label="Earliest" value={column.datetime_stats.min ?? '—'} />
          <StatMini label="Latest" value={column.datetime_stats.max ?? '—'} />
        </div>
      )}

      {/* Categorical / Discrete Distribution */}
      {column.category_distribution.length > 0 && !column.numeric_stats && (
        <div className="mt-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              Top Values
            </span>
            {column.most_frequent && (
              <span className="text-slate-500 dark:text-slate-400">
                Mode: <strong className="text-slate-800 dark:text-slate-100">{column.most_frequent.value}</strong> ({column.most_frequent.percentage}%)
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            {column.category_distribution.slice(0, 4).map((entry) => (
              <div key={entry.value} className="space-y-0.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="max-w-[70%] truncate text-slate-700 dark:text-slate-200">
                    {entry.value}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    {entry.count.toLocaleString()} ({entry.percentage}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400"
                    style={{ width: `${Math.min(100, Math.max(2, entry.percentage))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {operatingMode === 'expert' && column.least_frequent.length > 0 && (
            <div className="pt-1 text-[11px] text-slate-500 dark:text-slate-400">
              Least frequent:{' '}
              {column.least_frequent
                .map((item) => `${item.value} (${item.count})`)
                .join(', ')}
            </div>
          )}
        </div>
      )}

      {/* Expert Sample Values */}
      {operatingMode === 'expert' && column.sample_values.length > 0 && (
        <div className="mt-3 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
          Samples: {column.sample_values.slice(0, 3).join(' · ')}
        </div>
      )}
    </article>
  );
}

function StatMini({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-2">
      <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
      <div className="mt-0.5 truncate font-semibold text-slate-900 dark:text-white" title={value}>
        {value}
      </div>
    </div>
  );
}
