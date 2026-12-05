import { Moon, RefreshCw, Shield, Sliders, Sun } from 'lucide-react';
import { AlertBanner } from '../components/ui';
import type { HealthResponse } from '../types/health';
import type { OperatingMode, ThemeMode } from '../types/navigation';

interface SettingsPageProps {
  theme: ThemeMode;
  onChangeTheme: (theme: ThemeMode) => void;
  operatingMode: OperatingMode;
  onChangeMode: (mode: OperatingMode) => void;
  health: HealthResponse | null;
  healthLoading: boolean;
  healthError: string | null;
  onRefreshHealth: () => void;
}

export function SettingsPage({
  theme,
  onChangeTheme,
  operatingMode,
  onChangeMode,
  health,
  healthLoading,
  healthError,
  onRefreshHealth,
}: SettingsPageProps) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold text-[var(--text-primary)]">Platform Settings</h2>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Configure your display theme, analytical operating mode, and inspect backend diagnostics.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Theme Setting */}
        <section className="dl-card rounded-2xl p-6">
          <div className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
            {theme === 'midnight' ? (
              <Moon className="h-5 w-5 text-[#22D3EE]" />
            ) : (
              <Sun className="h-5 w-5 text-[#F59E0B]" />
            )}
            <span>Interface Theme</span>
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Midnight Analytics is the primary DataLens theme; Daylight is available as an option.
          </p>

          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={() => onChangeTheme('midnight')}
              className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-colors ${
                theme === 'midnight'
                  ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]'
                  : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Moon className="h-4 w-4" />
              <span>Midnight</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTheme('light')}
              className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-medium transition-colors ${
                theme === 'light'
                  ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[#3B82F6]'
                  : 'border-[var(--border-color)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sun className="h-4 w-4" />
              <span>Light</span>
            </button>
          </div>
        </section>

        {/* Operating Mode Setting */}
        <section className="dl-card rounded-2xl p-6">
          <div className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
            <Sliders className="h-5 w-5 text-[#8B5CF6]" />
            <span>Operating Mode</span>
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Both modes run on the same deterministic analytics engine.
          </p>

          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              onClick={() => onChangeMode('automatic')}
              className={`w-full rounded-xl border p-3.5 text-left transition-colors ${
                operatingMode === 'automatic'
                  ? 'border-[#22D3EE] bg-[#22D3EE]/12'
                  : 'border-[var(--border-color)] bg-[var(--bg-secondary)] hover:border-[#22D3EE]/40'
              }`}
            >
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Automatic Mode (Beginner-Friendly)
              </div>
              <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Automatically profiles data, recommends cleaning steps, selects charts, and writes
                plain-language summaries.
              </div>
            </button>

            <button
              type="button"
              onClick={() => onChangeMode('expert')}
              className={`w-full rounded-xl border p-3.5 text-left transition-colors ${
                operatingMode === 'expert'
                  ? 'border-[#8B5CF6] bg-[#8B5CF6]/12'
                  : 'border-[var(--border-color)] bg-[var(--bg-secondary)] hover:border-[#8B5CF6]/40'
              }`}
            >
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                Expert Mode (Full Analytical Control)
              </div>
              <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Configure columns, imputation strategies, outlier thresholds, statistical tests,
                charts, and ML parameters.
              </div>
            </button>
          </div>
        </section>
      </div>

      {/* Backend Diagnostics & PWA */}
      <section className="dl-card rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-base font-semibold text-[var(--text-primary)]">
            <Shield className="h-5 w-5 text-[#22C55E]" />
            <span>Backend Service &amp; Storage Configuration</span>
          </div>
          <button
            type="button"
            onClick={onRefreshHealth}
            disabled={healthLoading}
            className="dl-btn-secondary inline-flex min-h-[38px] items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#22D3EE] ${healthLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Check</span>
          </button>
        </div>

        {healthError ? (
          <div className="mt-4">
            <AlertBanner tone="error">{healthError}</AlertBanner>
          </div>
        ) : health ? (
          <div className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div className="dl-surface rounded-xl p-3.5">
              <div className="text-xs text-[var(--text-secondary)]">Service Version</div>
              <div className="mt-1 font-semibold text-[var(--text-primary)]">
                {health.service} v{health.version}
              </div>
            </div>
            <div className="dl-surface rounded-xl p-3.5">
              <div className="text-xs text-[var(--text-secondary)]">Database Engine</div>
              <div className="mt-1 font-semibold text-[var(--text-primary)]">
                {health.database.engine}
              </div>
            </div>
            <div className="dl-surface rounded-xl p-3.5">
              <div className="text-xs text-[var(--text-secondary)]">Configured Upload Limit</div>
              <div className="mt-1 font-semibold text-[#22D3EE]">
                {health.storage.max_upload_size_mb} MB
              </div>
            </div>
            <div className="dl-surface rounded-xl p-3.5">
              <div className="text-xs text-[var(--text-secondary)]">Temporary Storage</div>
              <div className="mt-1 font-semibold text-[var(--text-primary)]">
                {health.storage.writable ? 'Writable (Private Local Dir)' : 'Not Writable'}
              </div>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-sm text-[var(--text-secondary)]">Loading diagnostics...</p>
        )}

        <div className="dl-surface mt-5 rounded-xl p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
          <div className="font-semibold text-[var(--text-primary)]">
            Progressive Web App (PWA) &amp; Processing Notice
          </div>
          <p className="mt-1">
            DataLens supports browser PWA installation on Windows, Android, and tablets for quick
            app-style launch. Analytical computation, file profiling, machine learning, and PDF
            generation execute in the Python FastAPI backend and require an active server
            connection.
          </p>
        </div>
      </section>
    </div>
  );
}
