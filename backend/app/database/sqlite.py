"""SQLite database initialization, health verification, and metadata persistence."""

import json
import sqlite3
from pathlib import Path
from typing import Any


def get_connection(db_path: Path) -> sqlite3.Connection:
    """Open a SQLite connection with row dictionary access and foreign keys enabled."""
    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


def init_db(db_path: Path) -> None:
    """Initialize metadata tables and lightweight schema migrations for DataLens."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with get_connection(db_path) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS app_metadata (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            """
        )
        conn.execute(
            """
            INSERT OR IGNORE INTO app_metadata (key, value)
            VALUES ('schema_version', '3');
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS datasets (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                file_format TEXT NOT NULL,
                file_size_bytes INTEGER NOT NULL,
                raw_filename TEXT NOT NULL,
                encoding TEXT,
                delimiter TEXT,
                has_header INTEGER NOT NULL DEFAULT 1,
                selected_sheet TEXT,
                available_sheets_json TEXT NOT NULL DEFAULT '[]',
                row_count INTEGER NOT NULL,
                column_count INTEGER NOT NULL,
                total_cells INTEGER NOT NULL,
                memory_bytes INTEGER NOT NULL,
                quality_score REAL,
                current_step_index INTEGER NOT NULL DEFAULT 0,
                profile_json TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            """
        )

        # Safe additive migration if Phase 2 DB already exists on disk
        existing_cols = {
            row["name"]
            for row in conn.execute("PRAGMA table_info(datasets);").fetchall()
        }
        if "quality_score" not in existing_cols:
            conn.execute("ALTER TABLE datasets ADD COLUMN quality_score REAL;")
        if "current_step_index" not in existing_cols:
            conn.execute(
                "ALTER TABLE datasets ADD COLUMN current_step_index INTEGER NOT NULL DEFAULT 0;"
            )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS activity_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dataset_id TEXT,
                action TEXT NOT NULL,
                details TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS cleaning_operations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dataset_id TEXT NOT NULL,
                step_index INTEGER NOT NULL,
                operation TEXT NOT NULL,
                operation_label TEXT NOT NULL,
                column_name TEXT,
                params_json TEXT NOT NULL DEFAULT '{}',
                summary TEXT NOT NULL,
                rows_before INTEGER NOT NULL,
                rows_after INTEGER NOT NULL,
                columns_before INTEGER NOT NULL,
                columns_after INTEGER NOT NULL,
                quality_before REAL NOT NULL,
                quality_after REAL NOT NULL,
                is_active INTEGER NOT NULL DEFAULT 1,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS rejected_recommendations (
                dataset_id TEXT NOT NULL,
                recommendation_id TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (dataset_id, recommendation_id)
            );
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS report_exports (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                dataset_id TEXT NOT NULL,
                export_format TEXT NOT NULL,
                filename TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            """
        )
        conn.commit()


def check_database(db_path: Path) -> tuple[bool, str]:
    """Verify SQLite connectivity and return (is_connected, engine_version)."""
    try:
        with get_connection(db_path) as conn:
            row = conn.execute("SELECT sqlite_version() AS version;").fetchone()
            version = row["version"] if row else "unknown"
            return True, f"SQLite {version}"
    except sqlite3.Error:
        return False, "SQLite unavailable"


def insert_dataset(db_path: Path, record: dict[str, Any]) -> None:
    """Insert a newly uploaded dataset metadata record."""
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO datasets (
                id, name, file_format, file_size_bytes, raw_filename,
                encoding, delimiter, has_header, selected_sheet,
                available_sheets_json, row_count, column_count,
                total_cells, memory_bytes, quality_score, current_step_index,
                profile_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
            """,
            (
                record["id"],
                record["name"],
                record["file_format"],
                record["file_size_bytes"],
                record["raw_filename"],
                record.get("encoding"),
                record.get("delimiter"),
                1 if record.get("has_header", True) else 0,
                record.get("selected_sheet"),
                json.dumps(record.get("available_sheets", [])),
                record["row_count"],
                record["column_count"],
                record["total_cells"],
                record["memory_bytes"],
                record.get("quality_score"),
                record.get("current_step_index", 0),
                record["profile_json"],
                record["created_at"],
                record["updated_at"],
            ),
        )
        conn.commit()


