"""FastAPI entrypoint for Rotina OS — serves API and built React frontend."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .config import OPERATION_MODES, PILLARS, get_db_path, get_md_root
from .database import db_session, init_db
from .models import SettingsUpdate
from .routers import analytics, grad_plan, materials, roadmaps, timer, today


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Rotina OS API",
    description="Sistema local-first de organização pessoal e preparação para Pós-Graduação 2028+.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok",
        "md_root": str(get_md_root()),
        "db_path": str(get_db_path()),
        "pillars": PILLARS,
    }


@app.get("/api/settings")
def get_settings() -> dict:
    with db_session() as conn:
        row = conn.execute("SELECT * FROM app_settings WHERE id = 1").fetchone()
    return {
        "settings": dict(row),
        "operation_modes": list(OPERATION_MODES.values()),
    }


@app.patch("/api/settings")
def update_settings(payload: SettingsUpdate) -> dict:
    data = payload.model_dump(exclude_unset=True)
    if "operation_mode" in data and "daily_deep_limit_minutes" not in data:
        mode_meta = OPERATION_MODES.get(data["operation_mode"])
        if mode_meta:
            data["daily_deep_limit_minutes"] = int(mode_meta["limit_minutes"])

    if data:
        with db_session() as conn:
            set_clause = ", ".join(f"{k} = ?" for k in data.keys())
            conn.execute(f"UPDATE app_settings SET {set_clause} WHERE id = 1", tuple(data.values()))
            row = conn.execute("SELECT * FROM app_settings WHERE id = 1").fetchone()
    else:
        with db_session() as conn:
            row = conn.execute("SELECT * FROM app_settings WHERE id = 1").fetchone()

    return {
        "settings": dict(row),
        "operation_modes": list(OPERATION_MODES.values()),
    }


app.include_router(roadmaps.router, prefix="/api")
app.include_router(today.router, prefix="/api")
app.include_router(materials.router, prefix="/api")
app.include_router(timer.router, prefix="/api")
app.include_router(grad_plan.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")

# Serve compiled Vite React frontend when present
FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
