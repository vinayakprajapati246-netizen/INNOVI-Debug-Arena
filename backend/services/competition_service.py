"""Sequential level unlocking, scoring, bonus rules, and achievement syncing."""

from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException, status

from backend.models.domain import (
    ACHIEVEMENT_CATALOG,
    FIRST_ATTEMPT_BONUS,
    evaluate_unlocked_achievements,
)
from backend.utils.serializers import parse_object_id, serialize_doc


async def get_or_create_progress(db: Any, user_id_str: str) -> dict[str, Any]:
    """Fetch participant progress document from MongoDB, creating it if missing."""
    oid = parse_object_id(user_id_str)
    if oid is None:
        raise HTTPException(status_code=400, detail="Invalid user ID.")

    progress = await db.progress.find_one({"user_id": oid})
    if progress is None:
        now = datetime.now(timezone.utc)
        progress = {
            "user_id": oid,
            "completed_levels": [],
            "in_progress_levels": [1],
            "hint_used_levels": [],
            "first_attempt_levels": [],
            "total_points": 0,
            "total_time_seconds": 0,
            "level_started_at": {"1": now},
            "updated_at": now,
        }
        await db.progress.insert_one(progress)
    return progress


def compute_level_status(level_doc: dict[str, Any], progress_doc: dict[str, Any]) -> str:
    """Authoritative server-side level status calculation."""
    lvl_num = level_doc["level_number"]
    completed = set(progress_doc.get("completed_levels", []))
    in_progress = set(progress_doc.get("in_progress_levels", []))

    if lvl_num in completed:
        return "completed"
    if level_doc.get("admin_locked", False):
        return "locked"
    if lvl_num == 1 or (lvl_num - 1) in completed:
        return "in_progress" if lvl_num in in_progress else "available"
    return "locked"


def compute_current_unlocked_level(
    levels: list[dict[str, Any]], completed_levels: list[int]
) -> int:
    """Return the lowest active level number not yet completed."""
    done = set(completed_levels)
    active_sorted = sorted(
        [l for l in levels if l.get("is_active", True)],
        key=lambda x: x["level_number"],
    )
    for lvl in active_sorted:
        if lvl["level_number"] not in done:
            return lvl["level_number"]
    return active_sorted[-1]["level_number"] if active_sorted else 1


def strip_private_question_fields(question_doc: dict[str, Any]) -> dict[str, Any]:
    """Never expose hidden test cases or internal fields to participant APIs."""
    q = serialize_doc(question_doc) or {}
    q.pop("hidden_test_cases", None)
    return q


async def validate_level_access(
    db: Any, user_id_str: str, level_number: int
) -> tuple[dict[str, Any], dict[str, Any], dict[str, Any]]:
    """Verify level exists, is active, and is unlocked for this participant."""
    progress = await get_or_create_progress(db, user_id_str)
    level = await db.levels.find_one({"level_number": level_number, "is_active": True})
    if not level:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Level {level_number} was not found or is inactive.",
        )

    lvl_status = compute_level_status(level, progress)
    if lvl_status == "locked":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Level {level_number} is locked. Complete Level {level_number - 1} first.",
        )

    question = await db.questions.find_one({"_id": level["question_id"]})
    if not question:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assigned question for this level is missing.",
        )

    return level, question, progress


async def record_hint_usage(
    db: Any, user_id_str: str, level_number: int
) -> dict[str, Any]:
    """Reveal hint for an unlocked level and mark first-attempt bonus ineligible."""
    _, question, progress = await validate_level_access(db, user_id_str, level_number)
    oid = progress["user_id"]

    if level_number not in progress.get("hint_used_levels", []):
        await db.progress.update_one(
            {"user_id": oid},
            {
                "$addToSet": {"hint_used_levels": level_number},
                "$set": {"updated_at": datetime.now(timezone.utc)},
            },
        )

    return {
        "level_number": level_number,
        "hint": question.get("hint", ""),
        "first_attempt_bonus_eligible": False,
    }


