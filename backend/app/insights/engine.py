"""Deterministic, statistically verified rule-based insight generator."""

from __future__ import annotations

import math

import numpy as np
import pandas as pd
from scipy import stats as scipy_stats

from app.schemas.analytics import ChartConfigSpec, InsightItem, InsightsResponse
from app.schemas.dataset import DatasetProfile


def _chart_id_lookup(charts: list[ChartConfigSpec], prefix: str) -> str | None:
    for chart in charts:
        if chart.id.startswith(prefix):
            return chart.id
    return charts[0].id if charts else None


def generate_dataset_insights(
    df: pd.DataFrame,
    profile: DatasetProfile,
    charts: list[ChartConfigSpec],
    *,
    dataset_id: str,
    dataset_name: str,
) -> InsightsResponse:
    """
    Generate plain-language, evidence-backed insights using deterministic statistical rules.
    Explicitly separates observations from interpretations and tests significance before claiming it.
    """
    insights: list[InsightItem] = []
    row_count = profile.overview.row_count

    # 1. Missing-value insights
    high_missing_cols = [c for c in profile.columns if c.missing_percentage >= 5.0]
    high_missing_cols.sort(key=lambda c: c.missing_percentage, reverse=True)
    for col in high_missing_cols[:2]:
        insights.append(
            InsightItem(
                id=f"insight:missing:{col.name}",
                category="missingness",
                severity="attention" if col.missing_percentage >= 15.0 else "notable",
                title=f"Missing data in '{col.name}'",
                finding=f"Column '{col.name}' contains missing values in {col.missing_percentage}% of its records.",
                evidence=f"{col.missing_count:,} missing out of {row_count:,} total rows ({col.missing_percentage}%).",
                observation=f"{col.missing_count:,} cells in '{col.name}' are empty or null.",
                interpretation="Unaddressed missingness can reduce effective sample size or bias downstream averages and models.",
                significance="Review in Data Cleaning to decide between imputation or row filtering.",
                related_chart_id=None,
                columns=[col.name],
            )
        )

    # 2. Dominant category share insights
    cat_cols = [c for c in profile.columns if c.semantic_type in ("categorical", "boolean") and c.most_frequent]
    for col in cat_cols[:2]:
        top = col.most_frequent
        assert top is not None
        if col.unique_count >= 2 and top.percentage >= 40.0:
            insights.append(
                InsightItem(
                    id=f"insight:dominance:{col.name}",
                    category="dominance",
                    severity="notable" if top.percentage >= 60.0 else "info",
                    title=f"'{top.value}' leads '{col.name}'",
                    finding=f"Category '{top.value}' represents the largest share ({top.percentage}%) of '{col.name}'.",
                    evidence=f"{top.count:,} of {col.non_null_count:,} non-null records across {col.unique_count} categories.",
                    observation=f"'{top.value}' appears more frequently than any other label in '{col.name}'.",
                    interpretation="This concentration indicates an uneven category distribution; smaller categories may have limited sample support.",
                    significance="Consider stratified analysis or grouping rare categories before modeling.",
                    related_chart_id=_chart_id_lookup(charts, f"donut:{col.name}") or _chart_id_lookup(charts, f"horizontal_bar:{col.name}") or _chart_id_lookup(charts, f"bar:{col.name}"),
                    columns=[col.name],
                )
            )

    # 3. Numerical distribution skewness, low variation, and outliers
    num_cols = [c for c in profile.columns if c.semantic_type == "numerical" and c.numeric_stats is not None]
    for col in num_cols[:4]:
        series = pd.to_numeric(df[col.name], errors="coerce")
        finite = series[np.isfinite(series)]
        if len(finite) < 4:
            continue

        stats = col.numeric_stats
        assert stats is not None
        mean_val = stats.mean or 0.0
        median_val = stats.median or 0.0
        std_val = stats.std or 0.0

        # Low variation check
        if col.unique_count == 1 or (mean_val != 0 and abs(std_val / mean_val) < 0.05):
            cv = abs(std_val / mean_val) if mean_val != 0 else 0.0
            insights.append(
                InsightItem(
                    id=f"insight:variation:{col.name}",
                    category="variation",
                    severity="info",
                    title=f"Low variation in '{col.name}'",
                    finding=f"Column '{col.name}' has very low variation across records.",
                    evidence=f"Mean = {mean_val:.2f}, Std Dev = {std_val:.4f} (coefficient of variation = {cv:.3f}).",
                    observation=f"Values in '{col.name}' cluster tightly around {median_val:.2f}.",
                    interpretation="Low-variance features usually contribute minimal predictive or explanatory differentiation.",
                    significance="Verify whether constant or near-constant values are expected.",
                    related_chart_id=_chart_id_lookup(charts, f"hist:{col.name}"),
                    columns=[col.name],
                )
            )
        else:
            skew_val = float(scipy_stats.skew(finite.to_numpy(), bias=False)) if len(finite) >= 8 else 0.0
            if (mean_val > median_val and (skew_val >= 0.75 or (std_val > 0 and mean_val - median_val > 0.25 * std_val))):
                insights.append(
                    InsightItem(
                        id=f"insight:skew:{col.name}",
                        category="distribution",
                        severity="notable",
                        title=f"Right-skewed distribution in '{col.name}'",
                        finding=f"The mean of '{col.name}' ({mean_val:.2f}) is higher than its median ({median_val:.2f}), suggesting a right-skewed distribution.",
                        evidence=f"Mean = {mean_val:.2f}, Median = {median_val:.2f}, Q1 = {stats.q1:.2f}, Q3 = {stats.q3:.2f}.",
                        observation=f"The arithmetic average sits above the 50th percentile in '{col.name}'.",
                        interpretation="A small proportion of high values pulls the average upward; the median better represents a typical record.",
                        significance="Prefer median-based summaries or imputation for skewed metrics.",
                        related_chart_id=_chart_id_lookup(charts, f"hist:{col.name}"),
                        columns=[col.name],
                    )
                )
            elif (mean_val < median_val and (skew_val <= -0.75 or (std_val > 0 and median_val - mean_val > 0.25 * std_val))):
                insights.append(
                    InsightItem(
                        id=f"insight:skew:{col.name}",
                        category="distribution",
                        severity="notable",
                        title=f"Left-skewed distribution in '{col.name}'",
                        finding=f"The mean of '{col.name}' ({mean_val:.2f}) is lower than its median ({median_val:.2f}), suggesting a left-skewed distribution.",
                        evidence=f"Mean = {mean_val:.2f}, Median = {median_val:.2f}, Min = {stats.min:.2f}, Max = {stats.max:.2f}.",
                        observation=f"Lower tail values pull the mean below the median in '{col.name}'.",
                        interpretation="A subset of unusually low observations shifts the average downward.",
                        significance="Compare both mean and median when reporting central tendency.",
                        related_chart_id=_chart_id_lookup(charts, f"hist:{col.name}"),
                        columns=[col.name],
                    )
                )

        # Outlier presence check (IQR)
        if stats.q1 is not None and stats.q3 is not None and stats.iqr is not None and stats.iqr > 0:
            low_f = stats.q1 - 1.5 * stats.iqr
            high_f = stats.q3 + 1.5 * stats.iqr
            out_cnt = int(((finite < low_f) | (finite > high_f)).sum())
            if out_cnt > 0:
                out_pct = round((out_cnt / len(finite)) * 100, 2)
                insights.append(
                    InsightItem(
                        id=f"insight:outliers:{col.name}",
                        category="outliers",
                        severity="notable" if out_pct >= 5.0 else "info",
                        title=f"Unusual values detected in '{col.name}'",
                        finding=f"Column '{col.name}' contains {out_cnt:,} unusually high or low value(s) ({out_pct}%) outside the IQR fence.",
                        evidence=f"{out_cnt:,} of {len(finite):,} values lie outside [{low_f:.2f}, {high_f:.2f}].",
                        observation=f"Statistical bounds identify {out_cnt:,} extreme value(s) in '{col.name}'.",
                        interpretation="Extreme values are not automatically errors—they may represent genuine high-impact records or data entry anomalies.",
                        significance="Inspect these records in Data Cleaning before deciding whether to keep or cap them.",
                        related_chart_id=_chart_id_lookup(charts, "box:"),
                        columns=[col.name],
                    )
                )

    # 4. Statistically tested Pearson correlations (never claim causation!)
    if len(num_cols) >= 2:
        tested_pairs: list[tuple[str, str, float, float, int]] = []
        for i in range(len(num_cols)):
            for j in range(i + 1, len(num_cols)):
                c1, c2 = num_cols[i].name, num_cols[j].name
                s1 = pd.to_numeric(df[c1], errors="coerce")
                s2 = pd.to_numeric(df[c2], errors="coerce")
                paired = pd.DataFrame({"a": s1, "b": s2}).replace([np.inf, -np.inf], np.nan).dropna()
                if len(paired) >= 5 and paired["a"].nunique() > 1 and paired["b"].nunique() > 1:
                    r_val, p_val = scipy_stats.pearsonr(paired["a"], paired["b"])
                    if not math.isnan(r_val) and not math.isnan(p_val):
                        tested_pairs.append((c1, c2, float(r_val), float(p_val), len(paired)))

        tested_pairs.sort(key=lambda item: abs(item[2]), reverse=True)
        for c1, c2, r_val, p_val, n_obs in tested_pairs[:2]:
            if abs(r_val) >= 0.50 and p_val < 0.05:
                strength = "strong" if abs(r_val) >= 0.75 else "moderate"
                direction = "positive" if r_val > 0 else "negative"
                insights.append(
                    InsightItem(
                        id=f"insight:corr:{c1}:{c2}",
                        category="correlation",
                        severity="notable",
                        title=f"{strength.capitalize()} {direction} correlation: '{c1}' & '{c2}'",
                        finding=f"Variables '{c1}' and '{c2}' have a statistically tested {strength} {direction} linear correlation (r = {r_val:.3f}).",
                        evidence=f"Pearson r = {r_val:.3f}, p-value = {p_val:.4g} (n = {n_obs:,} paired records).",
                        observation=f"As '{c1}' increases, '{c2}' tends to {'increase' if r_val > 0 else 'decrease'} linearly in the observed sample.",
                        interpretation="Correlation measures linear co-movement only and does NOT prove that one variable causes changes in the other.",
                        significance="Strong predictors may be useful features for regression or deeper controlled analysis.",
                        related_chart_id=_chart_id_lookup(charts, f"scatter:{c1}:{c2}") or _chart_id_lookup(charts, "heatmap:"),
                        columns=[c1, c2],
                    )
                )

    # 5. Time-series trend test (Spearman rank trend over time)
    dt_cols = [c for c in profile.columns if c.semantic_type == "datetime"]
    if dt_cols and num_cols:
        d_col = dt_cols[0].name
        v_col = num_cols[0].name
        dt_parsed = pd.to_datetime(df[d_col], errors="coerce", format="mixed")
        v_num = pd.to_numeric(df[v_col], errors="coerce")
        ts = pd.DataFrame({"dt": dt_parsed, "v": v_num}).replace([np.inf, -np.inf], np.nan).dropna().sort_values("dt")
        if len(ts) >= 5 and ts["v"].nunique() > 1:
            t_ord = ts["dt"].astype("int64").to_numpy()
            rho, p_val = scipy_stats.spearmanr(t_ord, ts["v"].to_numpy())
            if not math.isnan(rho) and not math.isnan(p_val) and p_val < 0.05 and abs(rho) >= 0.40:
                trend_dir = "increased" if rho > 0 else "decreased"
                insights.append(
                    InsightItem(
                        id=f"insight:trend:{d_col}:{v_col}",
                        category="trend",
                        severity="notable",
                        title=f"Temporal trend in '{v_col}'",
                        finding=f"'{v_col}' generally {trend_dir} across the observed '{d_col}' timeline.",
                        evidence=f"Spearman rank trend rho = {rho:.3f}, p-value = {p_val:.4g} (n = {len(ts):,}).",
                        observation=f"Earlier dates in '{d_col}' show systematically {'lower' if rho > 0 else 'higher'} values of '{v_col}' than later dates.",
                        interpretation="An observed trend reflects historical progression in this sample, not necessarily a guaranteed future trajectory.",
                        significance="Inspect seasonal or external drivers before forecasting.",
                        related_chart_id=_chart_id_lookup(charts, f"line:{d_col}:{v_col}"),
                        columns=[d_col, v_col],
                    )
                )

    # 6. Group difference test (One-way ANOVA across low-cardinality categorical column)
    low_cats = [c for c in cat_cols if 2 <= c.unique_count <= 5]
    if low_cats and num_cols:
        g_col = low_cats[0].name
        y_col = num_cols[0].name
        y_num = pd.to_numeric(df[y_col], errors="coerce")
        sub = pd.DataFrame({"g": df[g_col], "y": y_num}).replace([np.inf, -np.inf], np.nan).dropna()
        groups = [grp["y"].to_numpy() for _, grp in sub.groupby("g") if len(grp) >= 2]
        if len(groups) >= 2:
            f_stat, p_val = scipy_stats.f_oneway(*groups)
            if not math.isnan(f_stat) and not math.isnan(p_val) and p_val < 0.05:
                means = sub.groupby("g")["y"].mean().sort_values(ascending=False)
                top_grp = str(means.index[0])
                bot_grp = str(means.index[-1])
                insights.append(
                    InsightItem(
                        id=f"insight:group:{g_col}:{y_col}",
                        category="group_difference",
                        severity="notable",
                        title=f"'{y_col}' differs across '{g_col}' groups",
                        finding=f"Average '{y_col}' varies meaningfully across '{g_col}' categories (highest in '{top_grp}' at {means.iloc[0]:.2f} vs. '{bot_grp}' at {means.iloc[-1]:.2f}).",
                        evidence=f"One-way ANOVA F = {f_stat:.2f}, p-value = {p_val:.4g} across {len(groups)} groups.",
                        observation=f"Mean '{y_col}' differs across '{g_col}' segments in this dataset.",
                        interpretation="ANOVA detects group differences but assumes approximate variance homogeneity and does not establish causal effect of group membership.",
                        significance="Verify subgroup sample sizes and test assumptions in the Statistics workspace.",
                        related_chart_id=_chart_id_lookup(charts, f"bar:{g_col}:{y_col}"),
                        columns=[g_col, y_col],
                    )
                )

    return InsightsResponse(
        dataset_id=dataset_id,
        dataset_name=dataset_name,
        insight_count=len(insights),
        methodology_note=(
            "All insights are generated deterministically using summary statistics and SciPy hypothesis tests "
            "(no generative AI APIs). Correlations and group differences do not imply causation."
        ),
        insights=insights,
    )