def update_dataset_profile(
    db_path: Path,
    dataset_id: str,
    *,
    selected_sheet: str | None,
    has_header: bool,
    row_count: int,
    column_count: int,
    total_cells: int,
    memory_bytes: int,
    quality_score: float | None,
    current_step_index: int | None = None,
    profile_json: str,
    updated_at: str,
) -> None:
    """Update dataset dimensions, quality score, and cached profile."""
    with get_connection(db_path) as conn:
        if current_step_index is None:
            conn.execute(
                """
                UPDATE datasets
                SET selected_sheet = ?,
                    has_header = ?,
                    row_count = ?,
                    column_count = ?,
                    total_cells = ?,
                    memory_bytes = ?,
                    quality_score = ?,
                    profile_json = ?,
                    updated_at = ?
                WHERE id = ?;
                """,
                (
                    selected_sheet,
                    1 if has_header else 0,
                    row_count,
                    column_count,
                    total_cells,
                    memory_bytes,
                    quality_score,
                    profile_json,
                    updated_at,
                    dataset_id,
                ),
            )
        else:
            conn.execute(
                """
                UPDATE datasets
                SET selected_sheet = ?,
                    has_header = ?,
                    row_count = ?,
                    column_count = ?,
                    total_cells = ?,
                    memory_bytes = ?,
                    quality_score = ?,
                    current_step_index = ?,
                    profile_json = ?,
                    updated_at = ?
                WHERE id = ?;
                """,
                (
                    selected_sheet,
                    1 if has_header else 0,
                    row_count,
                    column_count,
                    total_cells,
                    memory_bytes,
                    quality_score,
                    current_step_index,
                    profile_json,
                    updated_at,
                    dataset_id,
                ),
            )
        conn.commit()


def get_dataset_record(db_path: Path, dataset_id: str) -> dict[str, Any] | None:
    """Fetch a single dataset metadata row by ID."""
    with get_connection(db_path) as conn:
        row = conn.execute(
            "SELECT * FROM datasets WHERE id = ?;",
            (dataset_id,),
        ).fetchone()
    if row is None:
        return None
    return _row_to_dataset_dict(row)


def list_dataset_records(db_path: Path) -> list[dict[str, Any]]:
    """Return all dataset metadata records ordered by most recently updated."""
    with get_connection(db_path) as conn:
        rows = conn.execute(
            "SELECT * FROM datasets ORDER BY updated_at DESC, created_at DESC;"
        ).fetchall()
    return [_row_to_dataset_dict(row) for row in rows]


def delete_dataset_record(db_path: Path, dataset_id: str) -> bool:
    """Delete dataset metadata and related cleaning/activity/export logs. Returns True if deleted."""
    with get_connection(db_path) as conn:
        conn.execute("DELETE FROM activity_logs WHERE dataset_id = ?;", (dataset_id,))
        conn.execute("DELETE FROM cleaning_operations WHERE dataset_id = ?;", (dataset_id,))
        conn.execute("DELETE FROM rejected_recommendations WHERE dataset_id = ?;", (dataset_id,))
        conn.execute("DELETE FROM report_exports WHERE dataset_id = ?;", (dataset_id,))
        cursor = conn.execute("DELETE FROM datasets WHERE id = ?;", (dataset_id,))
        conn.commit()
        return cursor.rowcount > 0


def clear_cleaning_history(db_path: Path, dataset_id: str) -> None:
    """Clear cleaning history and rejected recommendations when resetting or switching sheets."""
    with get_connection(db_path) as conn:
        conn.execute("DELETE FROM cleaning_operations WHERE dataset_id = ?;", (dataset_id,))
        conn.execute("DELETE FROM rejected_recommendations WHERE dataset_id = ?;", (dataset_id,))
        conn.execute(
            "UPDATE datasets SET current_step_index = 0 WHERE id = ?;",
            (dataset_id,),
        )
        conn.commit()


def add_cleaning_operation(db_path: Path, entry: dict[str, Any]) -> None:
    """Insert a cleaning operation step and prune any previously undone redo branch."""
    with get_connection(db_path) as conn:
        conn.execute(
            "DELETE FROM cleaning_operations WHERE dataset_id = ? AND step_index >= ?;",
            (entry["dataset_id"], entry["step_index"]),
        )
        conn.execute(
            """
            INSERT INTO cleaning_operations (
                dataset_id, step_index, operation, operation_label, column_name,
                params_json, summary, rows_before, rows_after, columns_before,
                columns_after, quality_before, quality_after, is_active, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?);
            """,
            (
                entry["dataset_id"],
                entry["step_index"],
                entry["operation"],
                entry["operation_label"],
                entry.get("column"),
                json.dumps(entry.get("params", {})),
                entry["summary"],
                entry["rows_before"],
                entry["rows_after"],
                entry["columns_before"],
                entry["columns_after"],
                entry["quality_before"],
                entry["quality_after"],
                entry["created_at"],
            ),
        )
        conn.commit()


