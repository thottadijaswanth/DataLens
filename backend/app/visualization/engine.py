"""Automatic chart selection and custom chart data computation."""

from __future__ import annotations

import math
from typing import Any, Literal

import numpy as np
import pandas as pd
from scipy import stats as scipy_stats

from app.analytics.ingestion import DatasetValidationError
from app.schemas.analytics import AggregationType, ChartConfigSpec, ChartRequest, ChartType
from app.schemas.dataset import DatasetProfile


def _finite_numeric_series(df: pd.DataFrame, col: str) -> pd.Series:
    numeric = pd.to_numeric(df[col], errors="coerce")
    return numeric.where(np.isfinite(numeric))


def _col_type_map(profile: DatasetProfile) -> dict[str, str]:
    return {col.name: col.semantic_type for col in profile.columns}


def _numerical_columns(profile: DatasetProfile) -> list[str]:
    return [c.name for c in profile.columns if c.semantic_type == "numerical"]


def _categorical_columns(profile: DatasetProfile) -> list[str]:
    return [c.name for c in profile.columns if c.semantic_type in ("categorical", "boolean")]


def _datetime_columns(profile: DatasetProfile) -> list[str]:
    return [c.name for c in profile.columns if c.semantic_type == "datetime"]


def _format_num(val: float) -> str:
    if abs(val) >= 1000 or abs(val) < 0.01 and val != 0:
        return f"{val:.2f}"
    return f"{val:.2f}".rstrip("0").rstrip(".")


def _build_histogram_chart(
    df: pd.DataFrame,
    col: str,
    bins: int = 10,
    chart_id: str | None = None,
) -> ChartConfigSpec:
    vals = _finite_numeric_series(df, col).dropna()
    if len(vals) == 0:
        raise DatasetValidationError(f"Column '{col}' has no finite numeric values for a histogram.")

    counts, edges = np.histogram(vals.to_numpy(), bins=min(bins, max(4, vals.nunique())))
    total = int(len(vals))
    data = []
    for idx in range(len(counts)):
        left, right = float(edges[idx]), float(edges[idx + 1])
        label = f"{_format_num(left)}–{_format_num(right)}"
        cnt = int(counts[idx])
        data.append(
            {
                "name": label,
                "range_start": round(left, 4),
                "range_end": round(right, 4),
                "value": cnt,
                "percentage": round((cnt / total) * 100, 2) if total > 0 else 0.0,
            }
        )

    return ChartConfigSpec(
        id=chart_id or f"hist:{col}",
        chart_type="histogram",
        title=f"Distribution of {col}",
        subtitle=f"Frequency histogram across {len(data)} bins (n = {total:,})",
        x_label=col,
        y_label="Count",
        x_column=col,
        y_column=None,
        series_name="Count",
        reason=f"Automatically selected histogram to inspect the spread and skewness of numerical column '{col}'.",
        data=data,
    )


def _compute_box_group_stats(group_name: str, vals: pd.Series) -> dict[str, Any]:
    arr = np.sort(vals.to_numpy(dtype=float))
    q1 = float(np.percentile(arr, 25))
    median = float(np.percentile(arr, 50))
    q3 = float(np.percentile(arr, 75))
    iqr = q3 - q1
    lower_fence = q1 - 1.5 * iqr
    upper_fence = q3 + 1.5 * iqr
    inliers = arr[(arr >= lower_fence) & (arr <= upper_fence)]
    outliers = arr[(arr < lower_fence) | (arr > upper_fence)]
    whisker_low = float(inliers.min()) if len(inliers) > 0 else float(arr.min())
    whisker_high = float(inliers.max()) if len(inliers) > 0 else float(arr.max())

    # Density curve for violin rendering
    density_points: list[dict[str, float]] = []
    if len(arr) >= 3 and float(np.std(arr)) > 0:
        try:
            kde = scipy_stats.gaussian_kde(arr)
            ys = np.linspace(float(arr.min()), float(arr.max()), 24)
            dens = kde(ys)
            max_d = float(dens.max()) or 1.0
            density_points = [
                {"y": round(float(y), 4), "density": round(float(d / max_d), 4)}
                for y, d in zip(ys, dens)
            ]
        except Exception:
            density_points = []

    return {
        "group": group_name,
        "count": int(len(arr)),
        "min": round(float(arr.min()), 4),
        "whisker_low": round(whisker_low, 4),
        "q1": round(q1, 4),
        "median": round(median, 4),
        "q3": round(q3, 4),
        "whisker_high": round(whisker_high, 4),
        "max": round(float(arr.max()), 4),
        "mean": round(float(np.mean(arr)), 4),
        "outliers": [round(float(x), 4) for x in outliers[:15]],
        "density": density_points,
    }


