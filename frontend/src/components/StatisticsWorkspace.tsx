import {
  Calculator,
  CheckCircle2,
  FlaskConical,
  Play,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { runStatisticalAnalysis } from '../services/api';
import { AlertBanner, LoadingSkeletonPanel } from './ui';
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

  const loadSummary = useCallback(
    async (signal?: AbortSignal) => {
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
    },
    [datasetId]
  );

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
      setErrorMessage(err instanceof Error ? err.message : 'Unable to execute statistical test.');
    } finally {
      setTesting(false);
    }
  };

  if (loading && !statsData) {
    return (
      <LoadingSkeletonPanel label="Computing descriptive statistics and correlation matrices..." />
    );
  }

  const activeMatrix: CorrelationMatrixData | null =
    corrMethod === 'pearson'
      ? statsData?.pearson_matrix ?? null
      : statsData?.spearman_matrix ?? null;

  return (
    <div className="space-y-6">
      {errorMessage && <AlertBanner tone="error">{errorMessage}</AlertBanner>}

      {/* Descriptive Statistics */}
      <section className="dl-card rounded-2xl p-6">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-[#22D3EE]" />
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            Descriptive Statistics &amp; Percentiles
          </h3>
        </div>

        {!statsData || statsData.descriptive_stats.length === 0 ? (
          <p className="mt-3 text-xs text-[var(--text-secondary)]">
            No numerical columns available for descriptive statistics.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto rounded-xl border border-[var(--border-color)]">
            <table className="min-w-full divide-y divide-[var(--border-color)] text-left text-xs">
              <thead className="bg-[var(--bg-secondary)]">
                <tr>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">Column</th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">n</th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">Mean</th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">Median</th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">Mode</th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">Variance</th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">Std Dev</th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">Min</th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">P5</th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">Q1</th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">Q3</th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">P95</th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">Max</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {statsData.descriptive_stats.map((row) => (
                  <tr key={row.column} className="hover:bg-[var(--bg-elevated)]/50">
                    <td className="px-3 py-2 font-semibold text-[var(--text-primary)]">
                      {row.column}
                    </td>
                    <td className="px-3 py-2 text-[var(--text-secondary)]">
                      {row.count.toLocaleString()}
                    </td>
                    <td className="px-3 py-2 text-[#22D3EE]">{row.mean}</td>
                    <td className="px-3 py-2 text-[var(--text-primary)]">{row.median}</td>
                    <td className="px-3 py-2 text-[var(--text-secondary)]">{row.mode ?? '—'}</td>
                    <td className="px-3 py-2 text-[var(--text-secondary)]">{row.variance}</td>
                    <td className="px-3 py-2 text-[var(--text-secondary)]">{row.std}</td>
                    <td className="px-3 py-2 text-[var(--text-secondary)]">{row.min}</td>
                    <td className="px-3 py-2 text-[var(--text-secondary)]">{row.p5}</td>
                    <td className="px-3 py-2 text-[var(--text-secondary)]">{row.q1}</td>
                    <td className="px-3 py-2 text-[var(--text-secondary)]">{row.q3}</td>
                    <td className="px-3 py-2 text-[var(--text-secondary)]">{row.p95}</td>
                    <td className="px-3 py-2 text-[var(--text-secondary)]">{row.max}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Correlations */}
      {statsData && (statsData.pearson_matrix || statsData.top_correlations.length > 0) && (
        <section className="dl-card rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Relationship &amp; Correlation Analysis
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                Compare Pearson (linear) and Spearman (monotonic rank) correlation matrices.
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)]/70 p-0.5">
              <button
                type="button"
                onClick={() => setCorrMethod('pearson')}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-medium ${
                  corrMethod === 'pearson'
                    ? 'bg-[var(--bg-card)] text-[#22D3EE]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Pearson
              </button>
              <button
                type="button"
                onClick={() => setCorrMethod('spearman')}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-medium ${
                  corrMethod === 'spearman'
                    ? 'bg-[var(--bg-card)] text-[#8B5CF6]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Spearman
              </button>
            </div>
          </div>

          {activeMatrix && (
            <div className="mt-4 overflow-x-auto rounded-xl border border-[var(--border-color)]">
              <table className="min-w-full border-collapse text-center text-xs">
                <thead className="bg-[var(--bg-secondary)]">
                  <tr>
                    <th className="p-2.5 text-left font-semibold text-[var(--text-secondary)]">
                      Variable
                    </th>
                    {activeMatrix.columns.map((c) => (
                      <th key={c} className="p-2.5 font-semibold text-[var(--text-primary)]">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {activeMatrix.columns.map((rowCol, rIdx) => (
                    <tr key={rowCol}>
                      <th className="p-2.5 text-left font-semibold text-[var(--text-primary)]">
                        {rowCol}
                      </th>
                      {activeMatrix.matrix[rIdx].map((val, cIdx) => (
                        <td
                          key={`${rowCol}-${activeMatrix.columns[cIdx]}`}
                          className="p-2.5 font-mono text-[var(--text-primary)]"
                        >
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

      {/* Hypothesis Testing */}
      <section className="dl-card rounded-2xl p-6">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-5 w-5 text-[#8B5CF6]" />
          <h3 className="text-base font-semibold text-[var(--text-primary)]">
            Statistical Hypothesis Testing
          </h3>
        </div>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Select a test or pick an applicable suggestion below. Assumptions and p-values are checked
          automatically.
        </p>

        {statsData && statsData.recommended_tests.length > 0 && (
          <div className="mt-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)]">
              Applicable Tests for This Dataset
            </div>
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {statsData.recommended_tests.map((rec) => (
                <button
                  key={`${rec.test_type}-${rec.column_a}-${rec.column_b}`}
                  type="button"
                  disabled={testing}
                  onClick={() => void handleRunTest(rec)}
                  className="dl-surface rounded-xl p-3.5 text-left transition-colors hover:border-[#22D3EE]/60"
                >
                  <div className="text-xs font-semibold text-[#22D3EE]">{rec.title}</div>
                  <p className="mt-1 text-[11px] text-[var(--text-secondary)]">{rec.reason}</p>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[var(--border-color)] pt-5 sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
            <span>Statistical Test</span>
            <select
              value={testType}
              onChange={(e) => setTestType(e.target.value as StatTestType)}
              className="dl-input min-h-[40px] w-full rounded-xl px-2.5 text-xs"
            >
              {TEST_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
            <span>Column A</span>
            <select
              value={columnA}
              onChange={(e) => setColumnA(e.target.value)}
              className="dl-input min-h-[40px] w-full rounded-xl px-2.5 text-xs"
            >
              {columns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.semantic_type})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
            <span>Column B</span>
            <select
              value={columnB}
              onChange={(e) => setColumnB(e.target.value)}
              className="dl-input min-h-[40px] w-full rounded-xl px-2.5 text-xs"
            >
              {columns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.semantic_type})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
            <span>Significance (α)</span>
            <select
              value={alpha}
              onChange={(e) => setAlpha(Number(e.target.value))}
              className="dl-input min-h-[40px] w-full rounded-xl px-2.5 text-xs"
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
              className="dl-btn-primary inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{testing ? 'Running...' : 'Run Test'}</span>
            </button>
          </div>
        </div>

        {statsData?.test_result && (
          <div className="dl-surface mt-6 rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-base font-semibold text-[var(--text-primary)]">
                {statsData.test_result.test_name}
              </h4>
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold ${
                  statsData.test_result.significant
                    ? 'border-[#22C55E]/40 bg-[#22C55E]/12 text-[#4ADE80]'
                    : 'border-[var(--border-color)] bg-[var(--bg-card)] text-[var(--text-secondary)]'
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
              <div className="dl-card rounded-xl p-3">
                <div className="text-[var(--text-secondary)]">
                  {statsData.test_result.statistic_name}
                </div>
                <div className="mt-1 text-lg font-bold text-[var(--text-primary)]">
                  {statsData.test_result.statistic_value}
                </div>
              </div>
              <div className="dl-card rounded-xl p-3">
                <div className="text-[var(--text-secondary)]">p-value</div>
                <div className="mt-1 text-lg font-bold text-[#22D3EE]">
                  {statsData.test_result.p_value}
                </div>
              </div>
              <div className="dl-card rounded-xl p-3">
                <div className="text-[var(--text-secondary)]">Sample Summary</div>
                <div className="mt-1 font-medium text-[var(--text-primary)]">
                  {statsData.test_result.sample_summary}
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2 text-xs text-[var(--text-primary)]/90">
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
                <ul className="mt-1 list-disc pl-5 text-[var(--text-secondary)]">
                  {statsData.test_result.assumptions.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              </div>
            </div>

            {statsData.test_result.assumption_warnings.length > 0 && (
              <div className="mt-4">
                <AlertBanner tone="warning">
                  <div className="font-semibold">Assumption Warnings</div>
                  <ul className="mt-1 list-disc pl-4 text-xs">
                    {statsData.test_result.assumption_warnings.map((w) => (
                      <li key={w}>{w}</li>
                    ))}
                  </ul>
                </AlertBanner>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
