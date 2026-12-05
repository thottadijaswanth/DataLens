"""Scikit-learn machine learning pipelines with target-leakage safeguards."""

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    confusion_matrix,
    f1_score,
    mean_absolute_error,
    mean_squared_error,
    precision_score,
    r2_score,
    recall_score,
)
from sklearn.model_selection import KFold, StratifiedKFold, cross_val_score, train_test_split
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import LabelEncoder, OneHotEncoder, StandardScaler
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor

from app.analytics.ingestion import DatasetValidationError
from app.schemas.advanced import (
    ConfusionMatrixData,
    FeatureImportanceItem,
    MLModelId,
    MLModelResult,
    MLTaskType,
    MLTrainRequest,
    MLTrainResponse,
)
from app.schemas.dataset import DatasetProfile


DEFAULT_CLASSIFICATION_MODELS: list[MLModelId] = [
    "logistic_regression",
    "decision_tree_classifier",
    "random_forest_classifier",
    "knn_classifier",
]

DEFAULT_REGRESSION_MODELS: list[MLModelId] = [
    "linear_regression",
    "decision_tree_regressor",
    "random_forest_regressor",
]

MODEL_DISPLAY_NAMES: dict[MLModelId, str] = {
    "logistic_regression": "Logistic Regression",
    "decision_tree_classifier": "Decision Tree Classifier",
    "random_forest_classifier": "Random Forest Classifier",
    "knn_classifier": "K-Nearest Neighbors",
    "linear_regression": "Linear Regression",
    "decision_tree_regressor": "Decision Tree Regressor",
    "random_forest_regressor": "Random Forest Regressor",
}


def detect_target_task(df: pd.DataFrame, profile: DatasetProfile, target_col: str) -> MLTaskType:
    """Infer whether target column represents classification or regression."""
    col_meta = next((c for c in profile.columns if c.name == target_col), None)
    if col_meta is None:
        raise DatasetValidationError(f"Target column '{target_col}' was not found.")
    if col_meta.semantic_type in ("categorical", "boolean"):
        return "classification"
    if col_meta.semantic_type == "numerical":
        vals = pd.to_numeric(df[target_col], errors="coerce").dropna()
        is_int = len(vals) > 0 and bool((vals % 1 == 0).all())
        if is_int and vals.nunique() <= 8:
            return "classification"
        return "regression"
    raise DatasetValidationError(
        f"Column '{target_col}' has semantic type '{col_meta.semantic_type}', which is not suitable as a prediction target."
    )


def _select_features(
    profile: DatasetProfile,
    target_col: str,
    requested_features: list[str],
) -> tuple[list[str], list[str], dict[str, str]]:
    """Select usable numerical & categorical features while preventing ID/target leakage."""
    col_map = {c.name: c for c in profile.columns}
    excluded: dict[str, str] = {target_col: "Target variable"}

    candidates = requested_features if requested_features else [c.name for c in profile.columns if c.name != target_col]
    num_features: list[str] = []
    cat_features: list[str] = []

    for col_name in candidates:
        if col_name == target_col:
            continue
        meta = col_map.get(col_name)
        if meta is None:
            raise DatasetValidationError(f"Feature column '{col_name}' was not found.")
        if meta.semantic_type == "identifier":
            excluded[col_name] = "Excluded identifier column to prevent memorization/leakage"
            continue
        if meta.semantic_type == "text":
            excluded[col_name] = "Excluded unstructured free-text column"
            continue
        if meta.semantic_type == "datetime":
            excluded[col_name] = "Excluded raw datetime column (extract numeric features first if needed)"
            continue
        if meta.non_null_count == 0:
            excluded[col_name] = "Excluded all-null column"
            continue
        if meta.semantic_type == "numerical":
            num_features.append(col_name)
        elif meta.semantic_type in ("categorical", "boolean"):
            if meta.unique_count > 30:
                excluded[col_name] = f"Excluded high-cardinality category ({meta.unique_count} unique values)"
                continue
            cat_features.append(col_name)

    if not num_features and not cat_features:
        raise DatasetValidationError(
            "No usable numerical or categorical feature columns remain after excluding identifiers and text fields."
        )
    return num_features, cat_features, excluded