def list_cleaning_operations(db_path: Path, dataset_id: str) -> list[dict[str, Any]]:
    """Return ordered cleaning operations for a dataset."""
    with get_connection(db_path) as conn:
        rows = conn.execute(
            """
            SELECT * FROM cleaning_operations
            WHERE dataset_id = ?
            ORDER BY step_index ASC;
            """,
            (dataset_id,),
        ).fetchall()
    results: list[dict[str, Any]] = []
    for row in rows:
        item = dict(row)
        item["column"] = item.pop("column_name", None)
        item["params"] = json.loads(item.pop("params_json", "{}"))
        item["is_active"] = bool(item["is_active"])
        results.append(item)
    return results


def set_cleaning_step_state(db_path: Path, dataset_id: str, new_step_index: int) -> None:
    """Update active flags for cleaning steps based on current_step_index."""
    with get_connection(db_path) as conn:
        conn.execute(
            """
            UPDATE cleaning_operations
            SET is_active = CASE WHEN step_index <= ? THEN 1 ELSE 0 END
            WHERE dataset_id = ?;
            """,
            (new_step_index, dataset_id),
        )
        conn.execute(
            "UPDATE datasets SET current_step_index = ? WHERE id = ?;",
            (new_step_index, dataset_id),
        )
        conn.commit()


def reject_recommendation(db_path: Path, dataset_id: str, recommendation_id: str) -> None:
    """Record a rejected recommendation ID for a dataset."""
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT OR IGNORE INTO rejected_recommendations (dataset_id, recommendation_id)
            VALUES (?, ?);
            """,
            (dataset_id, recommendation_id),
        )
        conn.commit()


def list_rejected_recommendations(db_path: Path, dataset_id: str) -> set[str]:
    """Return all rejected recommendation IDs for a dataset."""
    with get_connection(db_path) as conn:
        rows = conn.execute(
            "SELECT recommendation_id FROM rejected_recommendations WHERE dataset_id = ?;",
            (dataset_id,),
        ).fetchall()
    return {row["recommendation_id"] for row in rows}


def log_activity(
    db_path: Path,
    *,
    dataset_id: str | None,
    action: str,
    details: str,
    created_at: str,
) -> None:
    """Record a metadata-only analytical activity entry."""
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO activity_logs (dataset_id, action, details, created_at)
            VALUES (?, ?, ?, ?);
            """,
            (dataset_id, action, details, created_at),
        )
        conn.commit()


def list_recent_activities(db_path: Path, limit: int = 10) -> list[dict[str, Any]]:
    """Return recent metadata-only analytical activities."""
    with get_connection(db_path) as conn:
        rows = conn.execute(
            """
            SELECT id, dataset_id, action, details, created_at
            FROM activity_logs
            ORDER BY id DESC
            LIMIT ?;
            """,
            (limit,),
        ).fetchall()
    return [dict(row) for row in rows]


def record_report_export(
    db_path: Path,
    *,
    dataset_id: str,
    export_format: str,
    filename: str,
    created_at: str,
) -> None:
    """Record a report or cleaned dataset export event."""
    with get_connection(db_path) as conn:
        conn.execute(
            """
            INSERT INTO report_exports (dataset_id, export_format, filename, created_at)
            VALUES (?, ?, ?, ?);
            """,
            (dataset_id, export_format, filename, created_at),
        )
        conn.commit()


def list_report_exports(
    db_path: Path,
    dataset_id: str | None = None,
    limit: int = 20,
) -> list[dict[str, Any]]:
    """Return exported report history globally or for a single dataset."""
    with get_connection(db_path) as conn:
        if dataset_id:
            rows = conn.execute(
                """
                SELECT id, dataset_id, export_format, filename, created_at
                FROM report_exports
                WHERE dataset_id = ?
                ORDER BY id DESC
                LIMIT ?;
                """,
                (dataset_id, limit),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT id, dataset_id, export_format, filename, created_at
                FROM report_exports
                ORDER BY id DESC
                LIMIT ?;
                """,
                (limit,),
            ).fetchall()
    return [dict(row) for row in rows]


def count_report_exports(db_path: Path) -> int:
    """Return total number of exported reports and datasets."""
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT COUNT(*) AS cnt FROM report_exports;").fetchone()
    return int(row["cnt"]) if row else 0


def _row_to_dataset_dict(row: sqlite3.Row) -> dict[str, Any]:
    record = dict(row)
    record["has_header"] = bool(record["has_header"])
    record["available_sheets"] = json.loads(record.pop("available_sheets_json", "[]"))
    return record
