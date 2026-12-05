import {
  Activity,
  ArrowRight,
  BarChart3,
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
  const recentDatasets = datasetList?.datasets.slice(0, 4) ?? [];
  const recentActivities = datasetList?.recent_activities.slice(0, 5) ?? [];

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
      detail:
        totalDatasets > 0
          ? 'Stored in local SQLite metadata'
          : 'No datasets uploaded yet',
      icon: Database,
    },
    {
      label: 'Rows Processed',
      value: totalRows.toLocaleString(),
      detail:
        totalRows > 0
          ? 'Across all uploaded datasets'
          : 'Calculated after dataset upload',
      icon: FileSpreadsheet,
    },
    {
      label: 'Data Quality Score',
      value: avgQualityScore === '—' ? '—' : `${avgQualityScore} / 100`,
      detail:
        scoredDatasets.length > 0
          ? `Average across ${scoredDatasets.length} dataset(s)`
          : 'Calculated from completeness, duplicates & types',
      icon: ShieldCheck,
    },
    {
      label: 'Reports Exported',
      value: (datasetList?.total_reports_exported ?? 0).toLocaleString(),
      detail: 'CSV, Excel, and PDF reports',
      icon: FileText,
    },
  ];

  const workflowSteps = [
    {
      title: '1. Upload & Profile',
      description: 'Upload CSV or Excel files with automatic encoding, schema, and type detection.',
      icon: FilePlus2,
    },
    {
      title: '2. Quality & Cleaning',
      description: 'Inspect missing values, duplicates, and outliers with undoable cleaning previews.',
      icon: Wrench,
    },
    {
      title: '3. Visualize & Explain',
      description: 'Explore automatically selected charts and deterministic plain-language insights.',
      icon: BarChart3,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="dl-card rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Turn Raw Data Into Clear Insights</span>
            </div>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              Welcome to DataLens
            </h2>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300 sm:text-base">
              Upload a CSV or Excel dataset to automatically profile columns, assess data quality,
              clean anomalies safely, explore visualizations, and generate transparent analytical reports.
              Currently running in{' '}
              <span className="font-medium text-indigo-700 dark:text-indigo-300">
                {operatingMode === 'automatic' ? 'Automatic Mode (Guided)' : 'Expert Mode (Full Control)'}
              </span>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('new-analysis')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
            >
              <FilePlus2 className="h-4 w-4" />
              <span>New Analysis</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <FileText className="h-4 w-4" />
              <span>Reports</span>
            </button>
            <a
              href="https://datalens-y9zm.onrender.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ExternalLink className="h-4 w-4" />
              <span>Live Application</span>
            </a>
          </div>
        </div>
      </section>

      {/* Real Workspace Summary Metrics */}
      <section aria-label="Workspace summary" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {summaryStats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div
              key={stat.label}
              className="dl-card rounded-2xl p-5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {stat.label}
                </span>
                <Icon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              </div>
              <div className="mt-3 text-2xl font-semibold text-slate-900 dark:text-white">
                {stat.value}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{stat.detail}</p>
            </div>
          );
        })}
      </section>

      {/* Main Content Grid: Recent Datasets / Getting Started + System Readiness */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {recentDatasets.length > 0 ? (
          <section className="dl-card rounded-2xl p-6 lg:col-span-2">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Recently Analyzed Datasets
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('datasets')}
                className="text-xs font-medium text-indigo-700 hover:underline dark:text-indigo-300"
              >
                View all ({totalDatasets})
              </button>
            </div>

            <div className="mt-4 divide-y divide-[var(--border-subtle)]">
              {recentDatasets.map((ds) => (
                <div
                  key={ds.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                      <span className="truncate text-sm font-medium text-slate-900 dark:text-white">
                        {ds.name}
                      </span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {ds.file_format}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {ds.row_count.toLocaleString()} rows · {ds.column_count} columns
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onOpenDataset(ds.id)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span>Open Profile</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {recentActivities.length > 0 && (
              <div className="mt-6 border-t border-[var(--border-subtle)] pt-4">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Recent Analytical Activity
                </h4>
                <ul className="mt-2.5 space-y-2">
                  {recentActivities.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"
                    >
                      <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span className="truncate">{item.details}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        ) : (
          <section className="dl-card rounded-2xl border-dashed p-6 lg:col-span-2">
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Your analytics workspace is ready
                </h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
                  Upload a CSV or Excel dataset to generate its automated profile and explore your data.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('new-analysis')}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>Upload Dataset</span>
              </button>
            </div>

            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {workflowSteps.map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.title}
                    className="rounded-lg bg-[var(--bg-subtle)] p-4"
                  >
                    <Icon className="h-5 w-5 text-teal-600 dark:text-teal-400" />
                    <h4 className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
                      {step.title}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {step.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Live Backend Health Panel */}
        <section className="dl-card rounded-2xl p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              System Readiness
            </h3>
            <Activity className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          </div>

          {healthLoading && (
            <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
              Checking FastAPI backend health...
            </p>
          )}

          {healthError && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              <div className="font-semibold">Backend Unreachable</div>
              <p className="mt-1">{healthError}</p>
            </div>
          )}

          {health && !healthError && (
            <dl className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <dt className="text-slate-500 dark:text-slate-400">API Status</dt>
                <dd className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  <span className="capitalize">{health.status}</span>
                </dd>
              </div>
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <dt className="text-slate-500 dark:text-slate-400">Engine Stage</dt>
                <dd className="font-medium text-slate-900 dark:text-white">Active (Full Analytics Suite)</dd>
              </div>
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2">
                <dt className="text-slate-500 dark:text-slate-400">Metadata DB</dt>
                <dd className="font-medium text-slate-900 dark:text-white">
                  {health.database.engine}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <HardDrive className="h-3.5 w-3.5" />
                  <span>Upload Limit</span>
                </dt>
                <dd className="font-medium text-slate-900 dark:text-white">
                  {health.storage.max_upload_size_mb} MB
                </dd>
              </div>
            </dl>
          )}
        </section>
      </div>
    </div>
  );
}
