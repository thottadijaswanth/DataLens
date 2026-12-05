"""CSV, Excel, and ReportLab PDF report generation with embedded vector charts."""

from __future__ import annotations

from datetime import datetime, timezone
from io import BytesIO
from typing import Any

import pandas as pd
from reportlab.graphics.charts.barcharts import HorizontalBarChart, VerticalBarChart
from reportlab.graphics.charts.linecharts import HorizontalLineChart
from reportlab.graphics.charts.lineplots import LinePlot
from reportlab.graphics.charts.piecharts import Pie
from reportlab.graphics.shapes import Drawing, Line, Rect, String
from reportlab.graphics.widgets.markers import makeMarker
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from app.schemas.advanced import MLTrainResponse
from app.schemas.analytics import ChartConfigSpec, InsightsResponse
from app.schemas.cleaning import CleaningHistoryResponse, QualityAnalysisResponse
from app.schemas.dataset import DatasetProfile


INDIGO_DARK = colors.HexColor("#312e81")
INDIGO_PRIMARY = colors.HexColor("#3730a3")
BLUE_SECONDARY = colors.HexColor("#2563eb")
TEAL_ACCENT = colors.HexColor("#0d9488")
SLATE_DARK = colors.HexColor("#1e293b")
SLATE_MUTED = colors.HexColor("#475569")
SLATE_LIGHT = colors.HexColor("#f1f5f9")
BORDER_GRAY = colors.HexColor("#cbd5e1")

PALETTE = [
    INDIGO_PRIMARY,
    BLUE_SECONDARY,
    TEAL_ACCENT,
    colors.HexColor("#d97706"),
    colors.HexColor("#059669"),
    colors.HexColor("#7c3aed"),
]


def export_dataframe_csv(df: pd.DataFrame) -> bytes:
    """Serialize working DataFrame to UTF-8 CSV bytes."""
    buf = BytesIO()
    df.to_csv(buf, index=False, encoding="utf-8-sig")
    return buf.getvalue()


def export_dataframe_excel(df: pd.DataFrame, sheet_name: str = "CleanedData") -> bytes:
    """Serialize working DataFrame to XLSX bytes safely (stripping timezones for Excel compatibility)."""
    clean_df = df.copy()
    for col in clean_df.columns:
        if pd.api.types.is_datetime64_any_dtype(clean_df[col]):
            try:
                if getattr(clean_df[col].dt, "tz", None) is not None:
                    clean_df[col] = clean_df[col].dt.tz_localize(None)
            except Exception:
                clean_df[col] = clean_df[col].astype(str)

    buf = BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        clean_df.to_excel(writer, sheet_name=sheet_name[:31] or "CleanedData", index=False)
    return buf.getvalue()


def _styled_table(
    rows: list[list[Any]],
    col_widths: list[float] | None = None,
) -> Table:
    tbl = Table(rows, colWidths=col_widths, repeatRows=1)
    tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), INDIGO_DARK),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, 0), 8.5),
                ("FONTNAME", (0, 1), (-1, -1), "Helvetica"),
                ("FONTSIZE", (0, 1), (-1, -1), 8),
                ("TEXTCOLOR", (0, 1), (-1, -1), SLATE_DARK),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SLATE_LIGHT]),
                ("GRID", (0, 0), (-1, -1), 0.4, BORDER_GRAY),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 6),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    return tbl


def _trunc(val: Any, max_len: int = 16) -> str:
    s = str(val)
    return s if len(s) <= max_len else s[: max_len - 1] + "…"