def _build_estimator(model_id: MLModelId, request: MLTrainRequest, n_train: int):
    if model_id == "logistic_regression":
        return LogisticRegression(max_iter=1000, random_state=42)
    if model_id == "decision_tree_classifier":
        return DecisionTreeClassifier(max_depth=request.max_depth, random_state=42)
    if model_id == "random_forest_classifier":
        return RandomForestClassifier(
            n_estimators=request.n_estimators,
            max_depth=request.max_depth,
            random_state=42,
            n_jobs=1,
        )
    if model_id == "knn_classifier":
        k = min(request.n_neighbors, max(1, n_train - 1))
        return KNeighborsClassifier(n_neighbors=k)
    if model_id == "linear_regression":
        return LinearRegression()
    if model_id == "decision_tree_regressor":
        return DecisionTreeRegressor(max_depth=request.max_depth, random_state=42)
    if model_id == "random_forest_regressor":
        return RandomForestRegressor(
            n_estimators=request.n_estimators,
            max_depth=request.max_depth,
            random_state=42,
            n_jobs=1,
        )
    raise DatasetValidationError(f"Unsupported ML model '{model_id}'.")


def _extract_feature_importances(
    pipeline: Pipeline,
    num_features: list[str],
    cat_features: list[str],
) -> list[FeatureImportanceItem]:
    estimator = pipeline.named_steps["model"]
    preprocessor: ColumnTransformer = pipeline.named_steps["preprocessor"]

    feature_names: list[str] = list(num_features)
    if cat_features:
        cat_pipe = preprocessor.named_transformers_["cat"]
        ohe: OneHotEncoder = cat_pipe.named_steps["encoder"]
        feature_names.extend(ohe.get_feature_names_out(cat_features).tolist())

    raw_scores: np.ndarray | None = None
    if hasattr(estimator, "feature_importances_"):
        raw_scores = np.asarray(estimator.feature_importances_, dtype=float)
    elif hasattr(estimator, "coef_"):
        coef = np.asarray(estimator.coef_, dtype=float)
        raw_scores = np.mean(np.abs(coef), axis=0) if coef.ndim > 1 else np.abs(coef)

    if raw_scores is None or len(raw_scores) != len(feature_names):
        return []

    total = float(np.sum(raw_scores))
    if total <= 0:
        return []

    items = [
        FeatureImportanceItem(
            feature=str(name),
            importance=round(float(score / total), 4),
        )
        for name, score in zip(feature_names, raw_scores)
    ]
    items.sort(key=lambda item: item.importance, reverse=True)
    return items[:12]


