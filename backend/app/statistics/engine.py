"""Descriptive statistics, correlation analysis, and assumption-checked hypothesis tests."""

from __future__ import annotations

import math
from typing import Any

import numpy as np
import pandas as pd
from scipy import stats as scipy_stats

from app.analytics.ingestion import DatasetValidationError
from app.schemas.advanced import (
    CorrelationMatrixData,
    CorrelationPair,
    DescriptiveStatsSummary,
    RecommendedTestSpec,
    StatisticalTestResult,
    StatisticsRequest,
    StatisticsResponse,
)
from app.schemas.dataset import DatasetProfile


def _finite_numeric(df: pd.DataFrame, col: str) -> pd.Series:
    num = pd.to_numeric(df[col], errors="coerce")
    return num.where(np.isfinite(num))


def _r(val: float, digits: int = 4) -> float:
    return round(float(val), digits)


def _compute_descriptive_stats(df: pd.DataFrame, num_cols: list[str]) -> list[DescriptiveStatsSummary]:
    summaries: list[DescriptiveStatsSummary] = []
    for col in num_cols:
        vals = _finite_numeric(df, col).dropna()
        if len(vals) == 0:
            continue
        arr = vals.to_numpy(dtype=float)
        modes = vals.mode()
        mode_val = _r(float(modes.iloc[0])) if len(modes) > 0 else None
        q1 = float(np.percentile(arr, 25))
        q3 = float(np.percentile(arr, 75))
        var_val = float(np.var(arr, ddof=1)) if len(arr) > 1 else 0.0
        std_val = float(np.std(arr, ddof=1)) if len(arr) > 1 else 0.0

        summaries.append(
            DescriptiveStatsSummary(
                column=col,
                count=int(len(arr)),
                mean=_r(float(np.mean(arr))),
                median=_r(float(np.median(arr))),
                mode=mode_val,
                variance=_r(var_val),
                std=_r(std_val),
                min=_r(float(np.min(arr))),
                max=_r(float(np.max(arr))),
                q1=_r(q1),
                q3=_r(q3),
                iqr=_r(q3 - q1),
                p5=_r(float(np.percentile(arr, 5))),
                p10=_r(float(np.percentile(arr, 10))),
                p90=_r(float(np.percentile(arr, 90))),
                p95=_r(float(np.percentile(arr, 95))),
            )
        )
    return summaries


def _compute_correlations(
    df: pd.DataFrame,
    num_cols: list[str],
) -> tuple[CorrelationMatrixData | None, CorrelationMatrixData | None, list[CorrelationPair]]:
    cols = num_cols[:10]
    if len(cols) < 2:
        return None, None, []

    numeric_df = pd.DataFrame({c: _finite_numeric(df, c) for c in cols})
    pearson_df = numeric_df.corr(method="pearson")
    spearman_df = numeric_df.corr(method="spearman")

    def _to_matrix(corr_df: pd.DataFrame) -> CorrelationMatrixData:
        mat = []
        for r_col in cols:
            row = []
            for c_col in cols:
                v = corr_df.loc[r_col, c_col]
                row.append(None if pd.isna(v) else round(float(v), 3))
            mat.append(row)
        return CorrelationMatrixData(columns=cols, matrix=mat)

    pairs: list[CorrelationPair] = []
    for i in range(len(cols)):
        for j in range(i + 1, len(cols)):
            c1, c2 = cols[i], cols[j]
            paired = numeric_df[[c1, c2]].dropna()
            if len(paired) >= 3 and paired[c1].nunique() > 1 and paired[c2].nunique() > 1:
                pr, pp = scipy_stats.pearsonr(paired[c1], paired[c2])
                sr, sp = scipy_stats.spearmanr(paired[c1], paired[c2])
                pairs.append(
                    CorrelationPair(
                        column_a=c1,
                        column_b=c2,
                        pearson_r=None if math.isnan(pr) else round(float(pr), 4),
                        pearson_p=None if math.isnan(pp) else round(float(pp), 6),
                        spearman_r=None if math.isnan(sr) else round(float(sr), 4),
                        spearman_p=None if math.isnan(sp) else round(float(sp), 6),
                        n_obs=int(len(paired)),
                    )
                )

    pairs.sort(key=lambda p: abs(p.pearson_r or 0.0), reverse=True)
    return _to_matrix(pearson_df), _to_matrix(spearman_df), pairs[:10]


