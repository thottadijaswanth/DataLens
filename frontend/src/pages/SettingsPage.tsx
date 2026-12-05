import { Moon, RefreshCw, Shield, Sliders, Sun } from 'lucide-react';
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
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Platform Settings</h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Configure your display theme, analytical operating mode, and inspect backend diagnostics.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Theme Setting */}
        <section className="dl-card rounded-2xl p-6">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            {theme === 'light' ? (
              <Sun className="h-5 w-5 text-amber-500" />
            ) : (
              <Moon className="h-5 w-5 text-indigo-400" />
            )}
            <span>Interface Theme</span>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Light theme is the primary DataLens appearance; dark theme is available as an option.
          </p>

          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={() => onChangeTheme('light')}
              className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                theme === 'light'
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                  : 'border-[var(--border-subtle)] text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Sun className="h-4 w-4" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTheme('dark')}
              className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors ${
                theme === 'dark'
                  ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-200'
                  : 'border-[var(--border-subtle)] text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Moon className="h-4 w-4" />
              <span>Dark</span>
            </button>
          </div>
        </section>

        {/* Operating Mode Setting */}
        <section className="dl-card rounded-2xl p-6">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <Sliders className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            <span>Operating Mode</span>
          </div>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            Both modes run on the same deterministic analytics engine.
          </p>

          <div className="mt-4 space-y-2.5">
            <button
              type="button"
              onClick={() => onChangeMode('automatic')}
              className={`w-full rounded-lg border p-3.5 text-left transition-colors ${
                operatingMode === 'automatic'
                  ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50'
                  : 'border-[var(--border-subtle)] hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Automatic Mode (Beginner-Friendly)
              </div>
              <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Automatically profiles data, recommends cleaning steps, selects charts, and writes plain-language insights.
              </div>
            </button>

            <button
              type="button"
              onClick={() => onChangeMode('expert')}
              className={`w-full rounded-lg border p-3.5 text-left transition-colors ${
                operatingMode === 'expert'
                  ? 'border-indigo-600 bg-indigo-50 dark:bg-indigo-950/50'
                  : 'border-[var(--border-subtle)] hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Expert Mode (Full Analytical Control)
              </div>
              <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Configure columns, imputation strategies, outlier thresholds, statistical tests, charts, and ML parameters.
              </div>
            </button>
          </div>
        </section>
      </div>

      {/* Backend Diagnostics & Privacy */}
      <section className="dl-card rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-white">
            <Shield className="h-5 w-5 text-teal-600 dark:text-teal-400" />
            <span>Backend Service & Privacy Configuration</span>
          </div>
          <button
            type="button"
            onClick={onRefreshHealth}
            disabled={healthLoading}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${healthLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Check</span>
          </button>
        </div>

        {healthError ? (
          <p className="mt-4 text-sm text-red-600 dark:text-red-400">{healthError}</p>
        ) : health ? (
          <div className="mt-4 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg bg-[var(--bg-subtle)] p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Service Version</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                {health.service} v{health.version}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-subtle)] p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Database Engine</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                {health.database.engine}
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-subtle)] p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Configured Upload Limit</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                {health.storage.max_upload_size_mb} MB
              </div>
            </div>
            <div className="rounded-lg bg-[var(--bg-subtle)] p-3.5">
              <div className="text-xs text-slate-500 dark:text-slate-400">Temporary Storage</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-white">
                {health.storage.writable ? 'Writable (Private Local Dir)' : 'Not Writable'}
              </div>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Loading diagnostics...</p>
        )}

        <div className="mt-5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 p-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          <div className="font-semibold text-slate-900 dark:text-white">
            Progressive Web App (PWA) &amp; Processing Notice
          </div>
          <p className="mt-1">
            DataLens supports browser PWA installation on Windows, Android, and tablets for quick
            app-style launch. Analytical computation, file profiling, machine learning, and PDF
            generation execute in the Python FastAPI backend and require an active server connection.
          </p>
        </div>
      </section>
    </div>
  );
}
