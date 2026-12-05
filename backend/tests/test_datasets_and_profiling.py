"""Comprehensive tests for Phase 2 dataset ingestion, validation, and automated profiling."""

from io import BytesIO
from pathlib import Path

from fastapi.testclient import TestClient
import openpyxl
import pytest

from app.core.config import Settings, get_settings
from app.main import create_app


@pytest.fixture()
def isolated_client(tmp_path: Path):
    """Create a FastAPI TestClient using an isolated temporary storage directory and SQLite DB."""
    test_settings = Settings(
        storage_dir=tmp_path / "storage",
        temp_dir=tmp_path / "storage" / "temp",
        datasets_dir=tmp_path / "storage" / "datasets",
        database_path=tmp_path / "storage" / "datalens.db",
        max_upload_size_mb=1,
        max_rows_limit=50,
        max_columns_limit=20,
    )
    app = create_app()
    app.dependency_overrides[get_settings] = lambda: test_settings
    test_settings.ensure_directories()
    from app.database.sqlite import init_db

    init_db(test_settings.database_path)

    with TestClient(app) as client:
        yield client, test_settings

    app.dependency_overrides.clear()


def test_csv_upload_and_accurate_profiling(isolated_client) -> None:
    """Verify CSV upload, semantic classification (including ID detection), and exact statistics."""
    client, _ = isolated_client
    csv_content = (
        "customer_id,age,revenue,segment,is_active,signup_date,notes\n"
        "1001,20,100.0,Enterprise,true,2024-01-10,Long customer onboarding summary note for account one\n"
        "1002,30,200.0,SMB,false,2024-02-15,Follow up requested during quarterly product review call\n"
        "1003,40,300.0,Enterprise,true,2024-03-20,Standard renewal contract signed with annual discount\n"
        "1004,50,400.0,Startup,true,2024-04-25,Requested custom dashboard export features for leadership\n"
        "1005,,500.0,Enterprise,false,2024-05-30,Needs assistance importing multi-sheet Excel workbooks\n"
    ).encode("utf-8")

    response = client.post(
        "/api/datasets/upload",
        files={"file": ("customers.csv", csv_content, "text/csv")},
        data={"has_header": "true"},
    )
    assert response.status_code == 201
    payload = response.json()

    overview = payload["profile"]["overview"]
    assert overview["dataset_name"] == "customers.csv"
    assert overview["file_format"] == "csv"
    assert overview["row_count"] == 5
    assert overview["column_count"] == 7
    assert overview["total_cells"] == 35

    cols = {col["name"]: col for col in payload["profile"]["columns"]}

    # Integer ID column must be detected as identifier, not numerical
    assert cols["customer_id"]["semantic_type"] == "identifier"
    assert cols["customer_id"]["unique_count"] == 5

    # Numerical column stats with missing value (age: 20, 30, 40, 50, missing)
    assert cols["age"]["semantic_type"] == "numerical"
    assert cols["age"]["non_null_count"] == 4
    assert cols["age"]["missing_count"] == 1
    assert cols["age"]["missing_percentage"] == 20.0
    assert cols["age"]["numeric_stats"]["min"] == 20.0
    assert cols["age"]["numeric_stats"]["max"] == 50.0
    assert cols["age"]["numeric_stats"]["mean"] == 35.0
    assert cols["age"]["numeric_stats"]["median"] == 35.0
    assert cols["age"]["numeric_stats"]["q1"] == 27.5
    assert cols["age"]["numeric_stats"]["q3"] == 42.5
    assert cols["age"]["numeric_stats"]["iqr"] == 15.0

    # Revenue stats (100, 200, 300, 400, 500)
    assert cols["revenue"]["semantic_type"] == "numerical"
    assert cols["revenue"]["numeric_stats"]["mean"] == 300.0
    assert cols["revenue"]["numeric_stats"]["median"] == 300.0
    assert cols["revenue"]["numeric_stats"]["iqr"] == 200.0

    # Categorical, Boolean, Datetime, Text classification
    assert cols["segment"]["semantic_type"] == "categorical"
    assert cols["segment"]["most_frequent"]["value"] == "Enterprise"
    assert cols["segment"]["most_frequent"]["count"] == 3
    assert cols["segment"]["duplicate_value_count"] == 2

    assert cols["is_active"]["semantic_type"] == "boolean"
    assert cols["signup_date"]["semantic_type"] == "datetime"
    assert cols["signup_date"]["datetime_stats"]["min"].startswith("2024-01-10")
    assert cols["signup_date"]["datetime_stats"]["max"].startswith("2024-05-30")
    assert cols["notes"]["semantic_type"] == "text"


def test_cp1252_semicolon_csv_and_headerless_mode(isolated_client) -> None:
    """Verify encoding detection (cp1252), semicolon delimiter detection, and headerless CSV."""
    client, _ = isolated_client
    raw_text = "Café;120\nNaïve;240\nRésumé;360\n"
    raw_bytes = raw_text.encode("cp1252")

    response = client.post(
        "/api/datasets/upload",
        files={"file": ("european.csv", raw_bytes, "text/csv")},
        data={"has_header": "false"},
    )
    assert response.status_code == 201
    payload = response.json()
    assert payload["profile"]["overview"]["column_names"] == ["Column_1", "Column_2"]
    assert payload["profile"]["overview"]["row_count"] == 3
    assert "Semicolon" in payload["profile"]["overview"]["delimiter"]


