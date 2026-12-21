"""Role-protected Administrator routes."""

import csv
from datetime import datetime, timedelta, timezone
import io
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from pymongo.errors import DuplicateKeyError

from backend.database import get_database
from backend.middleware.auth import require_admin
from backend.models.domain import DEFAULT_RULES
from backend.schemas.admin import (
    BlockParticipantRequest,
    CompetitionSettingsUpdateRequest,
    LeaderboardResetRequest,
    LevelReorderRequest,
    LevelUpsertRequest,
    QuestionUpsertRequest,
)
from backend.services.auth_service import sanitize_user
from backend.services.leaderboard_service import append_admin_log, compute_leaderboard
from backend.utils.serializers import parse_object_id, serialize_doc

router = APIRouter(prefix="/api/admin", tags=["Admin"])


@router.get("/dashboard")
async def admin_dashboard(
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    participants = await db.users.find({"role": "participant"}).to_list(5000)
    active_count = sum(1 for p in participants if p.get("status") == "active")
    levels = await db.levels.find({"is_active": True}).sort("level_number", 1).to_list(100)
    levels_count = len(levels)
    questions_count = await db.questions.count_documents({})
    submissions = await db.submissions.find({}).sort("created_at", -1).to_list(10000)
    progress_docs = await db.progress.find({}).to_list(5000)
    completed_challenges = sum(len(p.get("completed_levels", [])) for p in progress_docs)
    settings_doc = await db.competition_settings.find_one({"key": "global"}) or {}
    leaderboard = await compute_leaderboard(db)

    accepted_count = sum(1 for s in submissions if s.get("status") == "Accepted")
    failed_count = len(submissions) - accepted_count
    level_solve_counts = [
        {
            "label": f"L{lvl['level_number']}",
            "value": sum(
                1 for p in progress_docs if lvl["level_number"] in p.get("completed_levels", [])
            ),
        }
        for lvl in levels[:10]
    ]
    archives_count = await db.leaderboard_archives.count_documents({})

    return {
        "admin": admin_user,
        "total_participants": len(participants),
        "active_participants": active_count,
        "total_challenges": levels_count,
        "total_questions": questions_count,
        "completed_challenges": completed_challenges,
        "total_submissions": len(submissions),
        "competition_status": settings_doc.get("status", "Live"),
        "registrations_open": settings_doc.get("registrations_open", True),
        "archives_count": archives_count,
        "verdict_counts": {"accepted": accepted_count, "failed": failed_count},
        "level_solve_counts": level_solve_counts,
        "top_five": leaderboard[:5],
        "recent_activity": [serialize_doc(s) for s in submissions[:10]],
    }


@router.get("/participants")
async def list_participants(
    search: str = Query(default=""),
    status_filter: str = Query(default="all"),
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    _ = admin_user
    participants = await db.users.find({"role": "participant"}).to_list(5000)
    progress_docs = await db.progress.find({}).to_list(5000)
    progress_map = {str(p["user_id"]): p for p in progress_docs}

    q = search.strip().lower()
    items = []
    for p in participants:
        if status_filter != "all" and p.get("status") != status_filter:
            continue
        if q and not any(
            q in (p.get(field, "") or "").lower()
            for field in ("name", "email", "college", "department")
        ):
            continue
        safe = sanitize_user(p)
        prog = progress_map.get(safe["id"], {})
        safe["total_points"] = prog.get("total_points", 0)
        safe["completed_levels"] = prog.get("completed_levels", [])
        safe["total_time_seconds"] = prog.get("total_time_seconds", 0)
        items.append(safe)

    return {"participants": items}


@router.get("/participants/{user_id}")
async def get_participant_detail(
    user_id: str,
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    _ = admin_user
    oid = parse_object_id(user_id)
    if oid is None:
        raise HTTPException(status_code=400, detail="Invalid participant ID.")
    user_doc = await db.users.find_one({"_id": oid, "role": "participant"})
    if not user_doc:
        raise HTTPException(status_code=404, detail="Participant not found.")

    progress = await db.progress.find_one({"user_id": oid})
    subs = await db.submissions.find({"user_id": oid}).sort("created_at", -1).to_list(200)
    return {
        "participant": sanitize_user(user_doc),
        "progress": serialize_doc(progress),
        "submissions": [serialize_doc(s) for s in subs],
    }


@router.patch("/participants/{user_id}/block")
async def block_or_unblock_participant(
    user_id: str,
    payload: BlockParticipantRequest,
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    oid = parse_object_id(user_id)
    if oid is None:
        raise HTTPException(status_code=400, detail="Invalid participant ID.")
    target = await db.users.find_one({"_id": oid, "role": "participant"})
    if not target:
        raise HTTPException(status_code=404, detail="Participant not found.")

    new_status = "blocked" if payload.blocked else "active"
    await db.users.update_one(
        {"_id": oid},
        {"$set": {"status": new_status, "updated_at": datetime.now(timezone.utc)}},
    )
    await append_admin_log(
        db,
        "PARTICIPANT_BLOCKED" if payload.blocked else "PARTICIPANT_UNBLOCKED",
        admin_user,
        f"{target['name']} ({target['email']})",
        payload.reason,
    )
    return {"status": new_status}


@router.post("/participants/{user_id}/reset")
async def reset_participant_progress(
    user_id: str,
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, str]:
    oid = parse_object_id(user_id)
    if oid is None:
        raise HTTPException(status_code=400, detail="Invalid participant ID.")
    target = await db.users.find_one({"_id": oid, "role": "participant"})
    if not target:
        raise HTTPException(status_code=404, detail="Participant not found.")

    now = datetime.now(timezone.utc)
    await db.progress.update_one(
        {"user_id": oid},
        {
            "$set": {
                "completed_levels": [],
                "in_progress_levels": [1],
                "hint_used_levels": [],
                "first_attempt_levels": [],
                "total_points": 0,
                "total_time_seconds": 0,
                "level_started_at": {"1": now},
                "updated_at": now,
            }
        },
        upsert=True,
    )
    await db.submissions.delete_many({"user_id": oid})
    await db.achievements.delete_many({"user_id": oid})
    await append_admin_log(
        db,
        "PROGRESS_RESET",
        admin_user,
        f"{target['name']} ({target['email']})",
        "Participant progress, points, and submissions reset to Level 1.",
    )
    return {"message": f"Progress reset for {target['name']}."}


@router.delete("/participants/{user_id}")
async def delete_participant(
    user_id: str,
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, str]:
    oid = parse_object_id(user_id)
    if oid is None:
        raise HTTPException(status_code=400, detail="Invalid participant ID.")
    target = await db.users.find_one_and_delete({"_id": oid, "role": "participant"})
    if not target:
        raise HTTPException(status_code=404, detail="Participant not found.")

    await db.progress.delete_many({"user_id": oid})
    await db.submissions.delete_many({"user_id": oid})
    await db.achievements.delete_many({"user_id": oid})
    await append_admin_log(
        db,
        "PARTICIPANT_DELETED",
        admin_user,
        f"{target['name']} ({target['email']})",
        "Participant account, progress, submissions, and achievements deleted.",
    )
    return {"message": f"Deleted participant {target['name']}."}


@router.get("/levels")
async def list_levels(
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    _ = admin_user
    levels = await db.levels.find({}).sort("level_number", 1).to_list(200)
    return {"levels": [serialize_doc(l) for l in levels]}


@router.post("/levels", status_code=status.HTTP_201_CREATED)
async def create_level(
    payload: LevelUpsertRequest,
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    q_oid = parse_object_id(payload.question_id)
    if q_oid is None:
        raise HTTPException(status_code=400, detail="Invalid question ID.")
    question = await db.questions.find_one({"_id": q_oid})
    if not question:
        raise HTTPException(status_code=404, detail="Question not found.")

    now = datetime.now(timezone.utc)
    doc = {
        "level_number": payload.level_number,
        "question_id": q_oid,
        "title": question["title"],
        "difficulty": payload.difficulty,
        "points": payload.points,
        "time_limit_minutes": payload.time_limit_minutes,
        "is_active": payload.is_active,
        "admin_locked": payload.admin_locked,
        "created_at": now,
        "updated_at": now,
    }
    try:
        res = await db.levels.insert_one(doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Level {payload.level_number} already exists.",
        ) from exc
    doc["_id"] = res.inserted_id
    await append_admin_log(
        db,
        "LEVEL_CREATED",
        admin_user,
        f"Level {payload.level_number}",
        f"Created level linked to '{question['title']}'.",
    )
    return {"level": serialize_doc(doc)}


@router.put("/levels/{level_id}")
async def update_level(
    level_id: str,
    payload: LevelUpsertRequest,
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    oid = parse_object_id(level_id)
    q_oid = parse_object_id(payload.question_id)
    if oid is None or q_oid is None:
        raise HTTPException(status_code=400, detail="Invalid ID.")
    question = await db.questions.find_one({"_id": q_oid})
    if not question:
        raise HTTPException(status_code=404, detail="Question not found.")

    try:
        updated = await db.levels.find_one_and_update(
            {"_id": oid},
            {
                "$set": {
                    "level_number": payload.level_number,
                    "question_id": q_oid,
                    "title": question["title"],
                    "difficulty": payload.difficulty,
                    "points": payload.points,
                    "time_limit_minutes": payload.time_limit_minutes,
                    "is_active": payload.is_active,
                    "admin_locked": payload.admin_locked,
                    "updated_at": datetime.now(timezone.utc),
                }
            },
            return_document=True,
        )
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Level {payload.level_number} already exists.",
        ) from exc
    if not updated:
        raise HTTPException(status_code=404, detail="Level not found.")

    await append_admin_log(
        db,
        "LEVEL_EDITED",
        admin_user,
        f"Level {payload.level_number}",
        f"Updated '{question['title']}' ({payload.points} pts).",
    )
    return {"level": serialize_doc(updated)}


@router.post("/levels/reorder")
async def reorder_levels(
    payload: LevelReorderRequest,
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, str]:
    now = datetime.now(timezone.utc)
    # Assign temporary negative sequence numbers to avoid unique index collisions
    for idx, lvl_id in enumerate(payload.ordered_level_ids):
        oid = parse_object_id(lvl_id)
        if oid:
            await db.levels.update_one({"_id": oid}, {"$set": {"level_number": -(idx + 1)}})
    for idx, lvl_id in enumerate(payload.ordered_level_ids):
        oid = parse_object_id(lvl_id)
        if oid:
            await db.levels.update_one(
                {"_id": oid},
                {"$set": {"level_number": idx + 1, "updated_at": now}},
            )
    await append_admin_log(
        db, "LEVEL_REORDERED", admin_user, "Levels Sequence", "Reordered level sequence."
    )
    return {"message": "Levels reordered."}


@router.delete("/levels/{level_id}")
async def delete_level(
    level_id: str,
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, str]:
    oid = parse_object_id(level_id)
    if oid is None:
        raise HTTPException(status_code=400, detail="Invalid level ID.")
    deleted = await db.levels.find_one_and_delete({"_id": oid})
    if not deleted:
        raise HTTPException(status_code=404, detail="Level not found.")
    await append_admin_log(
        db,
        "LEVEL_DELETED",
        admin_user,
        f"Level {deleted.get('level_number')}",
        f"Deleted level '{deleted.get('title')}'.",
    )
    return {"message": "Level deleted."}


@router.get("/questions")
async def list_questions(
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    _ = admin_user
    questions = await db.questions.find({}).to_list(500)
    return {"questions": [serialize_doc(q) for q in questions]}


@router.post("/questions", status_code=status.HTTP_201_CREATED)
async def create_question(
    payload: QuestionUpsertRequest,
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    doc = {
        "title": payload.title.strip(),
        "description": payload.description.strip(),
        "instructions": payload.instructions.strip(),
        "difficulty": payload.difficulty,
        "points": payload.points,
        "time_limit_minutes": payload.time_limit_minutes,
        "sample_input": payload.sample_input,
        "sample_output": payload.sample_output,
        "hint": payload.hint.strip(),
        "buggy_code": payload.buggy_code,
        "hidden_test_cases": [tc.model_dump() for tc in payload.hidden_test_cases],
        "created_at": now,
        "updated_at": now,
    }
    res = await db.questions.insert_one(doc)
    doc["_id"] = res.inserted_id

    if payload.assign_level_id:
        lvl_oid = parse_object_id(payload.assign_level_id)
        if lvl_oid:
            await db.levels.update_one(
                {"_id": lvl_oid},
                {
                    "$set": {
                        "question_id": res.inserted_id,
                        "title": doc["title"],
                        "difficulty": doc["difficulty"],
                        "points": doc["points"],
                        "time_limit_minutes": doc["time_limit_minutes"],
                        "updated_at": now,
                    }
                },
            )

    await append_admin_log(
        db,
        "QUESTION_CREATED",
        admin_user,
        doc["title"],
        f"Created {doc['difficulty']} question ({doc['points']} pts).",
    )
    return {"question": serialize_doc(doc)}


@router.put("/questions/{question_id}")
async def update_question(
    question_id: str,
    payload: QuestionUpsertRequest,
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    oid = parse_object_id(question_id)
    if oid is None:
        raise HTTPException(status_code=400, detail="Invalid question ID.")

    now = datetime.now(timezone.utc)
    updated = await db.questions.find_one_and_update(
        {"_id": oid},
        {
            "$set": {
                "title": payload.title.strip(),
                "description": payload.description.strip(),
                "instructions": payload.instructions.strip(),
                "difficulty": payload.difficulty,
                "points": payload.points,
                "time_limit_minutes": payload.time_limit_minutes,
                "sample_input": payload.sample_input,
                "sample_output": payload.sample_output,
                "hint": payload.hint.strip(),
                "buggy_code": payload.buggy_code,
                "hidden_test_cases": [tc.model_dump() for tc in payload.hidden_test_cases],
                "updated_at": now,
            }
        },
        return_document=True,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Question not found.")

    await db.levels.update_many(
        {"question_id": oid},
        {
            "$set": {
                "title": updated["title"],
                "difficulty": updated["difficulty"],
                "points": updated["points"],
                "time_limit_minutes": updated["time_limit_minutes"],
                "updated_at": now,
            }
        },
    )
    if payload.assign_level_id:
        lvl_oid = parse_object_id(payload.assign_level_id)
        if lvl_oid:
            await db.levels.update_one(
                {"_id": lvl_oid},
                {
                    "$set": {
                        "question_id": oid,
                        "title": updated["title"],
                        "difficulty": updated["difficulty"],
                        "points": updated["points"],
                        "time_limit_minutes": updated["time_limit_minutes"],
                        "updated_at": now,
                    }
                },
            )

    await append_admin_log(
        db,
        "QUESTION_UPDATED",
        admin_user,
        payload.title,
        "Updated question content and hidden test cases.",
    )
    return {"question": serialize_doc(updated)}


@router.delete("/questions/{question_id}")
async def delete_question(
    question_id: str,
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, str]:
    oid = parse_object_id(question_id)
    if oid is None:
        raise HTTPException(status_code=400, detail="Invalid question ID.")
    deleted = await db.questions.find_one_and_delete({"_id": oid})
    if not deleted:
        raise HTTPException(status_code=404, detail="Question not found.")

    await append_admin_log(
        db,
        "QUESTION_DELETED",
        admin_user,
        deleted.get("title", question_id),
        "Deleted question from bank.",
    )
    return {"message": "Question deleted."}


@router.get("/submissions")
async def list_submissions(
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    _ = admin_user
    subs = await db.submissions.find({}).sort("created_at", -1).limit(300).to_list(300)
    return {"submissions": [serialize_doc(s) for s in subs]}


@router.get("/settings")
async def get_competition_settings(
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    _ = admin_user
    doc = await db.competition_settings.find_one({"key": "global"}) or {
        "status": "Live",
        "registrations_open": True,
        "duration_minutes": 180,
        "results_published": False,
        "rules": DEFAULT_RULES,
    }
    return {"settings": serialize_doc(doc)}


@router.put("/settings")
async def update_competition_settings(
    payload: CompetitionSettingsUpdateRequest,
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    now = datetime.now(timezone.utc)
    updates: dict[str, Any] = {"updated_at": now}
    for field in (
        "status",
        "registrations_open",
        "start_date_time",
        "duration_minutes",
        "results_published",
        "rules",
    ):
        val = getattr(payload, field)
        if val is not None:
            updates[field] = val

    if payload.status == "Live":
        existing = await db.competition_settings.find_one({"key": "global"}) or {}
        dur = payload.duration_minutes or existing.get("duration_minutes", 180)
        updates["end_timestamp"] = int((now + timedelta(minutes=dur)).timestamp() * 1000)

    updated = await db.competition_settings.find_one_and_update(
        {"key": "global"},
        {"$set": updates},
        upsert=True,
        return_document=True,
    )
    await append_admin_log(
        db,
        "SETTINGS_UPDATED",
        admin_user,
        "Competition Settings",
        f"Updated keys: {', '.join(k for k in updates if k != 'updated_at')}.",
    )
    return {"settings": serialize_doc(updated)}


@router.get("/logs")
async def list_admin_logs(
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    _ = admin_user
    logs = await db.admin_logs.find({}).sort("timestamp", -1).limit(300).to_list(300)
    return {"logs": [serialize_doc(l) for l in logs]}


@router.get("/leaderboard/export")
async def export_leaderboard_csv(
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> Response:
    _ = admin_user
    rows = await compute_leaderboard(db)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        ["Rank", "Name", "College", "Department", "Total Points", "Completed Levels", "Accuracy %", "Total Time (s)"]
    )
    for r in rows:
        writer.writerow(
            [
                r["rank"],
                r["name"],
                r["college"],
                r["department"],
                r["total_points"],
                r["completed_levels"],
                r["accuracy"],
                r["total_time_seconds"],
            ]
        )
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=innovi_leaderboard.csv"},
    )


@router.post("/leaderboard/reset")
async def reset_leaderboard(
    payload: LeaderboardResetRequest,
    admin_user: dict[str, Any] = Depends(require_admin),
    db: Any = Depends(get_database),
) -> dict[str, str]:
    if payload.confirmation_phrase.strip() != "RESET ARENA":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Confirmation phrase must equal 'RESET ARENA'.",
        )

    now = datetime.now(timezone.utc)
    if payload.archive_snapshot:
        snapshot = await compute_leaderboard(db)
        await db.leaderboard_archives.insert_one(
            {
                "archived_at": now,
                "archived_by": admin_user["name"],
                "standings": snapshot,
            }
        )

    await db.progress.update_many(
        {},
        {
            "$set": {
                "completed_levels": [],
                "in_progress_levels": [1],
                "hint_used_levels": [],
                "first_attempt_levels": [],
                "total_points": 0,
                "total_time_seconds": 0,
                "level_started_at": {"1": now},
                "updated_at": now,
            }
        },
    )
    await db.submissions.delete_many({})
    await db.achievements.delete_many({})

    await append_admin_log(
        db,
        "LEADERBOARD_RESET",
        admin_user,
        "All Participants",
        f"Leaderboard reset (snapshot archived={payload.archive_snapshot}).",
    )
    return {"message": "Leaderboard and participant progress reset."}
