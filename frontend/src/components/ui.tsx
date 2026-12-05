import { AlertCircle, CheckCircle2, Info, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function LoadingSkeletonPanel({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="dl-card rounded-2xl p-6" role="status" aria-live="polite">
      <div className="flex items-center gap-3 text-sm text-[var(--text-secondary)]">
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-[#22D3EE]" />
        <span>{label}</span>
      </div>
      <div className="mt-4 space-y-3 animate-pulse">
        <div className="h-4 w-1/3 rounded-lg bg-[#26344D]/70" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="h-20 rounded-xl bg-[#26344D]/50" />
          <div className="h-20 rounded-xl bg-[#26344D]/50" />
          <div className="h-20 rounded-xl bg-[#26344D]/50" />
        </div>
      </div>
    </div>
  );
}

export function AlertBanner({
  tone,
  children,
}: {
  tone: 'error' | 'success' | 'warning' | 'info';
  children: ReactNode;
}) {
  const styles: Record<'error' | 'success' | 'warning' | 'info', string> = {
    error: 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#FCA5A5]',
    success: 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#86EFAC]',
    warning: 'border-[#F59E0B]/40 bg-[#F59E0B]/10 text-[#FCD34D]',
    info: 'border-[#3B82F6]/40 bg-[#3B82F6]/10 text-[#93C5FD]',
  };
  const Icon = tone === 'success' ? CheckCircle2 : tone === 'info' ? Info : AlertCircle;

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs sm:text-sm ${styles[tone]}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function DatasetEmptyPrompt({
  icon: Icon,
  title,
  description,
  datasets,
  onSelectDataset,
  onStartNewAnalysis,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  datasets: Array<{ id: string; name: string; row_count: number; column_count: number }>;
  onSelectDataset: (id: string) => void;
  onStartNewAnalysis: () => void;
}) {
  return (
    <div className="dl-card mx-auto max-w-2xl rounded-2xl border-dashed p-8 text-center">
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#26344D] bg-[#111A2E] text-[#22D3EE]">
        <Icon className="h-6 w-6" />
      </div>
      <h2 className="mt-4 text-xl font-semibold text-[var(--text-primary)]">{title}</h2>
      <p className="mt-2 text-sm text-[var(--text-secondary)]">{description}</p>

      {datasets.length > 0 ? (
        <div className="mt-6 space-y-2 text-left">
          {datasets.map((ds) => (
            <button
              key={ds.id}
              type="button"
              onClick={() => onSelectDataset(ds.id)}
              className="dl-surface flex min-h-[48px] w-full items-center justify-between rounded-xl px-4 py-3 text-sm transition-colors hover:border-[#22D3EE]/60"
            >
              <span className="font-medium text-[var(--text-primary)]">{ds.name}</span>
              <span className="text-xs text-[var(--text-secondary)]">
                {ds.row_count.toLocaleString()} rows · {ds.column_count} cols
              </span>
            </button>
          ))}
        </div>
      ) : (
        <button
          type="button"
          onClick={onStartNewAnalysis}
          className="dl-btn-primary mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 py-2.5 text-sm"
        >
          <span>Upload Dataset</span>
        </button>
      )}
    </div>
  );
}