def test_excel_multisheet_upload_and_sheet_switching(isolated_client) -> None:
    """Verify XLSX upload detects multiple sheets and supports switching sheets."""
    client, _ = isolated_client

    wb = openpyxl.Workbook()
    ws1 = wb.active
    ws1.title = "Orders"
    ws1.append(["order_id", "amount"])
    ws1.append(["ORD-1", 50])
    ws1.append(["ORD-2", 150])

    ws2 = wb.create_sheet("Regions")
    ws2.append(["region", "stores"])
    ws2.append(["North", 12])
    ws2.append(["South", 18])
    ws2.append(["West", 9])

    buf = BytesIO()
    wb.save(buf)
    xlsx_bytes = buf.getvalue()

    upload_resp = client.post(
        "/api/datasets/upload",
        files={
            "file": (
                "workbook.xlsx",
                xlsx_bytes,
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        },
    )
    assert upload_resp.status_code == 201
    uploaded = upload_resp.json()
    dataset_id = uploaded["dataset"]["id"]

    assert uploaded["dataset"]["selected_sheet"] == "Orders"
    assert uploaded["dataset"]["available_sheets"] == ["Orders", "Regions"]
    assert uploaded["profile"]["overview"]["row_count"] == 2

    # Switch to Regions sheet
    switch_resp = client.post(
        f"/api/datasets/{dataset_id}/select-sheet",
        json={"sheet_name": "Regions", "has_header": True},
    )
    assert switch_resp.status_code == 200
    switched = switch_resp.json()
    assert switched["dataset"]["selected_sheet"] == "Regions"
    assert switched["profile"]["overview"]["row_count"] == 3
    assert switched["profile"]["overview"]["column_names"] == ["region", "stores"]


def test_validation_rejects_empty_corrupted_unsupported_and_oversized_files(isolated_client) -> None:
    """Verify empty, unsupported, corrupted, binary-spoofed, and oversized datasets are rejected cleanly."""
    client, _ = isolated_client

    # 1. Empty file
    r_empty = client.post(
        "/api/datasets/upload",
        files={"file": ("empty.csv", b"", "text/csv")},
    )
    assert r_empty.status_code == 400
    assert "empty" in r_empty.json()["detail"].lower()

    # 2. Unsupported extension
    r_ext = client.post(
        "/api/datasets/upload",
        files={"file": ("data.json", b'{"a": 1}', "application/json")},
    )
    assert r_ext.status_code == 400
    assert "unsupported" in r_ext.json()["detail"].lower()

    # 3. Corrupted XLSX
    r_bad_xlsx = client.post(
        "/api/datasets/upload",
        files={"file": ("broken.xlsx", b"not-a-valid-zip-excel", "application/octet-stream")},
    )
    assert r_bad_xlsx.status_code == 400

    # 4. Binary file disguised as CSV
    r_bin_csv = client.post(
        "/api/datasets/upload",
        files={"file": ("binary.csv", b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR", "text/csv")},
    )
    assert r_bin_csv.status_code == 400

    # 5. Exceeds max_upload_size_mb (1 MB in fixture)
    oversized_bytes = b"col\n" + (b"1234567890\n" * 110_000)
    r_big = client.post(
        "/api/datasets/upload",
        files={"file": ("huge.csv", oversized_bytes, "text/csv")},
    )
    assert r_big.status_code == 413
    assert "never silently truncates" in r_big.json()["detail"].lower()

    # 6. Exceeds max_rows_limit (50 rows in fixture)
    many_rows = "id,val\n" + "".join(f"{i},{i*2}\n" for i in range(60))
    r_many_rows = client.post(
        "/api/datasets/upload",
        files={"file": ("many_rows.csv", many_rows.encode("utf-8"), "text/csv")},
    )
    assert r_many_rows.status_code == 413
    assert "never silently truncates" in r_many_rows.json()["detail"].lower()


def test_preview_pagination_listing_and_deletion(isolated_client) -> None:
    """Verify paginated previews, workspace dataset listing, and clean file+DB deletion."""
    client, settings = isolated_client
    csv_rows = "item,qty\n" + "".join(f"Item_{i},{i}\n" for i in range(1, 12))

    upload_resp = client.post(
        "/api/datasets/upload",
        files={"file": ("items.csv", csv_rows.encode("utf-8"), "text/csv")},
    )
    assert upload_resp.status_code == 201
    dataset_id = upload_resp.json()["dataset"]["id"]

    # Paginated preview page 2 with page_size 5
    preview_resp = client.get(f"/api/datasets/{dataset_id}/preview?page=2&page_size=5")
    assert preview_resp.status_code == 200
    preview = preview_resp.json()
    assert preview["page"] == 2
    assert preview["total_rows"] == 11
    assert preview["total_pages"] == 3
    assert len(preview["rows"]) == 5
    assert preview["rows"][0]["item"] == "Item_6"

    # Workspace list totals
    list_resp = client.get("/api/datasets")
    assert list_resp.status_code == 200
    listing = list_resp.json()
    assert listing["total_datasets"] == 1
    assert listing["total_rows_processed"] == 11
    assert len(listing["recent_activities"]) >= 1

    # Snapshot files exist before delete
    dataset_dir = settings.datasets_dir / dataset_id
    assert (dataset_dir / "original.pkl").exists()
    assert (dataset_dir / "working.pkl").exists()

    # Delete removes both metadata and files
    del_resp = client.delete(f"/api/datasets/{dataset_id}")
    assert del_resp.status_code == 200
    assert del_resp.json()["deleted"] is True
    assert not dataset_dir.exists()

    list_after = client.get("/api/datasets").json()
    assert list_after["total_datasets"] == 0
    assert list_after["total_rows_processed"] == 0
