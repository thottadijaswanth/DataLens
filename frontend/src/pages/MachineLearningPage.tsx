import {
  Award,
  BrainCircuit,
  Database,
  Loader2,
  Play,
  Sliders,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { AlertBanner, DatasetEmptyPrompt } from '../components/ui';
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
      <DatasetEmptyPrompt
        icon={Database}
        title="Select or Upload a Dataset for Machine Learning"
        description="Train and compare Scikit-learn classification and regression models with automated leakage prevention and cross-validation."
        datasets={datasets}
        onSelectDataset={(id) => void onSelectDataset(id)}
        onStartNewAnalysis={onStartNewAnalysis}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Configuration Card */}
      <section className="dl-card rounded-2xl p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <BrainCircuit className="h-5 w-5 text-[#8B5CF6]" />
              <h2 className="text-lg font-semibold text-[var(--text-primary)] sm:text-xl">
                Optional Predictive Modeling — {activeDataset.dataset.name}
              </h2>
            </div>
            <p className="mt-1 text-xs text-[var(--text-secondary)]">
              Uses leakage-safe Scikit-learn pipelines fit strictly on training splits. Identifier
              columns are excluded automatically.
            </p>
          </div>

          {datasets.length > 1 && (
            <select
              aria-label="Active dataset"
              value={activeDataset.dataset.id}
              onChange={(e) => void onSelectDataset(e.target.value)}
              className="dl-input min-h-[40px] rounded-xl px-3 text-xs font-medium"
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
          <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
            <span>Target Column to Predict</span>
            <select
              value={targetColumn}
              onChange={(e) => setTargetColumn(e.target.value)}
              className="dl-input min-h-[42px] w-full rounded-xl px-3 text-xs"
            >
              {candidateTargets.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.semantic_type})
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
            <span>Prediction Task</span>
            <select
              value={taskOverride}
              onChange={(e) => setTaskOverride(e.target.value as 'auto' | MLTaskType)}
              className="dl-input min-h-[42px] w-full rounded-xl px-3 text-xs"
            >
              <option value="auto">Auto-detect ({inferredTask})</option>
              <option value="classification">Classification</option>
              <option value="regression">Regression</option>
            </select>
          </label>

          <label className="space-y-1 text-xs font-medium text-[var(--text-secondary)]">
            <span>Test Holdout Split</span>
            <select
              value={testSize}
              onChange={(e) => setTestSize(Number(e.target.value))}
              className="dl-input min-h-[42px] w-full rounded-xl px-3 text-xs"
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
              className="dl-btn-primary inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2 text-xs disabled:opacity-60 sm:text-sm"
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

        {/* Expert Mode Configuration */}
        {operatingMode === 'expert' && (
          <div className="mt-5 space-y-4 border-t border-[var(--border-color)] pt-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#8B5CF6]">
              <Sliders className="h-4 w-4" />
              <span>Expert ML Configuration</span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="space-y-1 text-xs text-[var(--text-secondary)]">
                <span>Cross-Validation Folds</span>
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={cvFolds}
                  onChange={(e) => setCvFolds(Number(e.target.value))}
                  className="dl-input min-h-[38px] w-full rounded-xl px-3 text-xs"
                />
              </label>

              <label className="space-y-1 text-xs text-[var(--text-secondary)]">
                <span>Random Forest Trees (n_estimators)</span>
                <input
                  type="number"
                  min={10}
                  max={300}
                  step={10}
                  value={nEstimators}
                  onChange={(e) => setNEstimators(Number(e.target.value))}
                  className="dl-input min-h-[38px] w-full rounded-xl px-3 text-xs"
                />
              </label>

              <label className="space-y-1 text-xs text-[var(--text-secondary)]">
                <span>Max Tree Depth</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={maxDepth}
                  onChange={(e) => setMaxDepth(Number(e.target.value))}
                  className="dl-input min-h-[38px] w-full rounded-xl px-3 text-xs"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div>
                <div className="text-xs font-medium text-[var(--text-primary)]">
                  Models to Compare ({effectiveTask})
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {availableModels.map((m) => {
                    const checked = selectedModels.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className="dl-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          className="accent-[#22D3EE]"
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
                <div className="text-xs font-medium text-[var(--text-primary)]">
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
                          className="dl-surface inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs text-[var(--text-primary)]"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            className="accent-[#8B5CF6]"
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

      {errorMessage && <AlertBanner tone="error">{errorMessage}</AlertBanner>}

      {/* Results */}
      {mlResult && (
        <div className="space-y-6">
          {(mlResult.warnings.length > 0 || Object.keys(mlResult.excluded_features).length > 0) && (
            <AlertBanner tone="warning">
              <div className="font-semibold">Model Safeguards &amp; Data Notes</div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs">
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
            </AlertBanner>
          )}

          {/* Comparison Table */}
          <section className="dl-card rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Model Evaluation Comparison ({mlResult.task_type})
              </h3>
              <span className="text-xs text-[var(--text-secondary)]">
                Metrics computed strictly on unseen holdout test set
              </span>
            </div>

            <div className="mt-4 overflow-x-auto rounded-xl border border-[var(--border-color)]">
              <table className="min-w-full divide-y divide-[var(--border-color)] text-left text-xs">
                <thead className="bg-[var(--bg-secondary)]">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">Model</th>
                    {mlResult.task_type === 'classification' ? (
                      <>
                        <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                          Test Accuracy
                        </th>
                        <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                          Precision
                        </th>
                        <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                          Recall
                        </th>
                        <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                          F1-Score
                        </th>
                      </>
                    ) : (
                      <>
                        <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                          Test R²
                        </th>
                        <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                          MAE
                        </th>
                        <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                          RMSE
                        </th>
                        <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                          MSE
                        </th>
                      </>
                    )}
                    <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                      CV Mean ± Std
                    </th>
                    <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                      Train Score
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {mlResult.results.map((res) => {
                    const isBest = res.model_id === mlResult.best_model_id;
                    return (
                      <tr
                        key={res.model_id}
                        className={isBest ? 'bg-[#22D3EE]/8' : 'hover:bg-[var(--bg-elevated)]/40'}
                      >
                        <td className="px-3 py-2.5 font-semibold text-[var(--text-primary)]">
                          <div className="flex items-center gap-1.5">
                            {isBest && <Award className="h-4 w-4 text-[#22D3EE]" />}
                            <span>{res.model_name}</span>
                          </div>
                          {res.overfitting_warning && (
                            <div className="mt-0.5 text-[11px] font-normal text-[#F59E0B]">
                              {res.overfitting_warning}
                            </div>
                          )}
                        </td>
                        {mlResult.task_type === 'classification' ? (
                          <>
                            <td className="px-3 py-2.5 font-semibold text-[#22D3EE]">
                              {((res.metrics.accuracy ?? 0) * 100).toFixed(1)}%
                            </td>
                            <td className="px-3 py-2.5 text-[var(--text-primary)]">
                              {((res.metrics.precision ?? 0) * 100).toFixed(1)}%
                            </td>
                            <td className="px-3 py-2.5 text-[var(--text-primary)]">
                              {((res.metrics.recall ?? 0) * 100).toFixed(1)}%
                            </td>
                            <td className="px-3 py-2.5 text-[var(--text-primary)]">
                              {((res.metrics.f1_score ?? 0) * 100).toFixed(1)}%
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-3 py-2.5 font-semibold text-[#22D3EE]">
                              {res.metrics.r2?.toFixed(4)}
                            </td>
                            <td className="px-3 py-2.5 text-[var(--text-primary)]">
                              {res.metrics.mae?.toFixed(3)}
                            </td>
                            <td className="px-3 py-2.5 text-[var(--text-primary)]">
                              {res.metrics.rmse?.toFixed(3)}
                            </td>
                            <td className="px-3 py-2.5 text-[var(--text-primary)]">
                              {res.metrics.mse?.toFixed(3)}
                            </td>
                          </>
                        )}
                        <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                          {res.cv_mean !== null
                            ? `${res.cv_mean.toFixed(3)} ± ${(res.cv_std ?? 0).toFixed(3)}`
                            : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-[var(--text-secondary)]">
                          {res.train_score.toFixed(3)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-4">
              <AlertBanner tone="info">{mlResult.limitations_note}</AlertBanner>
            </div>
          </section>

          {/* Feature Importance & Confusion Matrix */}
          {mlResult.results[0] && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {mlResult.results[0].feature_importances.length > 0 && (
                <section className="dl-card rounded-2xl p-6">
                  <h3 className="text-base font-semibold text-[var(--text-primary)]">
                    Feature Importance ({mlResult.results[0].model_name})
                  </h3>
                  <div className="mt-4 space-y-2.5">
                    {mlResult.results[0].feature_importances.map((fi) => (
                      <div key={fi.feature} className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="truncate font-medium text-[var(--text-primary)]">
                            {fi.feature}
                          </span>
                          <span className="text-[#22D3EE]">
                            {(fi.importance * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-secondary)]">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#8B5CF6]"
                            style={{
                              width: `${Math.min(100, Math.max(2, fi.importance * 100))}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {mlResult.results[0].confusion_matrix && (
                <section className="dl-card rounded-2xl p-6">
                  <h3 className="text-base font-semibold text-[var(--text-primary)]">
                    Test Confusion Matrix ({mlResult.results[0].model_name})
                  </h3>
                  <div className="mt-4 overflow-x-auto">
                    <table className="min-w-full border-collapse text-center text-xs">
                      <thead>
                        <tr>
                          <th className="p-2 text-left text-[var(--text-secondary)]">
                            Actual \ Pred
                          </th>
                          {mlResult.results[0].confusion_matrix.labels.map((lbl) => (
                            <th key={lbl} className="p-2 font-semibold text-[var(--text-primary)]">
                              {lbl}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {mlResult.results[0].confusion_matrix.labels.map((rowLbl, rIdx) => (
                          <tr key={rowLbl}>
                            <th className="p-2 text-left font-semibold text-[var(--text-primary)]">
                              {rowLbl}
                            </th>
                            {mlResult.results[0].confusion_matrix!.matrix[rIdx].map(
                              (val, cIdx) => (
                                <td
                                  key={`${rowLbl}-${cIdx}`}
                                  className={`border border-[var(--border-color)] p-2.5 font-mono font-semibold ${
                                    rIdx === cIdx
                                      ? 'bg-[#22D3EE]/15 text-[#22D3EE]'
                                      : 'text-[var(--text-secondary)]'
                                  }`}
                                >
                                  {val}
                                </td>
                              )
                            )}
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