def _suggest_tests(profile: DatasetProfile) -> list[RecommendedTestSpec]:
    num_cols = [c.name for c in profile.columns if c.semantic_type == "numerical"]
    cat_cols = [c for c in profile.columns if c.semantic_type in ("categorical", "boolean")]

    suggestions: list[RecommendedTestSpec] = []
    two_group_cats = [c.name for c in cat_cols if c.unique_count == 2]
    multi_group_cats = [c.name for c in cat_cols if 2 <= c.unique_count <= 8]

    if two_group_cats and num_cols:
        suggestions.append(
            RecommendedTestSpec(
                test_type="independent_ttest",
                title=f"Independent t-test: {num_cols[0]} by {two_group_cats[0]}",
                column_a=num_cols[0],
                column_b=two_group_cats[0],
                reason=f"'{two_group_cats[0]}' has 2 groups and '{num_cols[0]}' is numerical.",
            )
        )

    if multi_group_cats and num_cols:
        suggestions.append(
            RecommendedTestSpec(
                test_type="one_way_anova",
                title=f"One-way ANOVA: {num_cols[0]} across {multi_group_cats[0]}",
                column_a=num_cols[0],
                column_b=multi_group_cats[0],
                reason=f"Compares mean '{num_cols[0]}' across multiple categories in '{multi_group_cats[0]}'.",
            )
        )

    if len(cat_cols) >= 2:
        suggestions.append(
            RecommendedTestSpec(
                test_type="chi_square",
                title=f"Chi-square test: {cat_cols[0].name} vs. {cat_cols[1].name}",
                column_a=cat_cols[0].name,
                column_b=cat_cols[1].name,
                reason="Tests whether two categorical variables are statistically independent.",
            )
        )

    if len(num_cols) >= 2:
        suggestions.append(
            RecommendedTestSpec(
                test_type="paired_ttest",
                title=f"Paired t-test: {num_cols[0]} vs. {num_cols[1]}",
                column_a=num_cols[0],
                column_b=num_cols[1],
                reason="Only valid if each row represents matched/before-and-after measurements.",
            )
        )

    return suggestions


def _check_normality_warning(arr: np.ndarray, label: str) -> str | None:
    if len(arr) < 3:
        return f"{label} has fewer than 3 observations; normality cannot be checked."
    if len(arr) < 15:
        return f"{label} has small sample size (n = {len(arr)} < 15); normality assumption is harder to verify."
    if len(arr) <= 5000 and np.std(arr) > 0:
        _, p_norm = scipy_stats.shapiro(arr)
        if not math.isnan(p_norm) and p_norm < 0.05:
            return f"Shapiro-Wilk normality check for {label} suggests non-normal distribution (p = {p_norm:.4g})."
    return None


