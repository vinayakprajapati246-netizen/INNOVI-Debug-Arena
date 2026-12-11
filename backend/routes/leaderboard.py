"""Live leaderboard routes backed by MongoDB queries."""

from typing import Any

from fastapi import APIRouter, Depends, Query

from backend.database import get_database
from backend.middleware.auth import get_current_user
from backend.services.leaderboard_service import compute_leaderboard

router = APIRouter(prefix="/api/leaderboard", tags=["Leaderboard"])


@router.get("")
async def get_leaderboard_rankings(
    search: str = Query(default="", max_length=120),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    rows = await compute_leaderboard(db, search=search)
    return {"rankings": rows, "total": len(rows)}


@router.get("/me")
async def get_my_rank(
    user: dict[str, Any] = Depends(get_current_user),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    rows = await compute_leaderboard(db)
    mine = next((r for r in rows if r["user_id"] == user["id"]), None)
    return {"my_rank": mine, "total_participants": len(rows)}
