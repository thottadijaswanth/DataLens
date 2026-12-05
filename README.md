# DataLens

**Turn Raw Data Into Clear Insights**

DataLens is a zero-budget, open-source, responsive web application for automated data analytics and intelligence. Users—including beginners with no programming or statistical background—can upload CSV or Excel datasets, inspect automated data profiles and quality scores, preview and undo cleaning operations, explore automatically selected visualizations, read deterministic plain-language insights, run hypothesis tests, train leakage-safe Scikit-learn models, and export cleaned datasets or PDF reports.

**Live Application:** [https://datalens-y9zm.onrender.com/](https://datalens-y9zm.onrender.com/)

## Key Capabilities

- **Two Operating Modes:** **Automatic Mode** (guided defaults and plain-language explanations) and **Expert Mode** (manual cleaning controls, outlier methods, custom charts, statistical parameters, and ML hyperparameters) powered by the same backend engine.
- **Validated Ingestion & Profiling:** CSV encoding/delimiter detection, multi-sheet Excel (`xlsx`/`xls`) support, semantic column classification (`numerical`, `categorical`, `boolean`, `datetime`, `text`, `identifier`), and paginated table previews with configurable upload limits (`DATALENS_MAX_UPLOAD_SIZE_MB=50`).
- **Transparent Data Quality & Undoable Cleaning:** Weighted 0–100 quality score, IQR and Z-score outlier flagging (never deleted automatically), dry-run change previews, immutable original snapshots, and full Undo / Redo / Reset history.
- **Visualizations & Deterministic Insights:** 11 chart types (Recharts + custom SVG Box, Violin, and Correlation Heatmap) and statistically tested rule-based insights that separate observations from interpretations.
- **Advanced Statistics & Optional Machine Learning:** Descriptive stats + percentiles, Pearson & Spearman correlations, Independent/Paired t-tests, Chi-square, One-way ANOVA with assumption checks, and Scikit-learn classification/regression pipelines fit strictly on training splits.
- **Reports & Export:** Download cleaned datasets as CSV or XLSX, or compile a formatted ReportLab PDF analytical report with embedded vector charts.
- **Responsive Web + Optional PWA:** Works across desktop, tablet, and mobile browsers with optional PWA shell installation.

## Technology Stack (100% Open Source, Zero Paid APIs)

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide React
- **Backend:** Python 3.12, FastAPI, Uvicorn, Pandas, NumPy, SciPy, Statsmodels, Scikit-learn, OpenPyXL, xlrd, ReportLab, SQLite
- **Testing:** Pytest, Vitest, React Testing Library

## Local Development Setup

### 1. Start the Backend (FastAPI + Uvicorn)

```powershell
cd c:\Projects\DataLens\backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
```

### 2. Start the Frontend (React + Vite)

```powershell
cd c:\Projects\DataLens\frontend
npm run dev -- --host 127.0.0.1 --port 5173
```

Open `http://127.0.0.1:5173/` in your browser.

### Accessing from Android Smartphones & Tablets (Same Wi-Fi)

Vite is configured with `host: true` and proxies `/api` requests internally to `127.0.0.1:8000`, so mobile browsers on the same local network can access DataLens with zero extra setup:
1. Find your Windows PC's local IPv4 address (`ipconfig`).
2. On your Android phone or tablet browser, open `http://<YOUR-PC-IPV4>:5173/`.
3. Optional: Use your browser's **Add to Home Screen / Install App** prompt to install DataLens as a PWA.

### Zero-Budget Deployment Evaluation

See [docs/deployment.md](docs/deployment.md) for the verified evaluation of free cloud hosting tiers, credit card requirements, RAM/CPU/storage limits, and why local hosting is retained as the primary zero-cost deployment.

### 3. Run Automated Tests & Production Build

```powershell
# Backend test suite
cd c:\Projects\DataLens\backend
.\.venv\Scripts\pytest.exe -v

# Frontend test suite & production build
cd c:\Projects\DataLens\frontend
npm test
npm run build
```
