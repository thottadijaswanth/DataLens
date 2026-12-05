"""Application configuration settings for DataLens."""

from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_DIR.parent


class Settings(BaseSettings):
    """Centralized configuration loaded from environment variables or defaults."""

    app_name: str = "DataLens"
    app_version: str = "0.1.0"
    environment: str = "development"
    api_prefix: str = "/api"
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]
    storage_dir: Path = PROJECT_ROOT / "storage"
    temp_dir: Path = PROJECT_ROOT / "storage" / "temp"
    datasets_dir: Path = PROJECT_ROOT / "storage" / "datasets"
    database_path: Path = PROJECT_ROOT / "storage" / "datalens.db"
    max_upload_size_mb: int = 50
    max_rows_limit: int = 250_000
    max_columns_limit: int = 500
    max_preview_rows: int = 100

    model_config = SettingsConfigDict(
        env_prefix="DATALENS_",
        env_file=".env",
        extra="ignore",
    )

    def ensure_directories(self) -> None:
        """Create required local storage directories if they do not exist."""
        self.storage_dir.mkdir(parents=True, exist_ok=True)
        self.temp_dir.mkdir(parents=True, exist_ok=True)
        self.datasets_dir.mkdir(parents=True, exist_ok=True)
        self.database_path.parent.mkdir(parents=True, exist_ok=True)


@lru_cache
def get_settings() -> Settings:
    """Return cached application settings instance."""
    return Settings()
