import {
  AlertCircle,
  AlertTriangle,
  Award,
  BrainCircuit,
  Database,
  FilePlus2,
  Info,
  Loader2,
  Play,
  Sliders,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { fetchLatestMLResult, trainMLModels } from '../services/api';
import type { MLModelId, MLTaskType, MLTrainResponse } from '../types/advanced';
import type { DatasetDetailResponse, DatasetSummary } from '../types/dataset';
import type { OperatingMode } from '../types/navigation';

interface MachineLearningPageProps {
  activeDataset: DatasetDetailResponse | null;
  datasets: DatasetSummary[];
  operatingMode: OperatingMode;
  onSelectDataset: (datasetId: string) => Promise<void>;
  onStartNewAnalysis: () => void;
}

const CLASSIFICATION_MODELS: Array<{ id: MLModelId; label: string }> = [
  { id: 'logistic_regression', label: 'Logistic Regression' },
  { id: 'decision_tree_classifier', label: 'Decision Tree Classifier' },
  { id: 'random_forest_classifier', label: 'Random Forest Classifier' },
  { id: 'knn_classifier', label: 'K-Nearest Neighbors' },
];

const REGRESSION_MODELS: Array<{ id: MLModelId; label: string }> = [
  { id: 'linear_regression', label: 'Linear Regression' },
  { id: 'decision_tree_regressor', label: 'Decision Tree Regressor' },
  { id: 'random_forest_regressor', label: 'Random Forest Regressor' },
];

export function MachineLearningPage({
  activeDataset,
  datasets,
  operatingMode,
  onSelectDataset,
  onStartNewAnalysis,
}: MachineLearningPageProps) {
  const [targetColumn, setTargetColumn] = useState<string>('');
  const [taskOverride, setTaskOverride] = useState<'auto' | MLTaskType>('auto');
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>([]);
  const [selectedModels, setSelectedModels] = useState<MLModelId[]>([]);
  const [testSize, setTestSize] = useState<number>(0.2);
  const [cvFolds, setCvFolds] = useState<number>(5);
  const [nEstimators, setNEstimators] = useState<number>(100);
  const [maxDepth, setMaxDepth] = useState<number>(10);

  const [training, setTraining] = useState(false);
  const [mlResult, setMlResult] = useState<MLTrainResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const datasetId = activeDataset?.dataset.id ?? null;
  const columns = activeDataset?.profile.columns ?? [];
  const candidateTargets = columns.filter(
    (c) =>
      c.semantic_type === 'numerical' ||
      c.semantic_type === 'categorical' ||
      c.semantic_type === 'boolean'
  );

  useEffect(() => {
    if (candidateTargets.length > 0 && !candidateTargets.some((c) => c.name === targetColumn)) {
      const lastTarget = candidateTargets[candidateTargets.length - 1];
      setTargetColumn(lastTarget.name);
    }
  }, [candidateTargets, targetColumn]);

  useEffect(() => {
    if (!datasetId) {
      setMlResult(null);
      return;
    }
    const controller = new AbortController();
    fetchLatestMLResult(datasetId, controller.signal)
      .then((res) => setMlResult(res))
      .catch(() => {});
    return () => controller.abort();
  }, [datasetId]);

  const targetMeta = columns.find((c) => c.name === targetColumn);
  const inferredTask: MLTaskType =
    targetMeta?.semantic_type === 'categorical' || targetMeta?.semantic_type === 'boolean'
      ? 'classification'
      : targetMeta && targetMeta.unique_count <= 8 && targetMeta.raw_dtype.includes('int')
        ? 'classification'
        : 'regression';

  const effectiveTask: MLTaskType = taskOverride === 'auto' ? inferredTask : taskOverride;
  const availableModels =
    effectiveTask === 'classification' ? CLASSIFICATION_MODELS : REGRESSION_MODELS;

  useEffect(() => {
    setSelectedModels(availableModels.map((m) => m.id));
  }, [effectiveTask]);

  useEffect(() => {
    const usable = columns
      .filter(
        (c) =>
          c.name !== targetColumn &&
          (c.semantic_type === 'numerical' ||
            c.semantic_type === 'categorical' ||
            c.semantic_type === 'boolean')
      )
      .map((c) => c.name);
    setSelectedFeatures(usable);
  }, [targetColumn, columns]);

  const handleTrain = async () => {
    if (!datasetId || !targetColumn) return;
    setTraining(true);
    setErrorMessage(null);
    try {
      const response = await trainMLModels(datasetId, {
        target_column: targetColumn,
        task_type: taskOverride === 'auto' ? null : taskOverride,
        feature_columns: operatingMode === 'expert' ? selectedFeatures : [],
        models: operatingMode === 'expert' ? selectedModels : [],
        test_size: testSize,
        cv_folds: cvFolds,
        n_estimators: nEstimators,
        max_depth: maxDepth,
      });
      setMlResult(response);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Model training failed.');
    } finally {
      setTraining(false);
    }
  };

  if (!activeDataset) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-dashed border-slate-300 bg-[var(--bg-surface)] p-8 text-center dark:border-slate-700">
        <Database className="mx-auto h-10 w-10 text-indigo-600 dark:text-indigo-400" />
        <h2 className="mt-4 text-xl font-semibold text-slate-900 dark:text-white">
          Select or Upload a Dataset for Machine Learning
        </h2>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
          Train and compare Scikit-learn classification and regression models with automated
          leakage prevention and cross-validation.
        </p>

        {datasets.length > 0 ? (
          <div className="mt-6 space-y-2 text-left">
            {datasets.map((ds) => (
              <button
                key={ds.id}
                type="button"
                onClick={() => void onSelectDataset(ds.id)}
                className="flex min-h-[48px] w-full items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-4 py-3 text-sm hover:border-indigo-500"
              >
                <span className="font-medium text-slate-900 dark:text-white">{ds.name}</span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {ds.row_count.toLocaleString()} rows · {ds.column_count} cols
                </span>
              </button>
            ))}
          </div>
        ) : (
          <button
            type="button"
            onClick={onStartNewAnalysis}
            className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700"
          >
            <FilePlus2 className="h-4 w-4" />
            <span>Upload Dataset</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Configuration Card */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <BrainCircuit className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white sm:text-xl">
                Optional Predictive Modeling — {activeDataset.dataset.name}
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Uses leakage-safe Scikit-learn pipelines fit strictly on training splits. Identifier
              columns are excluded automatically.
            </p>
          </div>

          {datasets.length > 1 && (
            <select
              aria-label="Active dataset"
              value={activeDataset.dataset.id}
              onChange={(e) => void onSelectDataset(e.target.value)}
              className="min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium"
            >
              {datasets.map((ds) => (
                <option key={ds.id} value={ds.id}>
                  {ds.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
            <span>Target Column to Predict</span>
            <select
              value={targetColumn}
              onChange={(e) => setTargetColumn(e.target.value)}
              className="min-h-[42px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs"
            >
              {candidateTargets.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.semantic_type})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
            <span>Prediction Task</span>
            <select
              value={taskOverride}
              onChange={(e) => setTaskOverride(e.target.value as 'auto' | MLTaskType)}
              className="min-h-[42px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs"
            >
              <option value="auto">Auto-detect ({inferredTask})</option>
              <option value="classification">Classification</option>
              <option value="regression">Regression</option>
            </select>
          </label>

          <label className="space-y-1 text-xs font-medium text-slate-700 dark:text-slate-200">
            <span>Test Holdout Split</span>
            <select
              value={testSize}
              onChange={(e) => setTestSize(Number(e.target.value))}
              className="min-h-[42px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs"
            >
              <option value={0.15}>15% Test / 85% Train</option>
              <option value={0.2}>20% Test / 80% Train</option>
              <option value={0.25}>25% Test / 75% Train</option>
              <option value={0.3}>30% Test / 70% Train</option>
            </select>
          </label>

          <div className="flex items-end">
            <button
              type="button"
              disabled={training || !targetColumn}
              onClick={() => void handleTrain()}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:opacity-60 sm:text-sm"
            >
              {training ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              <span>{training ? 'Training Models...' : 'Train & Compare Models'}</span>
            </button>
          </div>
        </div>

        {/* Expert Mode Hyperparameters & Model/Feature Selection */}
        {operatingMode === 'expert' && (
          <div className="mt-5 space-y-4 border-t border-[var(--border-subtle)] pt-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
              <Sliders className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <span>Expert ML Configuration</span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                <span>Cross-Validation Folds</span>
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={cvFolds}
                  onChange={(e) => setCvFolds(Number(e.target.value))}
                  className="min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs"
                />
              </label>

              <label className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                <span>Random Forest Trees (n_estimators)</span>
                <input
                  type="number"
                  min={10}
                  max={300}
                  step={10}
                  value={nEstimators}
                  onChange={(e) => setNEstimators(Number(e.target.value))}
                  className="min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs"
                />
              </label>

              <label className="space-y-1 text-xs text-slate-600 dark:text-slate-300">
                <span>Max Tree Depth</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={maxDepth}
                  onChange={(e) => setMaxDepth(Number(e.target.value))}
                  className="min-h-[38px] w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 text-xs"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Models to Compare ({effectiveTask})
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {availableModels.map((m) => {
                    const checked = selectedModels.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedModels((prev) =>
                              checked ? prev.filter((id) => id !== m.id) : [...prev, m.id]
                            )
                          }
                        />
                        <span>{m.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                  Input Features
                </div>
                <div className="mt-2 flex max-h-28 flex-wrap gap-2 overflow-y-auto">
                  {columns
                    .filter((c) => c.name !== targetColumn && c.semantic_type !== 'identifier')
                    .map((col) => {
                      const checked = selectedFeatures.includes(col.name);
                      return (
                        <label
                          key={col.name}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-xs"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedFeatures((prev) =>
                                checked
                                  ? prev.filter((f) => f !== col.name)
                                  : [...prev, col.name]
                              )
                            }
                          />
                          <span>{col.name}</span>
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Training Results */}
      {mlResult && (
        <div className="space-y-6">
          {/* Warnings & Safeguards */}
          {(mlResult.warnings.length > 0 || Object.keys(mlResult.excluded_features).length > 0) && (
            <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Model Safeguards & Data Notes</span>
              </div>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {mlResult.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
                <li>
                  <strong>Split:</strong> {mlResult.train_rows} training rows / {mlResult.test_rows}{' '}
                  test rows
                  {mlResult.cv_folds_used ? ` · ${mlResult.cv_folds_used}-fold cross-validation` : ''}
                </li>
                <li>
                  <strong>Features used ({mlResult.features_used.length}):</strong>{' '}
                  {mlResult.features_used.join(', ')}
                </li>
              </ul>
            </section>
          )}

          {/* Model Comparison Table */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Model Evaluation Comparison ({mlResult.task_type})
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Metrics computed strictly on unseen holdout test set
              </span>
            </div>

            <div className="mt-4 overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
              <table className="min-w-full divide-y divide-[var(--border-subtle)] text-left text-xs">
                <thead className="bg-[var(--bg-subtle)]">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Model</th>
                    {mlResult.task_type === 'classification' ? (
                      <>
                        <th className="px-3 py-2.5 font-semibold">Test Accuracy</th>
                        <th className="px-3 py-2.5 font-semibold">Precision</th>
                        <th className="px-3 py-2.5 font-semibold">Recall</th>
                        <th className="px-3 py-2.5 font-semibold">F1-Score</th>
                      </>
                    ) : (
                      <>
                        <th className="px-3 py-2.5 font-semibold">Test R²</th>
                        <th className="px-3 py-2.5 font-semibold">MAE</th>
                        <th className="px-3 py-2.5 font-semibold">RMSE</th>
                        <th className="px-3 py-2.5 font-semibold">MSE</th>
                      </>
                    )}
                    <th className="px-3 py-2.5 font-semibold">CV Mean ± Std</th>
                    <th className="px-3 py-2.5 font-semibold">Train Score</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {mlResult.results.map((res) => {
                    const isBest = res.model_id === mlResult.best_model_id;
                    return (
                      <tr
                        key={res.model_id}
                        className={isBest ? 'bg-indigo-50/40 dark:bg-indigo-950/20' : ''}
                      >
                        <td className="px-3 py-2.5 font-semibold text-slate-900 dark:text-white">
                          <div className="flex items-center gap-1.5">
                            {isBest && <Award className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />}
                            <span>{res.model_name}</span>
                          </div>
                          {res.overfitting_warning && (
                            <div className="mt-0.5 text-[11px] font-normal text-amber-700 dark:text-amber-300">
                              {res.overfitting_warning}
                            </div>
                          )}
                        </td>
                        {mlResult.task_type === 'classification' ? (
                          <>
                            <td className="px-3 py-2.5 font-semibold text-indigo-700 dark:text-indigo-300">
                              {((res.metrics.accuracy ?? 0) * 100).toFixed(1)}%
                            </td>
                            <td className="px-3 py-2.5">
                              {((res.metrics.precision ?? 0) * 100).toFixed(1)}%
                            </td>
                            <td className="px-3 py-2.5">
                              {((res.metrics.recall ?? 0) * 100).toFixed(1)}%
                            </td>
                            <td className="px-3 py-2.5">
                              {((res.metrics.f1_score ?? 0) * 100).toFixed(1)}%
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-3 py-2.5 font-semibold text-indigo-700 dark:text-indigo-300">
                              {res.metrics.r2?.toFixed(4)}
                            </td>
                            <td className="px-3 py-2.5">{res.metrics.mae?.toFixed(3)}</td>
                            <td className="px-3 py-2.5">{res.metrics.rmse?.toFixed(3)}</td>
                            <td className="px-3 py-2.5">{res.metrics.mse?.toFixed(3)}</td>
                          </>
                        )}
                        <td className="px-3 py-2.5">
                          {res.cv_mean !== null
                            ? `${res.cv_mean.toFixed(3)} ± ${(res.cv_std ?? 0).toFixed(3)}`
                            : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-slate-500">{res.train_score.toFixed(3)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex items-start gap-2 rounded-lg bg-blue-50 p-3 text-xs text-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
              <Info className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{mlResult.limitations_note}</span>
            </div>
          </section>

          {/* Best Model Details: Feature Importance & Confusion Matrix */}
          {mlResult.results[0] && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {mlResult.results[0].feature_importances.length > 0 && (
                <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Feature Importance ({mlResult.results[0].model_name})
                  </h3>
                  <div className="mt-4 space-y-2.5">
                    {mlResult.results[0].feature_importances.map((fi) => (
                      <div key={fi.feature} className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                            {fi.feature}
                          </span>
                          <span className="text-slate-500">{(fi.importance * 100).toFixed(1)}%</span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className="h-full rounded-full bg-teal-600 dark:bg-teal-400"
                            style={{ width: `${Math.min(100, Math.max(2, fi.importance * 100))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {mlResult.results[0].confusion_matrix && (
                <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                    Test Confusion Matrix ({mlResult.results[0].model_name})
                  </h3>
                  <div className="mt-4 overflow-x-auto">
                    <table className="min-w-full border-collapse text-center text-xs">
                      <thead>
                        <tr>
                          <th className="p-2 text-left text-slate-500">Actual \ Pred</th>
                          {mlResult.results[0].confusion_matrix.labels.map((lbl) => (
                            <th key={lbl} className="p-2 font-semibold">
                              {lbl}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {mlResult.results[0].confusion_matrix.labels.map((rowLbl, rIdx) => (
                          <tr key={rowLbl}>
                            <th className="p-2 text-left font-semibold">{rowLbl}</th>
                            {mlResult.results[0].confusion_matrix!.matrix[rIdx].map((val, cIdx) => (
                              <td
                                key={`${rowLbl}-${cIdx}`}
                                className={`border border-[var(--border-subtle)] p-2.5 font-mono font-semibold ${
                                  rIdx === cIdx
                                    ? 'bg-indigo-50 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200'
                                    : ''
                                }`}
                              >
                                {val}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
