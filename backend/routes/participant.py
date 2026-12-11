"""Participant panel routes: dashboard, 15 levels, profile, submissions, rules."""

from typing import Any

from fastapi import APIRouter, Depends

from backend.database import get_database
from backend.middleware.auth import require_participant
from backend.models.domain import ACHIEVEMENT_CATALOG, DEFAULT_RULES
from backend.services.competition_service import (
    compute_current_unlocked_level,
    compute_level_status,
    get_or_create_progress,
)
from backend.services.leaderboard_service import compute_leaderboard
from backend.utils.serializers import parse_object_id, serialize_doc

router = APIRouter(prefix="/api/participant", tags=["Participant"])


@router.get("/dashboard")
async def get_dashboard(
    user: dict[str, Any] = Depends(require_participant),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    progress = await get_or_create_progress(db, user["id"])
    levels = await db.levels.find({"is_active": True}).sort("level_number", 1).to_list(100)
    settings_doc = await db.competition_settings.find_one({"key": "global"}) or {}

    oid = parse_object_id(user["id"])
    recent_subs = (
        await db.submissions.find({"user_id": oid})
        .sort("created_at", -1)
        .limit(5)
        .to_list(5)
    )
    total_subs = await db.submissions.count_documents({"user_id": oid})
    accepted_subs = await db.submissions.count_documents(
        {"user_id": oid, "status": "Accepted"}
    )
    earned_docs = await db.achievements.find({"user_id": oid}).to_list(50)
    earned_ids = {a["badge_id"] for a in earned_docs}

    completed_levels = progress.get("completed_levels", [])
    total_levels = len(levels)
    current_unlocked = compute_current_unlocked_level(levels, completed_levels)
    leaderboard = await compute_leaderboard(db)
    rank_entry = next((r for r in leaderboard if r["user_id"] == user["id"]), None)
    level_diff_by_num = {l["level_number"]: l["difficulty"] for l in levels}
    tier_counts = {
        "Easy": sum(1 for n in completed_levels if level_diff_by_num.get(n) == "Easy"),
        "Medium": sum(1 for n in completed_levels if level_diff_by_num.get(n) == "Medium"),
        "Hard": sum(1 for n in completed_levels if level_diff_by_num.get(n) == "Hard"),
    }

    return {
        "user": user,
        "total_points": progress.get("total_points", 0),
        "current_rank": rank_entry["rank"] if rank_entry else None,
        "total_participants": len(leaderboard),
        "completed_levels": completed_levels,
        "completed_count": len(completed_levels),
        "total_levels": total_levels,
        "remaining_levels": max(0, total_levels - len(completed_levels)),
        "progress_percent": round((len(completed_levels) / total_levels) * 100)
        if total_levels
        else 0,
        "current_unlocked_level": current_unlocked,
        "accuracy": round((accepted_subs / total_subs) * 100) if total_subs else 0,
        "tier_counts": tier_counts,
        "recent_submissions": [serialize_doc(s) for s in recent_subs],
        "achievements": [
            {**badge, "unlocked": badge["id"] in earned_ids}
            for badge in ACHIEVEMENT_CATALOG
        ],
        "competition_status": settings_doc.get("status", "Live"),
        "end_timestamp": settings_doc.get("end_timestamp"),
    }


@router.get("/levels")
async def get_participant_levels(
    user: dict[str, Any] = Depends(require_participant),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    progress = await get_or_create_progress(db, user["id"])
    levels = await db.levels.find({"is_active": True}).sort("level_number", 1).to_list(100)
    hint_used = set(progress.get("hint_used_levels", []))
    first_attempt = set(progress.get("first_attempt_levels", []))

    items = []
    for lvl in levels:
        lvl_status = compute_level_status(lvl, progress)
        items.append(
            {
                "id": str(lvl["_id"]),
                "level_number": lvl["level_number"],
                "title": f"Level {lvl['level_number']} Challenge"
                if lvl_status == "locked"
                else lvl["title"],
                "difficulty": lvl["difficulty"],
                "points": lvl["points"],
                "time_limit_minutes": lvl["time_limit_minutes"],
                "status": lvl_status,
                "locked": lvl_status == "locked",
                "hint_used": lvl["level_number"] in hint_used,
                "first_attempt_bonus_earned": lvl["level_number"] in first_attempt,
            }
        )

    return {
        "levels": items,
        "current_unlocked_level": compute_current_unlocked_level(
            levels, progress.get("completed_levels", [])
        ),
    }


@router.get("/profile")
async def get_profile(
    user: dict[str, Any] = Depends(require_participant),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    progress = await get_or_create_progress(db, user["id"])
    oid = parse_object_id(user["id"])
    subs = await db.submissions.find({"user_id": oid}).sort("created_at", -1).to_list(200)
    earned_docs = await db.achievements.find({"user_id": oid}).to_list(50)
    earned_ids = {a["badge_id"] for a in earned_docs}
    leaderboard = await compute_leaderboard(db)
    rank_entry = next((r for r in leaderboard if r["user_id"] == user["id"]), None)
    accepted = sum(1 for s in subs if s.get("status") == "Accepted")

    return {
        "user": user,
        "total_points": progress.get("total_points", 0),
        "total_time_seconds": progress.get("total_time_seconds", 0),
        "completed_levels": progress.get("completed_levels", []),
        "current_rank": rank_entry["rank"] if rank_entry else None,
        "accuracy": round((accepted / len(subs)) * 100) if subs else 0,
        "achievements": [
            {**badge, "unlocked": badge["id"] in earned_ids}
            for badge in ACHIEVEMENT_CATALOG
        ],
        "submissions": [serialize_doc(s) for s in subs],
    }


@router.get("/submissions")
async def get_submissions(
    user: dict[str, Any] = Depends(require_participant),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    oid = parse_object_id(user["id"])
    subs = await db.submissions.find({"user_id": oid}).sort("created_at", -1).to_list(200)
    return {"submissions": [serialize_doc(s) for s in subs]}


@router.get("/rules")
async def get_rules(db: Any = Depends(get_database)) -> dict[str, Any]:
    settings_doc = await db.competition_settings.find_one({"key": "global"}) or {}
    return {"rules": settings_doc.get("rules", DEFAULT_RULES)}