def _build_box_or_violin_chart(
    df: pd.DataFrame,
    y_col: str,
    chart_type: Literal["box", "violin"] = "box",
    x_col: str | None = None,
    chart_id: str | None = None,
) -> ChartConfigSpec:
    y_vals = _finite_numeric_series(df, y_col)
    box_stats: list[dict[str, Any]] = []

    if x_col:
        sub = pd.DataFrame({"x": df[x_col], "y": y_vals}).dropna()
        if len(sub) == 0:
            raise DatasetValidationError(f"No valid paired records for '{x_col}' and '{y_col}'.")
        top_groups = sub["x"].astype(str).value_counts().head(8).index.tolist()
        for grp in top_groups:
            grp_vals = sub.loc[sub["x"].astype(str) == grp, "y"]
            if len(grp_vals) >= 1:
                box_stats.append(_compute_box_group_stats(str(grp), grp_vals))
        title = f"{y_col} Distribution by {x_col}"
        subtitle = f"{'Violin' if chart_type == 'violin' else 'Box'} summary across top {len(box_stats)} categories"
        x_label = x_col
    else:
        valid = y_vals.dropna()
        if len(valid) == 0:
            raise DatasetValidationError(f"Column '{y_col}' has no finite numeric values.")
        box_stats.append(_compute_box_group_stats(y_col, valid))
        title = f"{'Violin' if chart_type == 'violin' else 'Box'} Plot of {y_col}"
        subtitle = f"Quartiles, median, whisker bounds, and outliers (n = {len(valid):,})"
        x_label = y_col

    return ChartConfigSpec(
        id=chart_id or f"{chart_type}:{x_col or 'all'}:{y_col}",
        chart_type=chart_type,
        title=title,
        subtitle=subtitle,
        x_label=x_label,
        y_label=y_col,
        x_column=x_col,
        y_column=y_col,
        series_name=y_col,
        reason=(
            f"Shows median, interquartile range (IQR), and potential extreme values for '{y_col}'."
        ),
        data=[],
        box_stats=box_stats,
    )


def _build_category_chart(
    df: pd.DataFrame,
    x_col: str,
    chart_type: ChartType = "bar",
    y_col: str | None = None,
    aggregation: AggregationType = "mean",
    chart_id: str | None = None,
) -> ChartConfigSpec:
    if y_col is None or aggregation == "count":
        series = df[x_col].dropna().astype(str).str.strip()
        series = series[series != ""]
        if len(series) == 0:
            raise DatasetValidationError(f"Column '{x_col}' has no non-null values to chart.")
        counts = series.value_counts()
        max_slices = 6 if chart_type in ("pie", "donut") else 10
        top = counts.head(max_slices)
        total = int(len(series))
        data = [
            {
                "name": str(k),
                "value": int(v),
                "percentage": round((int(v) / total) * 100, 2),
            }
            for k, v in top.items()
        ]
        if len(counts) > max_slices:
            other_cnt = int(counts.iloc[max_slices:].sum())
            data.append(
                {
                    "name": "Other",
                    "value": other_cnt,
                    "percentage": round((other_cnt / total) * 100, 2),
                }
            )
        return ChartConfigSpec(
            id=chart_id or f"{chart_type}:{x_col}",
            chart_type=chart_type,
            title=f"{x_col} Breakdown",
            subtitle=f"Category counts across {total:,} records",
            x_label=x_col if chart_type not in ("pie", "donut") else "Category",
            y_label="Count",
            x_column=x_col,
            y_column=None,
            series_name="Count",
            reason=f"Visualizes frequency distribution across categories in '{x_col}'.",
            data=data,
        )

    # Grouped aggregation of numerical y_col by categorical x_col
    y_num = _finite_numeric_series(df, y_col)
    grouped_df = pd.DataFrame({"x": df[x_col].astype(str), "y": y_num}).dropna()
    grouped_df = grouped_df[grouped_df["x"].str.strip() != ""]
    if len(grouped_df) == 0:
        raise DatasetValidationError(f"No valid pairs found for '{x_col}' and '{y_col}'.")

    top_cats = grouped_df["x"].value_counts().head(10).index.tolist()
    filtered = grouped_df[grouped_df["x"].isin(top_cats)]
    agg_series = getattr(filtered.groupby("x")["y"], aggregation)().sort_values(ascending=False)

    data = [
        {"name": str(cat), "value": round(float(val), 4)}
        for cat, val in agg_series.items()
    ]
    agg_title = aggregation.capitalize()
    return ChartConfigSpec(
        id=chart_id or f"{chart_type}:{x_col}:{y_col}:{aggregation}",
        chart_type=chart_type,
        title=f"{agg_title} {y_col} by {x_col}",
        subtitle=f"Grouped {aggregation} across top {len(data)} categories",
        x_label=x_col,
        y_label=f"{agg_title} {y_col}",
        x_column=x_col,
        y_column=y_col,
        series_name=f"{agg_title} {y_col}",
        reason=f"Compares {aggregation} '{y_col}' across '{x_col}' categories.",
        data=data,
    )