def _run_hypothesis_test(
    df: pd.DataFrame,
    profile: DatasetProfile,
    request: StatisticsRequest,
) -> StatisticalTestResult:
    col_types = {c.name: c.semantic_type for c in profile.columns}
    test_type = request.test_type
    col_a = request.column_a
    col_b = request.column_b
    alpha = request.alpha

    if not test_type or not col_a or not col_b:
        raise DatasetValidationError("Please specify test_type, column_a, and column_b.")
    if col_a not in col_types or col_b not in col_types:
        raise DatasetValidationError("Selected column(s) were not found in the working dataset.")

    if test_type == "independent_ttest":
        if col_types[col_a] != "numerical" or col_types[col_b] not in ("categorical", "boolean"):
            raise DatasetValidationError(
                "Independent t-test requires Column A to be numerical and Column B to be categorical/boolean."
            )
        sub = pd.DataFrame({"val": _finite_numeric(df, col_a), "grp": df[col_b].astype(str)}).dropna()
        groups = sub["grp"].unique().tolist()
        g1_name = request.group_a or (groups[0] if len(groups) >= 1 else None)
        g2_name = request.group_b or (groups[1] if len(groups) >= 2 else None)
        if not g1_name or not g2_name or g1_name == g2_name:
            raise DatasetValidationError(
                f"Column '{col_b}' must contain at least 2 distinct groups to run an independent t-test."
            )
        arr1 = sub.loc[sub["grp"] == g1_name, "val"].to_numpy(dtype=float)
        arr2 = sub.loc[sub["grp"] == g2_name, "val"].to_numpy(dtype=float)
        if len(arr1) < 2 or len(arr2) < 2:
            raise DatasetValidationError("Both groups must have at least 2 numeric observations.")

        t_stat, p_val = scipy_stats.ttest_ind(arr1, arr2, equal_var=False)
        warnings: list[str] = []
        for w in (_check_normality_warning(arr1, g1_name), _check_normality_warning(arr2, g2_name)):
            if w:
                warnings.append(w)
        if np.std(arr1) > 0 and np.std(arr2) > 0:
            _, lev_p = scipy_stats.levene(arr1, arr2)
            if not math.isnan(lev_p) and lev_p < 0.05:
                warnings.append(
                    f"Group variances differ significantly (Levene p = {lev_p:.4g}); Welch's t-test was used to account for unequal variances."
                )

        significant = bool(p_val < alpha)
        return StatisticalTestResult(
            test_type="independent_ttest",
            test_name="Independent Samples t-test (Welch)",
            columns_tested=[col_a, col_b],
            what_it_does="Tests whether the mean of a numerical variable differs significantly between two independent groups.",
            when_to_use="Use when comparing a numerical metric across two separate categories (e.g., Control vs. Treatment).",
            assumptions=[
                "Observations in the two groups are independent.",
                "Outcome variable is approximately normally distributed within groups (or sample size >= 30).",
                "Welch's formulation relaxes the equal-variance assumption.",
            ],
            assumption_warnings=warnings,
            statistic_name="t-statistic",
            statistic_value=_r(float(t_stat)),
            p_value=round(float(p_val), 6),
            alpha=alpha,
            significant=significant,
            sample_summary=f"'{g1_name}' (n={len(arr1)}, mean={np.mean(arr1):.2f}) vs. '{g2_name}' (n={len(arr2)}, mean={np.mean(arr2):.2f})",
            interpretation=(
                f"With p = {p_val:.4g} (< {alpha}), the difference in mean '{col_a}' between '{g1_name}' and '{g2_name}' is statistically significant. This indicates an observed association, not necessarily causation."
                if significant
                else f"With p = {p_val:.4g} (>= {alpha}), there is insufficient statistical evidence that mean '{col_a}' differs between '{g1_name}' and '{g2_name}'."
            ),
        )

    if test_type == "paired_ttest":
        if col_types[col_a] != "numerical" or col_types[col_b] != "numerical":
            raise DatasetValidationError("Paired t-test requires two numerical columns.")
        if col_a == col_b:
            raise DatasetValidationError("Please choose two distinct numerical columns for a paired t-test.")
        paired = pd.DataFrame(
            {"a": _finite_numeric(df, col_a), "b": _finite_numeric(df, col_b)}
        ).dropna()
        if len(paired) < 2:
            raise DatasetValidationError("At least 2 paired observations are required.")

        a_arr = paired["a"].to_numpy(dtype=float)
        b_arr = paired["b"].to_numpy(dtype=float)
        diffs = a_arr - b_arr
        if np.std(diffs) == 0:
            raise DatasetValidationError("Paired differences have zero variance; t-test is undefined.")

        t_stat, p_val = scipy_stats.ttest_rel(a_arr, b_arr)
        warnings = []
        norm_w = _check_normality_warning(diffs, "paired differences")
        if norm_w:
            warnings.append(norm_w)
        warnings.append("Ensure each row truly represents matched/repeated measurements on the same subject or entity.")

        significant = bool(p_val < alpha)
        return StatisticalTestResult(
            test_type="paired_ttest",
            test_name="Paired Samples t-test",
            columns_tested=[col_a, col_b],
            what_it_does="Tests whether the mean difference between two matched numerical measurements equals zero.",
            when_to_use="Use for before-and-after measurements or two matched metrics recorded on the same unit.",
            assumptions=[
                "Pairs are matched observations from the same entity.",
                "Paired differences are approximately normally distributed (or n >= 30).",
            ],
            assumption_warnings=warnings,
            statistic_name="t-statistic",
            statistic_value=_r(float(t_stat)),
            p_value=round(float(p_val), 6),
            alpha=alpha,
            significant=significant,
            sample_summary=f"n={len(paired)} pairs | mean({col_a})={np.mean(a_arr):.2f}, mean({col_b})={np.mean(b_arr):.2f}, mean diff={np.mean(diffs):.2f}",
            interpretation=(
                f"With p = {p_val:.4g} (< {alpha}), the mean difference between '{col_a}' and '{col_b}' is statistically significant."
                if significant
                else f"With p = {p_val:.4g} (>= {alpha}), there is no statistically significant difference between paired values of '{col_a}' and '{col_b}'."
            ),
        )

    if test_type == "chi_square":
        if col_types[col_a] not in ("categorical", "boolean") or col_types[col_b] not in ("categorical", "boolean"):
            raise DatasetValidationError("Chi-square test requires two categorical or boolean columns.")
        if col_a == col_b:
            raise DatasetValidationError("Please select two different categorical columns.")

        sub = pd.DataFrame({"a": df[col_a].astype(str), "b": df[col_b].astype(str)})
        sub = sub[(df[col_a].notna()) & (df[col_b].notna())]
        if len(sub) < 5:
            raise DatasetValidationError("At least 5 valid observations are required for a Chi-square test.")

        contingency = pd.crosstab(sub["a"], sub["b"])
        if contingency.shape[0] < 2 or contingency.shape[1] < 2:
            raise DatasetValidationError("Both categorical columns must have at least 2 distinct non-null categories.")

        chi2, p_val, dof, expected = scipy_stats.chi2_contingency(contingency)
        warnings = []
        low_expected = int((expected < 5).sum())
        if low_expected > 0:
            pct_low = (low_expected / expected.size) * 100
            warnings.append(
                f"{low_expected} of {expected.size} contingency cells ({pct_low:.0f}%) have expected count < 5, which may weaken Chi-square accuracy."
            )

        significant = bool(p_val < alpha)
        return StatisticalTestResult(
            test_type="chi_square",
            test_name="Chi-Square Test of Independence",
            columns_tested=[col_a, col_b],
            what_it_does="Tests whether two categorical variables are statistically independent or associated.",
            when_to_use="Use when examining relationships between two categorical or boolean attributes.",
            assumptions=[
                "Observations are independent counts.",
                "Expected frequency should be >= 5 in at least 80% of cells.",
            ],
            assumption_warnings=warnings,
            statistic_name=f"Chi-square (df={dof})",
            statistic_value=_r(float(chi2)),
            p_value=round(float(p_val), 6),
            alpha=alpha,
            significant=significant,
            sample_summary=f"Contingency table {contingency.shape[0]} × {contingency.shape[1]} across n={len(sub):,} records",
            interpretation=(
                f"With p = {p_val:.4g} (< {alpha}), '{col_a}' and '{col_b}' show a statistically significant association (not independent)."
                if significant
                else f"With p = {p_val:.4g} (>= {alpha}), there is insufficient evidence of an association between '{col_a}' and '{col_b}'."
            ),
        )

    if test_type == "one_way_anova":
        if col_types[col_a] != "numerical" or col_types[col_b] not in ("categorical", "boolean"):
            raise DatasetValidationError(
                "One-way ANOVA requires Column A to be numerical and Column B to be categorical/boolean."
            )
        sub = pd.DataFrame({"val": _finite_numeric(df, col_a), "grp": df[col_b].astype(str)}).dropna()
        grouped = [(str(name), grp["val"].to_numpy(dtype=float)) for name, grp in sub.groupby("grp") if len(grp) >= 2]
        if len(grouped) < 2:
            raise DatasetValidationError(
                f"At least 2 groups in '{col_b}' must each have >= 2 numeric observations for ANOVA."
            )

        arrays = [arr for _, arr in grouped]
        f_stat, p_val = scipy_stats.f_oneway(*arrays)
        if math.isnan(f_stat) or math.isnan(p_val):
            raise DatasetValidationError("ANOVA could not be computed due to zero variance across groups.")

        warnings = []
        small_groups = [name for name, arr in grouped if len(arr) < 5]
        if small_groups:
            warnings.append(f"Small group size (< 5) in: {', '.join(small_groups[:4])}.")
        if all(np.std(a) > 0 for a in arrays):
            _, lev_p = scipy_stats.levene(*arrays)
            if not math.isnan(lev_p) and lev_p < 0.05:
                warnings.append(
                    f"Levene's test indicates unequal variances across groups (p = {lev_p:.4g}); ANOVA assumption is violated."
                )

        significant = bool(p_val < alpha)
        group_means = ", ".join(f"{name} ({np.mean(arr):.2f})" for name, arr in grouped[:4])
        return StatisticalTestResult(
            test_type="one_way_anova",
            test_name="One-Way ANOVA",
            columns_tested=[col_a, col_b],
            what_it_does="Tests whether three or more (or >= 2) category groups have the same population mean for a numerical variable.",
            when_to_use="Use when comparing a numerical outcome across multiple categorical segments.",
            assumptions=[
                "Observations within and across groups are independent.",
                "Outcome values in each group are approximately normally distributed.",
                "Variances across groups are roughly equal (homogeneity of variance).",
            ],
            assumption_warnings=warnings,
            statistic_name="F-statistic",
            statistic_value=_r(float(f_stat)),
            p_value=round(float(p_val), 6),
            alpha=alpha,
            significant=significant,
            sample_summary=f"{len(grouped)} groups tested: {group_means}",
            interpretation=(
                f"With p = {p_val:.4g} (< {alpha}), at least one '{col_b}' group has a statistically different mean '{col_a}'."
                if significant
                else f"With p = {p_val:.4g} (>= {alpha}), group means of '{col_a}' across '{col_b}' are not statistically distinguishable."
            ),
        )

    raise DatasetValidationError(f"Unsupported statistical test '{test_type}'.")


def analyze_statistics(
    df: pd.DataFrame,
    profile: DatasetProfile,
    *,
    dataset_id: str,
    dataset_name: str,
    request: StatisticsRequest | None = None,
) -> StatisticsResponse:
    """Compute descriptive stats, Pearson/Spearman matrices, recommended tests, and optional test result."""
    num_cols = [c.name for c in profile.columns if c.semantic_type == "numerical"]
    desc_stats = _compute_descriptive_stats(df, num_cols)
    pearson_mat, spearman_mat, top_corrs = _compute_correlations(df, num_cols)
    recommended = _suggest_tests(profile)

    test_result: StatisticalTestResult | None = None
    if request is not None and request.test_type is not None:
        test_result = _run_hypothesis_test(df, profile, request)

    return StatisticsResponse(
        dataset_id=dataset_id,
        dataset_name=dataset_name,
        descriptive_stats=desc_stats,
        pearson_matrix=pearson_mat,
        spearman_matrix=spearman_mat,
        top_correlations=top_corrs,
        recommended_tests=recommended,
        test_result=test_result,
    )