def build_vector_chart_drawing(chart: ChartConfigSpec) -> Drawing | None:
    """Render a crisp vector ReportLab Drawing for supported DataLens chart specs."""
    width, height = 470, 185
    drawing = Drawing(width, height)

    if chart.chart_type in ("bar", "histogram") and chart.data:
        items = chart.data[:10]
        vals = [float(d.get("value", 0) or 0) for d in items]
        labels = [_trunc(d.get("name", ""), 11) for d in items]
        bc = VerticalBarChart()
        bc.x = 48
        bc.y = 32
        bc.height = 132
        bc.width = 400
        bc.data = [vals]
        bc.categoryAxis.categoryNames = labels
        bc.categoryAxis.labels.fontSize = 7
        bc.categoryAxis.labels.angle = 20 if len(labels) > 5 else 0
        bc.valueAxis.labels.fontSize = 7
        bc.valueAxis.valueMin = min(0.0, min(vals))
        bc.bars[0].fillColor = BLUE_SECONDARY if chart.chart_type == "histogram" else INDIGO_PRIMARY
        bc.bars[0].strokeColor = colors.white
        drawing.add(bc)
        return drawing

    if chart.chart_type == "horizontal_bar" and chart.data:
        items = list(reversed(chart.data[:8]))
        vals = [float(d.get("value", 0) or 0) for d in items]
        labels = [_trunc(d.get("name", ""), 14) for d in items]
        hbc = HorizontalBarChart()
        hbc.x = 95
        hbc.y = 24
        hbc.height = 140
        hbc.width = 350
        hbc.data = [vals]
        hbc.categoryAxis.categoryNames = labels
        hbc.categoryAxis.labels.fontSize = 7
        hbc.valueAxis.labels.fontSize = 7
        hbc.valueAxis.valueMin = min(0.0, min(vals))
        hbc.bars[0].fillColor = TEAL_ACCENT
        drawing.add(hbc)
        return drawing

    if chart.chart_type in ("line", "area") and chart.data:
        items = chart.data[:20]
        vals = [float(d.get("value", 0) or 0) for d in items]
        labels = [_trunc(d.get("name", ""), 10) for d in items]
        lc = HorizontalLineChart()
        lc.x = 48
        lc.y = 32
        lc.height = 132
        lc.width = 400
        lc.data = [vals]
        lc.categoryAxis.categoryNames = labels
        lc.categoryAxis.labels.fontSize = 6.5
        lc.categoryAxis.labels.angle = 25 if len(labels) > 6 else 0
        lc.valueAxis.labels.fontSize = 7
        lc.lines[0].strokeColor = INDIGO_PRIMARY
        lc.lines[0].strokeWidth = 2
        drawing.add(lc)
        return drawing

    if chart.chart_type in ("pie", "donut") and chart.data:
        items = chart.data[:6]
        vals = [max(0.0, float(d.get("value", 0) or 0)) for d in items]
        if sum(vals) <= 0:
            return None
        pie = Pie()
        pie.x = 80
        pie.y = 22
        pie.width = 135
        pie.height = 135
        pie.data = vals
        pie.labels = [_trunc(f"{d.get('name', '')} ({d.get('percentage', '')}%)", 18) for d in items]
        pie.sideLabels = True
        pie.slices.strokeWidth = 0.5
        pie.slices.fontSize = 7
        for idx in range(len(items)):
            pie.slices[idx].fillColor = PALETTE[idx % len(PALETTE)]
        drawing.add(pie)
        return drawing

    if chart.chart_type == "scatter" and chart.data:
        pts = [(float(d["x"]), float(d["y"])) for d in chart.data[:150] if "x" in d and "y" in d]
        if len(pts) < 2:
            return None
        lp = LinePlot()
        lp.x = 50
        lp.y = 28
        lp.height = 136
        lp.width = 395
        lp.data = [pts]
        lp.joinedLines = 0
        lp.lines[0].symbol = makeMarker("Circle")
        lp.lines[0].symbol.size = 3.5
        lp.lines[0].symbol.fillColor = TEAL_ACCENT
        lp.lines[0].strokeColor = TEAL_ACCENT
        lp.xValueAxis.labels.fontSize = 7
        lp.yValueAxis.labels.fontSize = 7
        drawing.add(lp)
        return drawing

    if chart.chart_type == "heatmap" and chart.heatmap_matrix:
        cols = chart.heatmap_matrix.get("columns", [])[:6]
        mat = chart.heatmap_matrix.get("matrix", [])
        n = len(cols)
        if n < 2:
            return None
        left_pad = 85
        top_y = 155
        cell_w = min(56, int(350 / n))
        cell_h = min(22, int(130 / n))
        for c_idx, col_name in enumerate(cols):
            drawing.add(
                String(
                    left_pad + c_idx * cell_w + cell_w / 2,
                    top_y + 6,
                    _trunc(col_name, 8),
                    fontSize=6.5,
                    textAnchor="middle",
                    fillColor=SLATE_DARK,
                )
            )
        for r_idx, row_name in enumerate(cols):
            y = top_y - (r_idx + 1) * cell_h
            drawing.add(
                String(
                    left_pad - 5,
                    y + cell_h / 2 - 2,
                    _trunc(row_name, 12),
                    fontSize=6.5,
                    textAnchor="end",
                    fillColor=SLATE_DARK,
                )
            )
            for c_idx in range(n):
                val = mat[r_idx][c_idx]
                x = left_pad + c_idx * cell_w
                if val is None:
                    fill = SLATE_LIGHT
                    txt_col = SLATE_MUTED
                    label = "—"
                else:
                    alpha = 0.15 + min(1.0, abs(val)) * 0.65
                    fill = (
                        colors.Color(0.21, 0.19, 0.64, alpha=alpha)
                        if val >= 0
                        else colors.Color(0.88, 0.11, 0.28, alpha=alpha)
                    )
                    txt_col = colors.white if abs(val) > 0.5 else SLATE_DARK
                    label = f"{val:.2f}"
                drawing.add(Rect(x, y, cell_w - 2, cell_h - 2, fillColor=fill, strokeColor=colors.white, strokeWidth=0.5))
                drawing.add(
                    String(
                        x + (cell_w - 2) / 2,
                        y + cell_h / 2 - 2.5,
                        label,
                        fontSize=6.5,
                        textAnchor="middle",
                        fillColor=txt_col,
                    )
                )
        return drawing

    if chart.chart_type in ("box", "violin") and chart.box_stats:
        groups = chart.box_stats[:6]
        g_min = min(float(g["min"]) for g in groups)
        g_max = max(float(g["max"]) for g in groups)
        span = (g_max - g_min) or 1.0
        y_bot, y_top = 28, 162

        def _sy(v: float) -> float:
            return y_bot + ((v - g_min) / span) * (y_top - y_bot)

        drawing.add(Line(50, y_bot, 50, y_top, strokeColor=BORDER_GRAY, strokeWidth=0.8))
        drawing.add(String(44, y_bot, f"{g_min:.1f}", fontSize=6.5, textAnchor="end", fillColor=SLATE_MUTED))
        drawing.add(String(44, y_top - 4, f"{g_max:.1f}", fontSize=6.5, textAnchor="end", fillColor=SLATE_MUTED))

        step = 390 / max(1, len(groups))
        for idx, grp in enumerate(groups):
            cx = 65 + idx * step + step / 2
            y_wl = _sy(float(grp["whisker_low"]))
            y_wh = _sy(float(grp["whisker_high"]))
            y_q1 = _sy(float(grp["q1"]))
            y_q3 = _sy(float(grp["q3"]))
            y_med = _sy(float(grp["median"]))
            drawing.add(Line(cx, y_wl, cx, y_wh, strokeColor=SLATE_MUTED, strokeWidth=1))
            drawing.add(Line(cx - 8, y_wl, cx + 8, y_wl, strokeColor=SLATE_MUTED, strokeWidth=1))
            drawing.add(Line(cx - 8, y_wh, cx + 8, y_wh, strokeColor=SLATE_MUTED, strokeWidth=1))
            drawing.add(
                Rect(
                    cx - 12,
                    y_q1,
                    24,
                    max(2.0, y_q3 - y_q1),
                    fillColor=colors.HexColor("#e0e7ff"),
                    strokeColor=INDIGO_PRIMARY,
                    strokeWidth=1.2,
                )
            )
            drawing.add(Line(cx - 12, y_med, cx + 12, y_med, strokeColor=TEAL_ACCENT, strokeWidth=2))
            drawing.add(
                String(
                    cx,
                    12,
                    _trunc(grp["group"], 11),
                    fontSize=6.8,
                    textAnchor="middle",
                    fillColor=SLATE_DARK,
                )
            )
        return drawing

    return None


