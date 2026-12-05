import {
  AlertCircle,
  AlertTriangle,
  Calculator,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Play,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { runStatisticalAnalysis } from '../services/api';
import type {
  CorrelationMatrixData,
  RecommendedTestSpec,
  StatTestType,
  StatisticsResponse,
} from '../types/advanced';
import type { ColumnProfile } from '../types/dataset';

interface StatisticsWorkspaceProps {
  datasetId: string;
  columns: ColumnProfile[];
}

const TEST_TYPE_OPTIONS: Array<{ value: StatTestType; label: string }> = [
  { value: 'independent_ttest', label: 'Independent Samples t-test' },
  { value: 'paired_ttest', label: 'Paired Samples t-test' },
  { value: 'chi_square', label: 'Chi-Square Test of Independence' },
  { value: 'one_way_anova', label: 'One-Way ANOVA' },
];

export function StatisticsWorkspace({ datasetId, columns }: StatisticsWorkspaceProps) {
  const [statsData, setStatsData] = useState<StatisticsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [corrMethod, setCorrMethod] = useState<'pearson' | 'spearman'>('pearson');

  const [testType, setTestType] = useState<StatTestType>('independent_ttest');
  const [columnA, setColumnA] = useState<string>('');
  const [columnB, setColumnB] = useState<string>('');
  const [alpha, setAlpha] = useState<number>(0.05);

  useEffect(() => {
    if (columns.length > 0) {
      const firstNum = columns.find((c) => c.semantic_type === 'numerical')?.name ?? columns[0].name;
      const firstCat =
        columns.find((c) => c.semantic_type === 'categorical' || c.semantic_type === 'boolean')
          ?.name ?? columns[Math.min(1, columns.length - 1)].name;
      setColumnA(firstNum);
      setColumnB(firstCat);
    }
  }, [columns]);

  const loadSummary = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const resp = await runStatisticalAnalysis(datasetId, undefined, signal);
      setStatsData(resp);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to compute statistical summaries.'
      );
    } finally {
      setLoading(false);
    }
  }, [datasetId]);

  useEffect(() => {
    const controller = new AbortController();
    void loadSummary(controller.signal);
    return () => controller.abort();
  }, [loadSummary]);

  const handleRunTest = async (spec?: RecommendedTestSpec) => {
    setTesting(true);
    setErrorMessage(null);
    const payload = spec
      ? {
          test_type: spec.test_type,
          column_a: spec.column_a,
          column_b: spec.column_b,
          alpha,
        }
      : {
          test_type: testType,
          column_a: columnA,
          column_b: columnB,
          alpha,
        };

    if (spec) {
      setTestType(spec.test_type);
      setColumnA(spec.column_a);
      setColumnB(spec.column_b);
    }

    try {
      const resp = await runStatisticalAnalysis(datasetId, payload);
      setStatsData(resp);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to execute statistical test.'
      );
    } finally {
      setTesting(false);
    }
  };

  if (loading && !statsData) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-10 text-sm text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>Computing descriptive statistics and correlation matrices...</span>
      </div>
    );
  }

  const activeMatrix: CorrelationMatrixData | null =
    corrMethod === 'pearson'
      ? statsData?.pearson_matrix ?? null
      : statsData?.spearman_matrix ?? null;

  return (
    <div className="space-y-6">
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Descriptive Statistics & Percentiles Table */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Descriptive Statistics & Percentiles
          </h3>
        </div>

        {!statsData || statsData.descriptive_stats.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            No numerical columns available for descriptive statistics.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
            <table className="min-w-full divide-y divide-[var(--border-subtle)] text-left text-xs">
              <thead className="bg-[var(--bg-subtle)]">
                <tr>
                  <th className="px-3 py-2 font-semibold">Column</th>
                  <th className="px-3 py-2 font-semibold">n</th>
                  <th className="px-3 py-2 font-semibold">Mean</th>
                  <th className="px-3 py-2 font-semibold">Median</th>
                  <th className="px-3 py-2 font-semibold">Mode</th>
                  <th className="px-3 py-2 font-semibold">Variance</th>
                  <th className="px-3 py-2 font-semibold">Std Dev</th>
                  <th className="px-3 py-2 font-semibold">Min</th>
                  <th className="px-3 py-2 font-semibold">P5</th>
                  <th className="px-3 py-2 font-semibold">Q1</th>
                  <th className="px-3 py-2 font-semibold">Q3</th>
                  <th className="px-3 py-2 font-semibold">P95</th>
                  <th className="px-3 py-2 font-semibold">Max</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {statsData.descriptive_stats.map((row) => (
                  <tr key={row.column}>
                    <td className="px-3 py-2 font-semibold text-slate-900 dark:text-white">
                      {row.column}
                    </td>
                    <td className="px-3 py-2">{row.count.toLocaleString()}</td>
                    <td className="px-3 py-2">{row.mean}</td>
                    <td className="px-3 py-2">{row.median}</td>
                    <td className="px-3 py-2">{row.mode ?? '—'}</td>
                    <td className="px-3 py-2">{row.variance}</td>
                    <td className="px-3 py-2">{row.std}</td>
                    <td className="px-3 py-2">{row.min}</td>
                    <td className="px-3 py-2">{row.p5}</td>
                    <td className="px-3 py-2">{row.q1}</td>
                    <td className="px-3 py-2">{row.q3}</td>
                    <td className="px-3 py-2">{row.p95}</td>
                    <td className="px-3 py-2">{row.max}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Pearson & Spearman Correlation Analysis */}
      {statsData && (statsData.pearson_matrix || statsData.top_correlations.length > 0) && (
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Relationship & Correlation Analysis
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Compare Pearson (linear) and Spearman (monotonic rank) correlation matrices.
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
              <button
                type="button"
                onClick={() => setCorrMethod('pearson')}
                className={`min-h-[34px] rounded-md px-3 text-xs font-medium ${
                  corrMethod === 'pearson'
                    ? 'bg-[var(--bg-surface)] text-indigo-700 shadow-xs dark:text-indigo-300'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Pearson
              </button>
              <button
                type="button"
                onClick={() => setCorrMethod('spearman')}
                className={`min-h-[34px] rounded-md px-3 text-xs font-medium ${
                  corrMethod === 'spearman'
                    ? 'bg-[var(--bg-surface)] text-indigo-700 shadow-xs dark:text-indigo-300'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Spearman
              </button>
            </div>
          </div>

          {activeMatrix && (
            <div className="mt-4 overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
              <table className="min-w-full border-collapse text-center text-xs">
                <thead className="bg-[var(--bg-subtle)]">
                  <tr>
                    <th className="p-2 text-left font-semibold">Variable</th>
                    {activeMatrix.columns.map((c) => (
                      <th key={c} className="p-2 font-semibold">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {activeMatrix.columns.map((rowCol, rIdx) => (
                    <tr key={rowCol}>
                      <th className="p-2 text-left font-semibold">{rowCol}</th>
                      {activeMatrix.matrix[rIdx].map((val, cIdx) => (
                        <td key={`${rowCol}-${activeMatrix.columns[cIdx]}`} className="p-2 font-mono">
                          {val === null ? '—' : val.toFixed(3)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Hypothesis Testing Workspace */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-5 w-5 text-teal-600 dark:text-teal-400" />
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Statistical Hypothesis Testing
          </h3>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Select an appropriate test or choose a recommended test below. Assumptions and p-values are checked automatically.
        </p>

        {statsData && statsData.recommended_tests.length > 0 && (
          <div className="mt-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Applicable Tests for This Dataset
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {statsData.recommended_tests.map((rec) => (
                <button
                  key={`${rec.test_type}-${rec.column_a}-${rec.column_b}`}
                  type="button"
                  disabled={testing}
                  onClick={() => void handleRunTest(rec)}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3.5 text-left transition-colors hover:border-indigo-500"
                >
                  <div className="text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    {rec.title}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {rec.reason}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[var(--border-subtle)] pt-5 sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
            <span>Statistical Test</span>
            <select
              value={testType}
              onChange={(e) => setTestType(e.target.value as StatTestType)}
              className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs"
            >
              {TEST_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
            <span>Column A</span>
            <select
              value={columnA}
              onChange={(e) => setColumnA(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs"
            >
              {columns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.semantic_type})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
            <span>Column B</span>
            <select
              value={columnB}
              onChange={(e) => setColumnB(e.target.value)}
              className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs"
            >
              {columns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.semantic_type})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
            <span>Significance (α)</span>
            <select
              value={alpha}
              onChange={(e) => setAlpha(Number(e.target.value))}
              className="min-h-[40px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-xs"
            >
              <option value={0.01}>0.01 (Strict)</option>
              <option value={0.05}>0.05 (Standard)</option>
              <option value={0.1}>0.10 (Exploratory)</option>
            </select>
          </label>

          <div className="flex items-end">
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleRunTest()}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{testing ? 'Running...' : 'Run Test'}</span>
            </button>
          </div>
        </div>

        {statsData?.test_result && (
          <div className="mt-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-base font-semibold text-slate-900 dark:text-white">
                {statsData.test_result.test_name}
              </h4>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                  statsData.test_result.significant
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                    : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>
                  {statsData.test_result.significant
                    ? `Statistically Significant (p < ${statsData.test_result.alpha})`
                    : `Not Significant (p >= ${statsData.test_result.alpha})`}
                </span>
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
              <div className="rounded-lg bg-[var(--bg-surface)] p-3">
                <div className="text-slate-500">{statsData.test_result.statistic_name}</div>
                <div className="mt-1 text-lg font-bold text-slate-900 dark:text-white">
                  {statsData.test_result.statistic_value}
                </div>
              </div>
              <div className="rounded-lg bg-[var(--bg-surface)] p-3">
                <div className="text-slate-500">p-value</div>
                <div className="mt-1 text-lg font-bold text-indigo-700 dark:text-indigo-300">
                  {statsData.test_result.p_value}
                </div>
              </div>
              <div className="rounded-lg bg-[var(--bg-surface)] p-3">
                <div className="text-slate-500">Sample Summary</div>
                <div className="mt-1 font-medium text-slate-800 dark:text-slate-100">
                  {statsData.test_result.sample_summary}
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2 text-xs text-slate-700 dark:text-slate-200">
              <p>
                <strong>What it does:</strong> {statsData.test_result.what_it_does}
              </p>
              <p>
                <strong>When to use:</strong> {statsData.test_result.when_to_use}
              </p>
              <p>
                <strong>Interpretation:</strong> {statsData.test_result.interpretation}
              </p>
              <div>
                <strong>Assumptions:</strong>
                <ul className="mt-1 list-disc pl-5 text-slate-600 dark:text-slate-300">
                  {statsData.test_result.assumptions.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            </div>

            {statsData.test_result.assumption_warnings.length > 0 && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Assumption Warnings</span>
                </div>
                <ul className="mt-1 list-disc pl-5">
                  {statsData.test_result.assumption_warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