def _build_timeseries_chart(
    df: pd.DataFrame,
    date_col: str,
    y_col: str,
    chart_type: Literal["line", "area"] = "line",
    aggregation: AggregationType = "mean",
    chart_id: str | None = None,
) -> ChartConfigSpec:
    dt = pd.to_datetime(df[date_col], errors="coerce", format="mixed")
    y_num = _finite_numeric_series(df, y_col)
    ts_df = pd.DataFrame({"dt": dt, "y": y_num}).dropna().sort_values("dt")

    if len(ts_df) < 2:
        raise DatasetValidationError(
            f"At least 2 valid date-numeric pairs are required for a time-series chart ({date_col}, {y_col})."
        )

    unique_dates = ts_df["dt"].dt.date.nunique()
    if unique_dates > 45:
        ts_df["period"] = ts_df["dt"].dt.to_period("M").astype(str)
        granularity = "monthly"
    else:
        ts_df["period"] = ts_df["dt"].dt.strftime("%Y-%m-%d")
        granularity = "daily"

    grouped = getattr(ts_df.groupby("period")["y"], aggregation)().sort_index()
    data = [{"name": str(period), "value": round(float(val), 4)} for period, val in grouped.items()]

    agg_label = aggregation.capitalize()
    return ChartConfigSpec(
        id=chart_id or f"{chart_type}:{date_col}:{y_col}",
        chart_type=chart_type,
        title=f"{y_col} Over Time ({agg_label})",
        subtitle=f"Aggregated {granularity} ({len(data)} time periods)",
        x_label=date_col,
        y_label=f"{agg_label} {y_col}",
        x_column=date_col,
        y_column=y_col,
        series_name=f"{agg_label} {y_col}",
        reason=f"Tracks temporal progression of '{y_col}' along '{date_col}'.",
        data=data,
    )


def _build_scatter_chart(
    df: pd.DataFrame,
    x_col: str,
    y_col: str,
    chart_id: str | None = None,
) -> ChartConfigSpec:
    x_num = _finite_numeric_series(df, x_col)
    y_num = _finite_numeric_series(df, y_col)
    paired = pd.DataFrame({"x": x_num, "y": y_num}).dropna()

    if len(paired) < 3:
        raise DatasetValidationError(
            f"At least 3 paired numeric points are required for a scatter plot ({x_col}, {y_col})."
        )

    r_val: float | None = None
    if paired["x"].nunique() > 1 and paired["y"].nunique() > 1:
        r_raw, _ = scipy_stats.pearsonr(paired["x"], paired["y"])
        if not math.isnan(r_raw):
            r_val = round(float(r_raw), 3)

    sampled = paired
    sample_note = f"n = {len(paired):,} points"
    if len(paired) > 400:
        sampled = paired.sample(400, random_state=42)
        sample_note = f"Showing 400 sampled points out of {len(paired):,}"

    data = [
        {"x": round(float(row.x), 4), "y": round(float(row.y), 4)}
        for row in sampled.itertuples(index=False)
    ]

    corr_text = f" · Pearson r = {r_val}" if r_val is not None else ""
    return ChartConfigSpec(
        id=chart_id or f"scatter:{x_col}:{y_col}",
        chart_type="scatter",
        title=f"{y_col} vs. {x_col}",
        subtitle=f"{sample_note}{corr_text}",
        x_label=x_col,
        y_label=y_col,
        x_column=x_col,
        y_column=y_col,
        series_name=f"{y_col} vs {x_col}",
        reason=f"Explores linear or non-linear relationship between '{x_col}' and '{y_col}'.",
        data=data,
    )


