"""Challenge workspace, hint reveal, sample run, and verified submission routes."""

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status

from backend.config import get_settings
from backend.database import get_database
from backend.middleware.auth import require_participant
from backend.middleware.rate_limit import SlidingWindowRateLimiter, client_rate_key
from backend.schemas.challenge import CodeExecutionRequest, RevealHintRequest
from backend.services.competition_service import (
    process_submission_outcome,
    record_hint_usage,
    strip_private_question_fields,
    validate_level_access,
)
from backend.services.executor_service import (
    CodeExecutionUnavailableError,
    evaluate_test_suite,
)
from backend.utils.serializers import serialize_doc

router = APIRouter(prefix="/api/challenges", tags=["Challenges"])
_exec_limiter = SlidingWindowRateLimiter(
    max_requests=get_settings().SUBMISSION_RATE_LIMIT_PER_MINUTE,
    window_seconds=60,
)


@router.get("/{level_number}")
async def get_challenge(
    level_number: int,
    user: dict[str, Any] = Depends(require_participant),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    level, question, progress = await validate_level_access(db, user["id"], level_number)

    # Mark in-progress & start timestamp if not yet completed
    oid = progress["user_id"]
    if level_number not in progress.get("completed_levels", []):
        started_key = f"level_started_at.{level_number}"
        update_set: dict[str, Any] = {"updated_at": datetime.now(timezone.utc)}
        if str(level_number) not in (progress.get("level_started_at") or {}):
            update_set[started_key] = datetime.now(timezone.utc)
        await db.progress.update_one(
            {"user_id": oid},
            {"$addToSet": {"in_progress_levels": level_number}, "$set": update_set},
        )

    safe_question = strip_private_question_fields(question)
    hint_used = level_number in progress.get("hint_used_levels", [])
    prior_attempts = await db.submissions.count_documents(
        {"user_id": oid, "level_number": level_number}
    )

    if not hint_used:
        safe_question["hint"] = None

    return {
        "level": serialize_doc(level),
        "question": safe_question,
        "completed": level_number in progress.get("completed_levels", []),
        "hint_revealed": hint_used,
        "first_attempt_bonus_eligible": (
            level_number not in progress.get("completed_levels", [])
            and not hint_used
            and prior_attempts == 0
        ),
    }


@router.post("/hint")
async def reveal_hint(
    payload: RevealHintRequest,
    user: dict[str, Any] = Depends(require_participant),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    return await record_hint_usage(db, user["id"], payload.level_number)


@router.post("/run")
async def run_sample_code(
    request: Request,
    payload: CodeExecutionRequest,
    user: dict[str, Any] = Depends(require_participant),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    _exec_limiter.check(client_rate_key(request, f"run:{user['id']}"))
    _, question, _ = await validate_level_access(db, user["id"], payload.level_number)

    try:
        return await evaluate_test_suite(
            language=payload.language,
            source_code=payload.source_code,
            sample_input=question.get("sample_input", ""),
            sample_output=question.get("sample_output", ""),
            hidden_test_cases=question.get("hidden_test_cases", []),
            include_hidden=False,
        )
    except CodeExecutionUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.post("/submit")
async def submit_solution(
    request: Request,
    payload: CodeExecutionRequest,
    user: dict[str, Any] = Depends(require_participant),
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    _exec_limiter.check(client_rate_key(request, f"submit:{user['id']}"))

    settings_doc = await db.competition_settings.find_one({"key": "global"}) or {}
    if settings_doc.get("status", "Live") != "Live":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Competition is currently {settings_doc.get('status')}. Submissions are disabled.",
        )

    level, question, progress = await validate_level_access(
        db, user["id"], payload.level_number
    )

    try:
        eval_result = await evaluate_test_suite(
            language=payload.language,
            source_code=payload.source_code,
            sample_input=question.get("sample_input", ""),
            sample_output=question.get("sample_output", ""),
            hidden_test_cases=question.get("hidden_test_cases", []),
            include_hidden=True,
        )
    except CodeExecutionUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    return await process_submission_outcome(
        db=db,
        user=user,
        level=level,
        question=question,
        progress=progress,
        language=payload.language,
        eval_result=eval_result,
    )
