import {
  Calendar,
  Hash,
  KeyRound,
  Search,
  Tag,
  ToggleLeft,
  Type,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { AlertBanner } from './ui';
import type { ColumnProfile, DatasetProfile, SemanticType } from '../types/dataset';
import type { OperatingMode } from '../types/navigation';

interface DatasetProfileViewProps {
  profile: DatasetProfile;
  operatingMode: OperatingMode;
}

const TYPE_BADGE_STYLES: Record<SemanticType, string> = {
  numerical: 'border-[#22D3EE]/35 bg-[#22D3EE]/12 text-[#22D3EE]',
  categorical: 'border-[#3B82F6]/35 bg-[#3B82F6]/12 text-[#60A5FA]',
  boolean: 'border-[#22C55E]/35 bg-[#22C55E]/12 text-[#4ADE80]',
  datetime: 'border-[#8B5CF6]/35 bg-[#8B5CF6]/12 text-[#A78BFA]',
  text: 'border-[var(--border-color)] bg-[var(--bg-secondary)] text-[var(--text-secondary)]',
  identifier: 'border-[#F59E0B]/35 bg-[#F59E0B]/12 text-[#FBBF24]',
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
    { label: 'Rows', value: overview.row_count.toLocaleString(), accent: 'text-[#22D3EE]' },
    { label: 'Columns', value: overview.column_count.toLocaleString(), accent: 'text-[#3B82F6]' },
    { label: 'Total Cells', value: overview.total_cells.toLocaleString(), accent: 'text-[#8B5CF6]' },
    { label: 'Memory Usage', value: overview.memory_formatted, accent: 'text-[#22C55E]' },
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
      {warnings.length > 0 && (
        <AlertBanner tone="warning">
          <div className="font-semibold">Ingestion &amp; Schema Notes</div>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        </AlertBanner>
      )}

      {/* Dataset Overview Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {overviewCards.map((card) => (
          <div key={card.label} className="dl-card rounded-2xl p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              {card.label}
            </div>
            <div className={`mt-2 text-2xl font-bold ${card.accent}`}>{card.value}</div>
          </div>
        ))}
      </div>

      {/* File Metadata & Column Type Breakdown */}
      <div className="dl-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              Detected Column Types
            </h3>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Format: <span className="uppercase text-[#22D3EE]">{overview.file_format}</span>
              {overview.encoding ? ` · Encoding: ${overview.encoding}` : ''}
              {overview.delimiter ? ` · Delimiter: ${overview.delimiter}` : ''}
              {overview.selected_sheet ? ` · Sheet: ${overview.selected_sheet}` : ''}
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-secondary)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter columns..."
              className="dl-input min-h-[38px] w-full rounded-xl pl-9 pr-3 text-xs placeholder:text-[var(--text-secondary)]/70"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedType('all')}
            className={`min-h-[34px] rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
              selectedType === 'all'
                ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]'
                : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
                    ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]'
                    : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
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
          <ColumnProfileCard key={col.name} column={col} operatingMode={operatingMode} />
        ))}
      </div>

      {filteredColumns.length === 0 && (
        <div className="dl-card rounded-2xl p-8 text-center text-sm text-[var(--text-secondary)]">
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
    <article className="dl-card rounded-2xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="truncate text-base font-semibold text-[var(--text-primary)]">
            {column.name}
          </h4>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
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
      <div className="dl-surface mt-4 grid grid-cols-3 gap-3 rounded-xl p-3 text-xs">
        <div>
          <div className="text-[var(--text-secondary)]">Non-Null</div>
          <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
            {column.non_null_count.toLocaleString()}
          </div>
        </div>
        <div>
          <div className="text-[var(--text-secondary)]">Missing</div>
          <div
            className={`mt-0.5 font-semibold ${
              column.missing_count > 0 ? 'text-[#F59E0B]' : 'text-[#22C55E]'
            }`}
          >
            {column.missing_count.toLocaleString()} ({column.missing_percentage}%)
          </div>
        </div>
        <div>
          <div className="text-[var(--text-secondary)]">Unique / Dupes</div>
          <div className="mt-0.5 font-semibold text-[var(--text-primary)]">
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
            <span className="font-medium text-[var(--text-primary)]">Top Values</span>
            {column.most_frequent && (
              <span className="text-[var(--text-secondary)]">
                Mode:{' '}
                <strong className="text-[var(--text-primary)]">
                  {column.most_frequent.value}
                </strong>{' '}
                ({column.most_frequent.percentage}%)
              </span>
            )}
          </div>

          <div className="space-y-1.5">
            {column.category_distribution.slice(0, 4).map((entry) => (
              <div key={entry.value} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="max-w-[70%] truncate text-[var(--text-primary)]">
                    {entry.value}
                  </span>
                  <span className="text-[var(--text-secondary)]">
                    {entry.count.toLocaleString()} ({entry.percentage}%)
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-secondary)]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#3B82F6]"
                    style={{ width: `${Math.min(100, Math.max(2, entry.percentage))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {operatingMode === 'expert' && column.least_frequent.length > 0 && (
            <div className="pt-1 text-[11px] text-[var(--text-secondary)]">
              Least frequent:{' '}
              {column.least_frequent.map((item) => `${item.value} (${item.count})`).join(', ')}
            </div>
          )}
        </div>
      )}

      {operatingMode === 'expert' && column.sample_values.length > 0 && (
        <div className="mt-3 border-t border-[var(--border-color)] pt-2.5 text-[11px] text-[var(--text-secondary)]">
          Samples: {column.sample_values.slice(0, 3).join(' · ')}
        </div>
      )}
    </article>
  );
}

function StatMini({ label, value }: { label: string; value: string }) {
  return (
    <div className="dl-surface rounded-xl px-2.5 py-2">
      <div className="text-[11px] text-[var(--text-secondary)]">{label}</div>
      <div
        className="mt-0.5 truncate font-semibold text-[var(--text-primary)]"
        title={value}
      >
        {value}
      </div>
    </div>
  );
}