def train_and_evaluate_models(
    df: pd.DataFrame,
    profile: DatasetProfile,
    request: MLTrainRequest,
    *,
    dataset_id: str,
    dataset_name: str,
) -> MLTrainResponse:
    """Train selected classification or regression pipelines with strict leakage safeguards."""
    detected_task = detect_target_task(df, profile, request.target_column)
    task_type: MLTaskType = request.task_type or detected_task

    num_features, cat_features, excluded = _select_features(
        profile, request.target_column, request.feature_columns
    )
    all_features = num_features + cat_features

    # Drop rows with missing target (never impute prediction target)
    work_df = df[all_features + [request.target_column]].copy()
    work_df = work_df.dropna(subset=[request.target_column])
    for col in num_features:
        work_df[col] = pd.to_numeric(work_df[col], errors="coerce")
        work_df[col] = work_df[col].replace([np.inf, -np.inf], np.nan)
    for col in cat_features:
        work_df[col] = work_df[col].where(work_df[col].isna(), work_df[col].astype(str))

    if task_type == "regression":
        work_df[request.target_column] = pd.to_numeric(work_df[request.target_column], errors="coerce")
        work_df = work_df.replace([np.inf, -np.inf], np.nan).dropna(subset=[request.target_column])

    if len(work_df) < 12:
        raise DatasetValidationError(
            f"At least 12 complete-target rows are required for reliable train/test splitting (found {len(work_df)})."
        )

    X = work_df[all_features]
    warnings: list[str] = []

    if len(work_df) < 50:
        warnings.append(
            f"Small dataset ({len(work_df)} rows): model metrics on a small holdout set have higher variance."
        )

    label_encoder: LabelEncoder | None = None
    stratify_arg = None

    if task_type == "classification":
        y_raw = work_df[request.target_column].astype(str)
        class_counts = y_raw.value_counts()
        if len(class_counts) < 2:
            raise DatasetValidationError(
                "Classification requires at least 2 distinct target classes."
            )
        max_share = float(class_counts.iloc[0] / len(y_raw))
        if max_share >= 0.75:
            warnings.append(
                f"Class imbalance detected: '{class_counts.index[0]}' represents {max_share * 100:.1f}% of samples. "
                "Accuracy alone can be misleading—review Precision, Recall, F1-score, and the confusion matrix."
            )

        label_encoder = LabelEncoder()
        y = label_encoder.fit_transform(y_raw)
        min_class_cnt = int(class_counts.min())
        if min_class_cnt >= 2 and int(len(work_df) * request.test_size) >= len(class_counts):
            stratify_arg = y
        else:
            warnings.append(
                "Some target classes have very few samples; stratified splitting could not be enforced."
            )
    else:
        y = work_df[request.target_column].to_numpy(dtype=float)

    # Split BEFORE any preprocessing fit to prevent data leakage
    X_train, X_test, y_train, y_test = train_test_split(
        X,
        y,
        test_size=request.test_size,
        random_state=42,
        stratify=stratify_arg,
    )

    transformers: list[tuple[str, Any, list[str]]] = []
    if num_features:
        transformers.append(
            (
                "num",
                Pipeline([("imputer", SimpleImputer(strategy="median")), ("scaler", StandardScaler())]),
                num_features,
            )
        )
    if cat_features:
        transformers.append(
            (
                "cat",
                Pipeline(
                    [
                        ("imputer", SimpleImputer(strategy="most_frequent")),
                        ("encoder", OneHotEncoder(handle_unknown="ignore", sparse_output=False)),
                    ]
                ),
                cat_features,
            )
        )

    preprocessor = ColumnTransformer(transformers=transformers)

    default_models = (
        DEFAULT_CLASSIFICATION_MODELS if task_type == "classification" else DEFAULT_REGRESSION_MODELS
    )
    selected_models = request.models or default_models
    for m_id in selected_models:
        if m_id not in default_models:
            raise DatasetValidationError(
                f"Model '{m_id}' is incompatible with '{task_type}' task."
            )

    # Cross-validation folds capped safely
    cv_splitter = None
    cv_folds_used: int | None = None
    if task_type == "classification":
        min_train_class = int(pd.Series(y_train).value_counts().min())
        possible_folds = min(request.cv_folds, min_train_class, len(X_train))
        if possible_folds >= 2:
            cv_folds_used = possible_folds
            cv_splitter = StratifiedKFold(n_splits=possible_folds, shuffle=True, random_state=42)
    else:
        possible_folds = min(request.cv_folds, len(X_train))
        if possible_folds >= 2:
            cv_folds_used = possible_folds
            cv_splitter = KFold(n_splits=possible_folds, shuffle=True, random_state=42)

    results: list[MLModelResult] = []
    for model_id in selected_models:
        estimator = _build_estimator(model_id, request, len(X_train))
        pipeline = Pipeline([("preprocessor", preprocessor), ("model", estimator)])
        pipeline.fit(X_train, y_train)

        y_pred_test = pipeline.predict(X_test)
        y_pred_train = pipeline.predict(X_train)

        cv_mean: float | None = None
        cv_std: float | None = None
        scoring = "accuracy" if task_type == "classification" else "r2"
        if cv_splitter is not None:
            try:
                scores = cross_val_score(pipeline, X_train, y_train, cv=cv_splitter, scoring=scoring)
                cv_mean = round(float(np.mean(scores)), 4)
                cv_std = round(float(np.std(scores)), 4)
            except Exception:
                cv_mean = None
                cv_std = None

        overfit_warn: str | None = None
        conf_matrix: ConfusionMatrixData | None = None

        if task_type == "classification":
            train_sc = round(float(accuracy_score(y_train, y_pred_train)), 4)
            test_sc = round(float(accuracy_score(y_test, y_pred_test)), 4)
            prec = round(float(precision_score(y_test, y_pred_test, average="weighted", zero_division=0)), 4)
            rec = round(float(recall_score(y_test, y_pred_test, average="weighted", zero_division=0)), 4)
            f1 = round(float(f1_score(y_test, y_pred_test, average="weighted", zero_division=0)), 4)
            metrics = {
                "accuracy": test_sc,
                "precision": prec,
                "recall": rec,
                "f1_score": f1,
            }
            assert label_encoder is not None
            label_indices = list(range(len(label_encoder.classes_)))
            cm = confusion_matrix(y_test, y_pred_test, labels=label_indices)
            conf_matrix = ConfusionMatrixData(
                labels=[str(lbl) for lbl in label_encoder.classes_],
                matrix=[[int(cell) for cell in row] for row in cm.tolist()],
            )
            if train_sc - test_sc > 0.15:
                overfit_warn = (
                    f"Training accuracy ({train_sc:.2f}) is much higher than test accuracy ({test_sc:.2f}), suggesting potential overfitting."
                )
        else:
            train_sc = round(float(r2_score(y_train, y_pred_train)), 4)
            test_sc = round(float(r2_score(y_test, y_pred_test)), 4)
            mae = round(float(mean_absolute_error(y_test, y_pred_test)), 4)
            mse = round(float(mean_squared_error(y_test, y_pred_test)), 4)
            rmse = round(float(math.sqrt(mse)), 4)
            metrics = {
                "mae": mae,
                "mse": mse,
                "rmse": rmse,
                "r2": test_sc,
            }
            if train_sc - test_sc > 0.20:
                overfit_warn = (
                    f"Training R² ({train_sc:.2f}) substantially exceeds test R² ({test_sc:.2f}), indicating possible overfitting."
                )

        importances = _extract_feature_importances(pipeline, num_features, cat_features)
        results.append(
            MLModelResult(
                model_id=model_id,
                model_name=MODEL_DISPLAY_NAMES[model_id],
                task_type=task_type,
                train_score=train_sc,
                test_score=test_sc,
                cv_mean=cv_mean,
                cv_std=cv_std,
                metrics=metrics,
                confusion_matrix=conf_matrix,
                feature_importances=importances,
                overfitting_warning=overfit_warn,
            )
        )

    results.sort(key=lambda r: r.test_score, reverse=True)
    best_id = results[0].model_id if results else None

    return MLTrainResponse(
        dataset_id=dataset_id,
        dataset_name=dataset_name,
        target_column=request.target_column,
        task_type=task_type,
        detected_task_type=detected_task,
        features_used=all_features,
        excluded_features=excluded,
        train_rows=int(len(X_train)),
        test_rows=int(len(X_test)),
        cv_folds_used=cv_folds_used,
        warnings=warnings,
        limitations_note=(
            "Evaluation scores reflect performance on a random holdout split of this dataset only. "
            "High accuracy or R² does not guarantee real-world reliability, causal validity, or future generalization."
        ),
        best_model_id=best_id,
        results=results,
    )