async def process_submission_outcome(
    db: Any,
    user: dict[str, Any],
    level: dict[str, Any],
    question: dict[str, Any],
    progress: dict[str, Any],
    language: str,
    eval_result: dict[str, Any],
) -> dict[str, Any]:
    """Persist submission, prevent duplicate points, unlock next level, and sync badges."""
    now = datetime.now(timezone.utc)
    oid = progress["user_id"]
    lvl_num = level["level_number"]
    already_completed = lvl_num in progress.get("completed_levels", [])

    prior_attempts = await db.submissions.count_documents(
        {"user_id": oid, "level_number": lvl_num}
    )
    used_hint = lvl_num in progress.get("hint_used_levels", [])

    base_awarded = 0
    bonus_awarded = 0
    newly_unlocked_level: int | None = None

    if eval_result["passed"] and not already_completed:
        base_awarded = int(level["points"])
        if prior_attempts == 0 and not used_hint:
            bonus_awarded = FIRST_ATTEMPT_BONUS

        started_map = progress.get("level_started_at") or {}
        started_at = started_map.get(str(lvl_num)) or now
        if isinstance(started_at, str):
            started_at = datetime.fromisoformat(started_at)
        if getattr(started_at, "tzinfo", None) is None:
            started_at = started_at.replace(tzinfo=timezone.utc)
        elapsed = max(1, int((now - started_at).total_seconds()))

        update_ops: dict[str, Any] = {
            "$addToSet": {"completed_levels": lvl_num},
            "$pull": {"in_progress_levels": lvl_num},
            "$inc": {
                "total_points": base_awarded + bonus_awarded,
                "total_time_seconds": elapsed,
            },
            "$set": {"updated_at": now},
        }
        if bonus_awarded > 0:
            update_ops["$addToSet"]["first_attempt_levels"] = lvl_num

        # Atomic guard (`completed_levels != lvl_num`) prevents duplicate points on race conditions
        mod_res = await db.progress.update_one(
            {"user_id": oid, "completed_levels": {"$ne": lvl_num}},
            update_ops,
        )
        if mod_res.modified_count == 0:
            base_awarded = 0
            bonus_awarded = 0
        else:
            next_lvl = await db.levels.find_one(
                {"level_number": lvl_num + 1, "is_active": True}
            )
            if next_lvl:
                newly_unlocked_level = lvl_num + 1
                await db.progress.update_one(
                    {"user_id": oid},
                    {
                        "$addToSet": {"in_progress_levels": newly_unlocked_level},
                        "$set": {f"level_started_at.{newly_unlocked_level}": now},
                    },
                )

            updated_progress = await db.progress.find_one({"user_id": oid})
            earned_ids = evaluate_unlocked_achievements(
                updated_progress.get("completed_levels", []) if updated_progress else []
            )
            for badge_id in earned_ids:
                meta = next((b for b in ACHIEVEMENT_CATALOG if b["id"] == badge_id), None)
                if meta:
                    await db.achievements.update_one(
                        {"user_id": oid, "badge_id": badge_id},
                        {
                            "$setOnInsert": {
                                "user_id": oid,
                                "badge_id": badge_id,
                                "name": meta["name"],
                                "description": meta["description"],
                                "unlocked_at": now,
                            }
                        },
                        upsert=True,
                    )

    submission_doc = {
        "user_id": oid,
        "user_name": user["name"],
        "level_number": lvl_num,
        "question_id": question["_id"],
        "question_title": question["title"],
        "language": language,
        "status": eval_result["status"],
        "execution_time_ms": eval_result["execution_time_ms"],
        "memory_kb": eval_result["memory_kb"],
        "points_awarded": base_awarded + bonus_awarded,
        "bonus_awarded": bonus_awarded,
        "passed_tests": f"{eval_result['hidden_passed_count']} / {eval_result['hidden_total_count']}",
        "created_at": now,
    }
    await db.submissions.insert_one(submission_doc)

    latest_progress = await db.progress.find_one({"user_id": oid})
    return {
        **eval_result,
        "points_awarded": base_awarded + bonus_awarded,
        "bonus_awarded": bonus_awarded,
        "already_completed": already_completed,
        "newly_unlocked_level": newly_unlocked_level,
        "total_points": latest_progress.get("total_points", 0) if latest_progress else 0,
    }
