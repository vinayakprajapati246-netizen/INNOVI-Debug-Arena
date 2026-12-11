"""INNOVI Debug Arena — FastAPI Application Entrypoint."""

from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from backend.config import get_settings
from backend.database import close_mongo_connection, connect_to_mongo, get_database
from backend.routes import admin, auth, challenges, leaderboard, participant
from backend.utils.seed_data import ensure_seed_data


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Manage MongoDB startup connection, indexes, and initial challenge seed."""
    await connect_to_mongo()
    await ensure_seed_data(get_database())
    try:
        yield
    finally:
        await close_mongo_connection()


settings = get_settings()

app = FastAPI(
    title=settings.APP_NAME,
    description="Backend API for INNOVI Debug Arena — College Coding Debugging Competition Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(participant.router)
app.include_router(challenges.router)
app.include_router(leaderboard.router)
app.include_router(admin.router)


@app.get("/api/health", tags=["Health"])
async def health_check() -> dict[str, str]:
    return {"status": "ok", "service": settings.APP_NAME}


@app.get("/api/public/overview", tags=["Public"])
async def public_overview(db: Any = Depends(get_database)) -> dict[str, Any]:
    """Return public competition status, countdown, and participant count for landing/register."""
    settings_doc = await db.competition_settings.find_one({"key": "global"}) or {}
    participant_count = await db.users.count_documents({"role": "participant"})
    active_levels = await db.levels.count_documents({"is_active": True})
    return {
        "status": settings_doc.get("status", "Live"),
        "registrations_open": settings_doc.get("registrations_open", True),
        "end_timestamp": settings_doc.get("end_timestamp"),
        "results_published": settings_doc.get("results_published", False),
        "total_participants": participant_count,
        "total_levels": active_levels,
    }


FRONTEND_DIR = Path(__file__).resolve().parent.parent / "frontend"
if FRONTEND_DIR.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