def _build_correlation_heatmap(
    df: pd.DataFrame,
    num_cols: list[str],
    chart_id: str = "heatmap:correlation",
) -> ChartConfigSpec:
    selected_cols = num_cols[:10]
    if len(selected_cols) < 2:
        raise DatasetValidationError("At least 2 numerical columns are required for a correlation heatmap.")

    numeric_df = pd.DataFrame({c: _finite_numeric_series(df, c) for c in selected_cols})
    corr = numeric_df.corr(method="pearson")

    matrix: list[list[float | None]] = []
    for r_col in selected_cols:
        row_vals: list[float | None] = []
        for c_col in selected_cols:
            val = corr.loc[r_col, c_col]
            row_vals.append(None if pd.isna(val) else round(float(val), 3))
        matrix.append(row_vals)

    return ChartConfigSpec(
        id=chart_id,
        chart_type="heatmap",
        title="Numerical Correlation Matrix (Pearson r)",
        subtitle=f"Pairwise linear correlation across {len(selected_cols)} numerical columns",
        x_label="Variable",
        y_label="Variable",
        series_name="Pearson r",
        reason="Summarizes pairwise linear relationships across all numerical features at once.",
        data=[],
        heatmap_matrix={"columns": selected_cols, "matrix": matrix},
    )


def select_automatic_charts(df: pd.DataFrame, profile: DatasetProfile) -> list[ChartConfigSpec]:
    """Intelligently select up to 7 diverse, statistically appropriate charts."""
    charts: list[ChartConfigSpec] = []
    num_cols = _numerical_columns(profile)
    cat_cols = _categorical_columns(profile)
    dt_cols = _datetime_columns(profile)

    # 1. Correlation Heatmap (>= 2 numerical columns)
    if len(num_cols) >= 2:
        charts.append(_build_correlation_heatmap(df, num_cols))

    # 2. Time-series Line Chart (datetime + numerical)
    if dt_cols and num_cols:
        try:
            charts.append(_build_timeseries_chart(df, dt_cols[0], num_cols[0], chart_type="line"))
        except DatasetValidationError:
            pass

    # 3. Scatter Plot for strongest correlated numeric pair
    if len(num_cols) >= 2:
        best_pair: tuple[str, str, float] | None = None
        for i in range(len(num_cols)):
            for j in range(i + 1, len(num_cols)):
                c1, c2 = num_cols[i], num_cols[j]
                paired = pd.DataFrame(
                    {"a": _finite_numeric_series(df, c1), "b": _finite_numeric_series(df, c2)}
                ).dropna()
                if len(paired) >= 4 and paired["a"].nunique() > 1 and paired["b"].nunique() > 1:
                    r_val, _ = scipy_stats.pearsonr(paired["a"], paired["b"])
                    if not math.isnan(r_val):
                        if best_pair is None or abs(r_val) > abs(best_pair[2]):
                            best_pair = (c1, c2, float(r_val))
        if best_pair is not None:
            try:
                charts.append(_build_scatter_chart(df, best_pair[0], best_pair[1]))
            except DatasetValidationError:
                pass

    # 4. Grouped Bar Chart (low-cardinality categorical + numerical)
    low_card_cats = [
        c.name
        for c in profile.columns
        if c.semantic_type in ("categorical", "boolean") and 2 <= c.unique_count <= 10
    ]
    if low_card_cats and num_cols:
        try:
            charts.append(
                _build_category_chart(
                    df,
                    low_card_cats[0],
                    chart_type="bar",
                    y_col=num_cols[0],
                    aggregation="mean",
                )
            )
        except DatasetValidationError:
            pass

    # 5. Distribution Histograms (up to 2 numerical columns)
    for col in num_cols[:2]:
        try:
            charts.append(_build_histogram_chart(df, col))
        except DatasetValidationError:
            continue

    # 6. Box Plot (grouped if low-card cat exists, else primary numerical column)
    if num_cols:
        try:
            charts.append(
                _build_box_or_violin_chart(
                    df,
                    num_cols[0],
                    chart_type="box",
                    x_col=low_card_cats[0] if low_card_cats else None,
                )
            )
        except DatasetValidationError:
            pass

    # 7. Categorical Frequency (donut for <=5 categories, horizontal_bar otherwise)
    if cat_cols:
        primary_cat = cat_cols[0]
        cat_meta = next(c for c in profile.columns if c.name == primary_cat)
        cat_chart_type: ChartType = "donut" if cat_meta.unique_count <= 5 else "horizontal_bar"
        try:
            charts.append(_build_category_chart(df, primary_cat, chart_type=cat_chart_type))
        except DatasetValidationError:
            pass

    return charts[:7]