def generate_pdf_report(
    *,
    profile: DatasetProfile,
    quality: QualityAnalysisResponse,
    history: CleaningHistoryResponse,
    charts: list[ChartConfigSpec],
    insights: InsightsResponse,
    ml_result: MLTrainResponse | None,
) -> bytes:
    """Compile a comprehensive 12-section analytical PDF report using ReportLab."""
    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=letter,
        leftMargin=0.65 * inch,
        rightMargin=0.65 * inch,
        topMargin=0.7 * inch,
        bottomMargin=0.65 * inch,
        title=f"DataLens Report - {profile.overview.dataset_name}",
        author="DataLens Automated Analytics Platform",
    )

    styles = getSampleStyleSheet()
    h1_style = ParagraphStyle(
        "DLSectionHeading",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=12.5,
        textColor=INDIGO_DARK,
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "DLBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=13,
        textColor=SLATE_DARK,
        spaceAfter=4,
    )
    muted_style = ParagraphStyle(
        "DLMuted",
        parent=styles["Normal"],
        fontName="Helvetica-Oblique",
        fontSize=8,
        leading=11,
        textColor=SLATE_MUTED,
        spaceAfter=4,
    )

    story: list[Any] = []
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")

    # 1. DataLens Branding Header
    brand_tbl = Table(
        [
            [
                Paragraph(
                    "<font size=16><b>DataLens</b></font><br/>"
                    "<font size=9>Turn Raw Data Into Clear Insights — Automated Analytical Report</font>",
                    ParagraphStyle("BrandLeft", parent=styles["Normal"], textColor=colors.white, leading=16),
                ),
                Paragraph(
                    f"<font size=8.5><b>Dataset:</b> {profile.overview.dataset_name}<br/>"
                    f"<b>Generated:</b> {generated_at}</font>",
                    ParagraphStyle("BrandRight", parent=styles["Normal"], textColor=colors.white, alignment=2, leading=12),
                ),
            ]
        ],
        colWidths=[4.3 * inch, 2.9 * inch],
    )
    brand_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), INDIGO_PRIMARY),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 12),
                ("RIGHTPADDING", (0, 0), (-1, -1), 12),
                ("TOPPADDING", (0, 0), (-1, -1), 10),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
            ]
        )
    )
    story.append(brand_tbl)
    story.append(Spacer(1, 10))

    # 2. Dataset Overview & 3. Dataset Dimensions
    story.append(Paragraph("1. Dataset Overview & Dimensions", h1_style))
    ov = profile.overview
    comp = history.comparison
    dim_rows = [
        ["Metric", "Original Upload", "Current Working Dataset"],
        ["Rows", f"{comp.original_rows:,}", f"{comp.working_rows:,}"],
        ["Columns", f"{comp.original_columns}", f"{comp.working_columns}"],
        ["Total Cells", f"{comp.original_rows * comp.original_columns:,}", f"{ov.total_cells:,}"],
        ["Memory Footprint", "—", ov.memory_formatted],
        ["Format / Source", ov.file_format.upper(), ov.selected_sheet or ov.encoding or "Standard"],
    ]
    story.append(_styled_table(dim_rows, [2.2 * inch, 2.4 * inch, 2.6 * inch]))
    story.append(Spacer(1, 6))

    type_summary = ", ".join(
        f"{k.capitalize()}: {v}" for k, v in profile.type_counts.items() if v > 0
    )
    story.append(Paragraph(f"<b>Detected Semantic Column Types:</b> {type_summary}", body_style))

    # 4. Data Quality Summary
    story.append(Paragraph("2. Data Quality Summary", h1_style))
    sc = quality.score
    story.append(
        Paragraph(
            f"<b>Overall Quality Score:</b> {sc.overall_score} / 100 ({sc.grade}) — {sc.methodology_summary}",
            body_style,
        )
    )
    factor_rows = [["Quality Factor", "Weight", "Score", "Contribution", "Explanation"]]
    for f in sc.factors:
        factor_rows.append(
            [
                f.name,
                f"{int(f.weight * 100)}%",
                f"{f.score}%",
                f"+{f.weighted_contribution}",
                Paragraph(f.explanation, ParagraphStyle("Wrap", fontSize=7.5, leading=10)),
            ]
        )
    story.append(_styled_table(factor_rows, [1.4 * inch, 0.65 * inch, 0.7 * inch, 0.85 * inch, 3.6 * inch]))

    # 5. Missing-Value Analysis & 6. Duplicate Analysis
    story.append(Paragraph("3. Missing-Value & Duplicate Analysis", h1_style))
    story.append(
        Paragraph(
            f"<b>Overall Missing Cells:</b> {sc.missing_percentage}% | "
            f"<b>Exact Duplicate Rows:</b> {quality.duplicate_row_count:,} ({sc.duplicate_percentage}%)",
            body_style,
        )
    )
    if quality.duplicate_identifier_columns:
        story.append(
            Paragraph(
                f"<b>Duplicate Identifiers Detected In:</b> {', '.join(quality.duplicate_identifier_columns)}",
                body_style,
            )
        )

    missing_cols = [c for c in profile.columns if c.missing_count > 0]
    if missing_cols:
        miss_rows = [["Column", "Semantic Type", "Non-Null", "Missing Count", "Missing %"]]
        for c in missing_cols[:15]:
            miss_rows.append(
                [c.name, c.semantic_type, f"{c.non_null_count:,}", f"{c.missing_count:,}", f"{c.missing_percentage}%"]
            )
        story.append(_styled_table(miss_rows, [2.0 * inch, 1.3 * inch, 1.3 * inch, 1.3 * inch, 1.3 * inch]))
    else:
        story.append(Paragraph("No missing values remain in the current working dataset.", body_style))

    # 7. Cleaning Operations Performed
    story.append(Paragraph("4. Cleaning Operations Performed", h1_style))
    active_ops = [op for op in history.operations if op.is_active]
    if active_ops:
        clean_rows = [["Step", "Operation", "Summary", "Rows", "Score Delta"]]
        for op in active_ops:
            clean_rows.append(
                [
                    str(op.step_index),
                    op.operation_label,
                    Paragraph(op.summary, ParagraphStyle("CleanWrap", fontSize=7.5, leading=10)),
                    f"{op.rows_before} -> {op.rows_after}",
                    f"{op.quality_before} -> {op.quality_after}",
                ]
            )
        story.append(_styled_table(clean_rows, [0.45 * inch, 1.8 * inch, 2.75 * inch, 1.0 * inch, 1.2 * inch]))
    else:
        story.append(Paragraph("No cleaning transformations have been applied to the working dataset.", body_style))

    # 8. Descriptive Statistics
    story.append(Paragraph("5. Descriptive Statistics", h1_style))
    num_cols = [c for c in profile.columns if c.semantic_type == "numerical" and c.numeric_stats]
    if num_cols:
        stat_rows = [["Column", "Mean", "Median", "Std Dev", "Min", "Q1", "Q3", "Max"]]
        for c in num_cols[:12]:
            ns = c.numeric_stats
            assert ns is not None
            stat_rows.append(
                [
                    _trunc(c.name, 16),
                    f"{ns.mean:.2f}" if ns.mean is not None else "—",
                    f"{ns.median:.2f}" if ns.median is not None else "—",
                    f"{ns.std:.2f}" if ns.std is not None else "—",
                    f"{ns.min:.2f}" if ns.min is not None else "—",
                    f"{ns.q1:.2f}" if ns.q1 is not None else "—",
                    f"{ns.q3:.2f}" if ns.q3 is not None else "—",
                    f"{ns.max:.2f}" if ns.max is not None else "—",
                ]
            )
        story.append(_styled_table(stat_rows, [1.5 * inch, 0.8 * inch, 0.8 * inch, 0.85 * inch, 0.8 * inch, 0.8 * inch, 0.8 * inch, 0.85 * inch]))
    else:
        story.append(Paragraph("No numerical columns available for numeric summary statistics.", body_style))

    # 9. Visualizations
    story.append(Paragraph("6. Visualizations", h1_style))
    embedded_count = 0
    for chart in charts[:4]:
        drawing = build_vector_chart_drawing(chart)
        if drawing is not None:
            story.append(Paragraph(f"<b>{chart.title}</b> — {chart.subtitle}", body_style))
            story.append(drawing)
            story.append(Spacer(1, 6))
            embedded_count += 1
    if embedded_count == 0:
        story.append(Paragraph("No visual charts could be embedded for this dataset's column types.", body_style))

    # 10. Key Insights
    story.append(Paragraph("7. Key Automated Insights", h1_style))
    if insights.insights:
        for ins in insights.insights[:8]:
            story.append(
                Paragraph(
                    f"<b>• {ins.title}:</b> {ins.finding} <i>({ins.evidence})</i><br/>"
                    f"<font size=8 color='#475569'>Interpretation: {ins.interpretation}</font>",
                    body_style,
                )
            )
    else:
        story.append(Paragraph("No notable anomalies, trends, or statistically tested associations were flagged.", body_style))

    # 11. Optional Machine Learning Results
    story.append(Paragraph("8. Machine Learning Analysis (Optional)", h1_style))
    if ml_result and ml_result.results:
        story.append(
            Paragraph(
                f"<b>Target:</b> {ml_result.target_column} ({ml_result.task_type}) | "
                f"<b>Train/Test Split:</b> {ml_result.train_rows}/{ml_result.test_rows} rows | "
                f"<b>Features:</b> {', '.join(ml_result.features_used)}",
                body_style,
            )
        )
        ml_rows = [["Model", "Test Score", "CV Mean", "Train Score"]]
        for r in ml_result.results:
            metric_lbl = (
                f"Acc {r.metrics.get('accuracy', 0):.3f} | F1 {r.metrics.get('f1_score', 0):.3f}"
                if r.task_type == "classification"
                else f"R2 {r.metrics.get('r2', 0):.3f} | RMSE {r.metrics.get('rmse', 0):.2f}"
            )
            ml_rows.append(
                [
                    r.model_name,
                    metric_lbl,
                    f"{r.cv_mean:.3f}" if r.cv_mean is not None else "—",
                    f"{r.train_score:.3f}",
                ]
            )
        story.append(_styled_table(ml_rows, [2.1 * inch, 2.5 * inch, 1.3 * inch, 1.3 * inch]))
        story.append(Spacer(1, 4))
        story.append(Paragraph(ml_result.limitations_note, muted_style))
    else:
        story.append(
            Paragraph(
                "No machine learning models were trained on this dataset yet. Visit the Machine Learning workspace to train models.",
                body_style,
            )
        )

    # 12. Limitations & Analytical Notes
    story.append(Paragraph("9. Limitations & Methodological Notes", h1_style))
    notes = [
        "All summaries, quality scores, statistical tests, and insights are generated deterministically using Pandas, NumPy, SciPy, and Scikit-learn (no external generative AI APIs).",
        "Statistical correlation and group differences measure association within the observed sample and do not establish causation.",
        "Outliers are flagged using statistical fences (IQR or Z-score) for human review; extreme values may represent valid domain events rather than errors.",
        "Original uploaded data remains unmodified; exported datasets and statistics reflect the current working dataset.",
    ]
    for note in notes:
        story.append(Paragraph(f"• {note}", body_style))

    def _page_footer(canvas_obj, _doc):
        canvas_obj.saveState()
        canvas_obj.setFont("Helvetica", 7.5)
        canvas_obj.setFillColor(SLATE_MUTED)
        canvas_obj.drawString(0.65 * inch, 0.42 * inch, "DataLens — Automated Data Analytics & Intelligence Platform")
        canvas_obj.drawRightString(letter[0] - 0.65 * inch, 0.42 * inch, f"Page {canvas_obj.getPageNumber()}")
        canvas_obj.restoreState()

    doc.build(story, onFirstPage=_page_footer, onLaterPages=_page_footer)
    return buf.getvalue()
