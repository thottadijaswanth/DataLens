"""FastAPI application entrypoint for DataLens."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.advanced import router as advanced_router
from app.api.analytics import router as analytics_router
from app.api.cleaning import router as cleaning_router
from app.api.datasets import router as datasets_router
from app.api.health import router as health_router
from app.api.reports import router as reports_router
from app.core.config import get_settings
from app.database.sqlite import init_db


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize storage directories and SQLite database on startup."""
    settings = get_settings()
    settings.ensure_directories()
    init_db(settings.database_path)
    yield


def create_app() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = get_settings()

    app = FastAPI(
        title=settings.app_name,
        description="Automated Data Analytics & Intelligence Platform API",
        version=settings.app_version,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health_router, prefix=settings.api_prefix)
    app.include_router(datasets_router, prefix=settings.api_prefix)
    app.include_router(cleaning_router, prefix=settings.api_prefix)
    app.include_router(analytics_router, prefix=settings.api_prefix)
    app.include_router(advanced_router, prefix=settings.api_prefix)
    app.include_router(reports_router, prefix=settings.api_prefix)
    return app


app = create_app()
