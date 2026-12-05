import {
  Activity,
  ArrowRight,
  BarChart3,
  BrainCircuit,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  HardDrive,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertBanner } from '../components/ui';
import type { DatasetListResponse } from '../types/dataset';
import type { HealthResponse } from '../types/health';
import type { NavSectionId, OperatingMode } from '../types/navigation';

interface OverviewPageProps {
  operatingMode: OperatingMode;
  health: HealthResponse | null;
  healthLoading: boolean;
  healthError: string | null;
  datasetList: DatasetListResponse | null;
  onNavigate: (section: NavSectionId) => void;
  onOpenDataset: (datasetId: string) => void;
}

export function OverviewPage({
  operatingMode,
  health,
  healthLoading,
  healthError,
  datasetList,
  onNavigate,
  onOpenDataset,
}: OverviewPageProps) {
  const totalDatasets = datasetList?.total_datasets ?? 0;
  const totalRows = datasetList?.total_rows_processed ?? 0;
  const recentDatasets = datasetList?.datasets.slice(0, 5) ?? [];
  const recentActivities = datasetList?.recent_activities.slice(0, 6) ?? [];

  const scoredDatasets =
    datasetList?.datasets.filter((d) => d.quality_score !== null && d.quality_score !== undefined) ??
    [];
  const avgQualityScore =
    scoredDatasets.length > 0
      ? (
          scoredDatasets.reduce((sum, d) => sum + (d.quality_score ?? 0), 0) /
          scoredDatasets.length
        ).toFixed(1)
      : '—';

  const summaryStats = [
    {
      label: 'Datasets Analyzed',
      value: totalDatasets.toLocaleString(),
      detail: totalDatasets > 0 ? 'Stored in SQLite metadata' : 'No datasets uploaded yet',
      icon: Database,
      accent: 'text-[#22D3EE] bg-[#22D3EE]/12 border-[#22D3EE]/25',
    },
    {
      label: 'Rows Processed',
      value: totalRows.toLocaleString(),
      detail: totalRows > 0 ? 'Across all uploaded datasets' : 'Calculated after upload',
      icon: FileSpreadsheet,
      accent: 'text-[#3B82F6] bg-[#3B82F6]/12 border-[#3B82F6]/25',
    },
    {
      label: 'Data Quality Score',
      value: avgQualityScore === '—' ? '—' : `${avgQualityScore} / 100`,
      detail:
        scoredDatasets.length > 0
          ? `Mean across ${scoredDatasets.length} dataset(s)`
          : 'Completeness, uniqueness & types',
      icon: ShieldCheck,
      accent: 'text-[#22C55E] bg-[#22C55E]/12 border-[#22C55E]/25',
    },
    {
      label: 'Reports Exported',
      value: (datasetList?.total_reports_exported ?? 0).toLocaleString(),
      detail: 'CSV, Excel, and PDF reports',
      icon: FileText,
      accent: 'text-[#8B5CF6] bg-[#8B5CF6]/12 border-[#8B5CF6]/25',
    },
  ];

  const quickActions: Array<{
    id: NavSectionId;
    title: string;
    description: string;
    icon: typeof Wrench;
    badgeClass: string;
  }> = [
    {
      id: 'cleaning',
      title: 'Data Cleaning',
      description: 'Inspect quality factors, preview fixes, and undo safely.',
      icon: Wrench,
      badgeClass: 'text-[#22D3EE] bg-[#22D3EE]/12 border-[#22D3EE]/25',
    },
    {
      id: 'visualizations',
      title: 'Visualizations & Stats',
      description: 'Explore interactive charts and hypothesis tests.',
      icon: BarChart3,
      badgeClass: 'text-[#3B82F6] bg-[#3B82F6]/12 border-[#3B82F6]/25',
    },
    {
      id: 'machine-learning',
      title: 'Machine Learning',
      description: 'Train and compare leakage-safe Scikit-learn models.',
      icon: BrainCircuit,
      badgeClass: 'text-[#8B5CF6] bg-[#8B5CF6]/12 border-[#8B5CF6]/25',
    },
    {
      id: 'reports',
      title: 'Reports & Export',
      description: 'Download cleaned datasets or executive PDF reports.',
      icon: FileText,
      badgeClass: 'text-[#22C55E] bg-[#22C55E]/12 border-[#22C55E]/25',
    },
  ];

  const chartData = recentDatasets.map((ds) => ({
    name: ds.name.length > 14 ? `${ds.name.slice(0, 12)}…` : ds.name,
    rows: ds.row_count,
    quality: ds.quality_score ?? 0,
  }));

  return (
    <div className="space-y-6">
      {/* Hero Welcome Banner */}
      <section className="dl-card relative overflow-hidden rounded-2xl p-6 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#22D3EE]/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-20 left-1/3 h-48 w-48 rounded-full bg-[#8B5CF6]/10 blur-3xl"
        />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#22D3EE]/30 bg-[#22D3EE]/10 px-3 py-1 text-xs font-medium text-[#22D3EE]">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Turn Raw Data Into Clear Insights</span>
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              Welcome to DataLens
            </h2>
            <p className="text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              Upload a CSV or Excel dataset to automatically profile schemas, score data quality,
              clean anomalies with undo history, visualize relationships, and build predictive
              models. Active workspace mode:{' '}
              <span
                className={`font-semibold ${
                  operatingMode === 'automatic' ? 'text-[#22D3EE]' : 'text-[#8B5CF6]'
                }`}
              >
                {operatingMode === 'automatic'
                  ? 'Automatic Mode (Guided)'
                  : 'Expert Mode (Full Control)'}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('new-analysis')}
              className="dl-btn-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm"
            >
              <FilePlus2 className="h-4 w-4" />
              <span>New Analysis</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="dl-btn-secondary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium"
            >
              <FileText className="h-4 w-4 text-[#8B5CF6]" />
              <span>Reports</span>
            </button>
          </div>
        </div>
      </section>

      {/* Real Workspace Summary Metrics */}
      <section
        aria-label="Workspace summary"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {summaryStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.label} className="dl-card rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                  {stat.label}
                </span>
                <span className={`rounded-xl border p-2 ${stat.accent}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-3 text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                {stat.value}
              </div>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{stat.detail}</p>
            </div>
          );
        })}
      </section>

      {/* Quick-Access Feature Cards */}
      <section aria-label="Analytics capabilities" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {quickActions.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onNavigate(card.id)}
              className="dl-card group flex flex-col justify-between rounded-2xl p-5 text-left transition-all hover:border-[#22D3EE]/50"
            >
              <div>
                <div className={`inline-flex rounded-xl border p-2.5 ${card.badgeClass}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-3.5 text-sm font-semibold text-[var(--text-primary)] group-hover:text-[#22D3EE]">
                  {card.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {card.description}
                </p>
              </div>
              <div className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#22D3EE]">
                <span>Open workspace</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>
          );
        })}
      </section>

      {/* Interactive Dataset Volume Chart or Empty State + System Readiness */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {recentDatasets.length > 0 ? (
          <section className="dl-card rounded-2xl p-6 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  Dataset Processing Overview
                </h3>
                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                  Row volume across your recently analyzed datasets
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('datasets')}
                className="text-xs font-medium text-[#22D3EE] hover:underline"
              >
                View all ({totalDatasets})
              </button>
            </div>

            <div className="mt-4 h-[230px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#26344D" opacity={0.7} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111A2E',
                      borderColor: '#26344D',
                      borderRadius: '12px',
                      color: '#F8FAFC',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="rows" name="Rows" fill="#22D3EE" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-5 border-t border-[var(--border-color)] pt-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
                Recently Analyzed Datasets
              </h4>
              <div className="mt-3 divide-y divide-[var(--border-color)]">
                {recentDatasets.map((ds) => (
                  <div
                    key={ds.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#22D3EE]" />
                        <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {ds.name}
                        </span>
                        <span className="rounded-md border border-[var(--border-color)] bg-[var(--bg-secondary)] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[var(--text-secondary)]">
                          {ds.file_format}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                        {ds.row_count.toLocaleString()} rows · {ds.column_count} columns
                        {ds.quality_score !== null && ds.quality_score !== undefined
                          ? ` · Quality: ${ds.quality_score}/100`
                          : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenDataset(ds.id)}
                      className="dl-btn-secondary inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium"
                    >
                      <span>Open Profile</span>
                      <ExternalLink className="h-3.5 w-3.5 text-[#22D3EE]" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </section>
        ) : (
          <section className="dl-card rounded-2xl border-dashed p-6 lg:col-span-2">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-base font-semibold text-[var(--text-primary)]">
                  Your analytics workspace is ready
                </h3>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Upload a CSV or Excel dataset to generate its automated profile and explore your
                  data.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('new-analysis')}
                className="dl-btn-primary inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-sm"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>Upload Dataset</span>
              </button>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {[
                {
                  title: '1. Upload & Profile',
                  desc: 'CSV, XLSX, and XLS ingestion with automatic encoding and semantic type classification.',
                  icon: FilePlus2,
                  color: 'text-[#22D3EE]',
                },
                {
                  title: '2. Quality & Cleaning',
                  desc: 'Inspect missingness, duplicates, and outliers with dry-run previews and undo history.',
                  icon: Wrench,
                  color: 'text-[#3B82F6]',
                },
                {
                  title: '3. Visualize & Model',
                  desc: 'Automatic charts, hypothesis testing, Scikit-learn modeling, and PDF export.',
                  icon: BarChart3,
                  color: 'text-[#8B5CF6]',
                },
              ].map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.title}
                    className="dl-surface rounded-xl p-4"
                  >
                    <Icon className={`h-5 w-5 ${step.color}`} />
                    <h4 className="mt-3 text-sm font-semibold text-[var(--text-primary)]">
                      {step.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {step.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Right Column: Recent Activity + System Readiness */}
        <div className="space-y-6">
          <section className="dl-card rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                System Readiness
              </h3>
              <Activity className="h-4 w-4 text-[#22D3EE]" />
            </div>

            {healthLoading && (
              <p className="mt-4 text-sm text-[var(--text-secondary)]">
                Checking FastAPI backend health...
              </p>
            )}

            {healthError && (
              <div className="mt-4">
                <AlertBanner tone="error">
                  <div className="font-semibold">Backend Unreachable</div>
                  <p className="mt-0.5 text-xs">{healthError}</p>
                </AlertBanner>
              </div>
            )}

            {health && !healthError && (
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-2">
                  <dt className="text-[var(--text-secondary)]">API Status</dt>
                  <dd className="inline-flex items-center gap-1.5 font-medium text-[#22C55E]">
                    <CheckCircle2 className="h-4 w-4" />
                    <span className="capitalize">{health.status}</span>
                  </dd>
                </div>
                <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-2">
                  <dt className="text-[var(--text-secondary)]">Engine Stage</dt>
                  <dd className="font-medium text-[var(--text-primary)]">
                    Active (Full Analytics Suite)
                  </dd>
                </div>
                <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-2">
                  <dt className="text-[var(--text-secondary)]">Metadata DB</dt>
                  <dd className="font-medium text-[var(--text-primary)]">
                    {health.database.engine}
                  </dd>
                </div>
                <div className="flex items-center justify-between">
                  <dt className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <HardDrive className="h-3.5 w-3.5" />
                    <span>Upload Limit</span>
                  </dt>
                  <dd className="font-medium text-[#22D3EE]">
                    {health.storage.max_upload_size_mb} MB
                  </dd>
                </div>
              </dl>
            )}
          </section>

          <section className="dl-card rounded-2xl p-6">
            <h3 className="text-base font-semibold text-[var(--text-primary)]">
              Recent Activity
            </h3>
            {recentActivities.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--text-secondary)]">
                Analytical activities will appear here once you upload or process a dataset.
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {recentActivities.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start gap-2.5 text-xs text-[var(--text-secondary)]"
                  >
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8B5CF6]" />
                    <span className="leading-relaxed text-[var(--text-primary)]/90">
                      {item.details}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
