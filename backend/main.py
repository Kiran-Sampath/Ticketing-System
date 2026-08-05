from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.database import DatabaseConfigurationError, check_database_connection
from backend.routes import router as ticket_router


BASE_DIR = Path(__file__).resolve().parent.parent
DIST_DIR = BASE_DIR / "dist"

app = FastAPI(
    title="Resolve Support API",
    version="0.1.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)

app.include_router(ticket_router)


@app.get("/api/health", tags=["system"])
def health_check() -> dict[str, str]:
    """Report that the application process is available."""
    return {"status": "healthy", "service": "resolve-support-api"}


@app.get("/api/health/database", tags=["system"])
def database_health_check() -> dict[str, str]:
    """Verify that the app can authenticate to and query Lakebase."""
    try:
        connected = check_database_connection()
    except DatabaseConfigurationError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except Exception as error:
        raise HTTPException(
            status_code=503,
            detail="Lakebase is configured but the connection check failed.",
        ) from error

    if not connected:
        raise HTTPException(status_code=503, detail="Lakebase connection check failed.")
    return {"status": "healthy", "database": "lakebase"}


if DIST_DIR.exists():
    assets_dir = DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    async def serve_react_app(full_path: str) -> FileResponse:
        """Return the React entry point for client-side routes."""
        return FileResponse(DIST_DIR / "index.html")
