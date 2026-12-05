# DataLens Architecture Overview

## Separation of Concerns

- `backend/app/api/`: FastAPI REST routers (`health.py`, `datasets.py`, `cleaning.py`, `analytics.py`, `advanced.py`, `reports.py`).
- `backend/app/analytics/`: Ingestion, encoding/delimiter detection, validation, and automated profiling (`ingestion.py`, `profiler.py`).
- `backend/app/cleaning/`: Quality scoring, outlier detection (IQR & Z-score), recommendation generation, and undoable transformations (`quality.py`, `operations.py`).
- `backend/app/visualization/`: Automatic chart selection and custom chart validation (`engine.py`).
- `backend/app/insights/`: Deterministic, statistically tested plain-language insight generator (`engine.py`).
- `backend/app/statistics/`: Descriptive statistics, Pearson/Spearman matrices, and assumption-checked hypothesis tests (`engine.py`).
- `backend/app/machine_learning/`: Leakage-safe Scikit-learn `Pipeline` + `ColumnTransformer` training and evaluation (`engine.py`).
- `backend/app/reports/`: CSV, OpenPyXL Excel, and ReportLab vector-chart PDF generation (`generator.py`).
- `backend/app/database/`: SQLite metadata, cleaning history, activity logs, and report export tracking (`sqlite.py`).
- `storage/datasets/{uuid}/`: Private per-dataset storage holding `raw_upload.*`, immutable `original.pkl`, `working.pkl`, `history/step_*.pkl`, and `ml_latest.json`. Never exposed statically.