def build_custom_chart(
    df: pd.DataFrame,
    profile: DatasetProfile,
    request: ChartRequest,
) -> ChartConfigSpec:
    """Validate column compatibility and build a custom Expert Mode chart."""
    types = _col_type_map(profile)
    num_cols = _numerical_columns(profile)
    ct = request.chart_type

    if ct == "heatmap":
        target_cols = [c for c in (request.columns or num_cols) if types.get(c) == "numerical"]
        if len(target_cols) < 2:
            raise DatasetValidationError(
                "A correlation heatmap requires at least 2 numerical columns."
            )
        return _build_correlation_heatmap(df, target_cols, chart_id="custom:heatmap")

    if ct == "histogram":
        col = request.x_column or request.y_column
        if not col or col not in types:
            raise DatasetValidationError("Please select a valid numerical column for the histogram.")
        if types[col] != "numerical":
            raise DatasetValidationError(
                f"Cannot create a histogram for {types[col]} column '{col}'. Select a numerical column."
            )
        return _build_histogram_chart(df, col, bins=request.bins, chart_id=f"custom:hist:{col}")

    if ct in ("box", "violin"):
        y_col = request.y_column or request.x_column
        if not y_col or y_col not in types or types[y_col] != "numerical":
            raise DatasetValidationError(
                f"A {ct} plot requires a numerical Y-axis column."
            )
        x_col = request.x_column if (request.x_column and request.x_column != y_col) else None
        if x_col and types.get(x_col) not in ("categorical", "boolean"):
            raise DatasetValidationError(
                f"Grouping column '{x_col}' must be categorical or boolean for a {ct} plot."
            )
        return _build_box_or_violin_chart(df, y_col, chart_type=ct, x_col=x_col, chart_id=f"custom:{ct}:{y_col}")

    if ct == "scatter":
        if not request.x_column or not request.y_column:
            raise DatasetValidationError("Scatter plots require both X and Y numerical columns.")
        if types.get(request.x_column) != "numerical" or types.get(request.y_column) != "numerical":
            raise DatasetValidationError(
                "Scatter plots require two numerical columns (identifiers and text categories are excluded)."
            )
        return _build_scatter_chart(
            df,
            request.x_column,
            request.y_column,
            chart_id=f"custom:scatter:{request.x_column}:{request.y_column}",
        )

    if ct in ("line", "area"):
        if not request.x_column or not request.y_column:
            raise DatasetValidationError(f"{ct.capitalize()} charts require both X and Y columns.")
        if types.get(request.y_column) != "numerical":
            raise DatasetValidationError(f"Y column '{request.y_column}' must be numerical.")
        if types.get(request.x_column) == "datetime":
            return _build_timeseries_chart(
                df,
                request.x_column,
                request.y_column,
                chart_type=ct,
                aggregation=request.aggregation,
                chart_id=f"custom:{ct}:{request.x_column}:{request.y_column}",
            )
        if types.get(request.x_column) in ("categorical", "numerical"):
            return _build_category_chart(
                df,
                request.x_column,
                chart_type=ct,
                y_col=request.y_column,
                aggregation=request.aggregation,
                chart_id=f"custom:{ct}:{request.x_column}:{request.y_column}",
            )
        raise DatasetValidationError(
            f"Column '{request.x_column}' ({types.get(request.x_column)}) is not suitable as an X-axis."
        )

    # bar, horizontal_bar, pie, donut
    if not request.x_column or request.x_column not in types:
        raise DatasetValidationError("Please select a valid category column.")
    if types[request.x_column] in ("identifier", "text") and not request.y_column:
        raise DatasetValidationError(
            f"Column '{request.x_column}' is classified as {types[request.x_column]} and is not suitable for a {ct} chart."
        )
    if request.y_column and types.get(request.y_column) != "numerical":
        raise DatasetValidationError(f"Value column '{request.y_column}' must be numerical.")

    return _build_category_chart(
        df,
        request.x_column,
        chart_type=ct,
        y_col=request.y_column,
        aggregation=request.aggregation,
        chart_id=f"custom:{ct}:{request.x_column}:{request.y_column or 'count'}",
    )
