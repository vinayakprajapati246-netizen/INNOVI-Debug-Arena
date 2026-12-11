"""Authentication, registration, and user profile sanitization service."""

from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException, status
from pymongo.errors import DuplicateKeyError

from backend.schemas.auth import LoginRequest, RegisterRequest
from backend.utils.security import (
    create_access_token,
    hash_password,
    verify_password,
)
from backend.utils.serializers import serialize_doc


def sanitize_user(user_doc: dict[str, Any]) -> dict[str, Any]:
    """Strip sensitive fields before returning user data to clients."""
    doc = serialize_doc(user_doc) or {}
    doc.pop("password_hash", None)
    return doc


async def register_participant(
    db: Any, payload: RegisterRequest
) -> dict[str, Any]:
    """Register a new individual participant and initialize Level 1 progress."""
    settings_doc = await db.competition_settings.find_one({"key": "global"})
    if settings_doc and not settings_doc.get("registrations_open", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Registrations are currently closed by the administrator.",
        )

    if payload.password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password and confirmation password do not match.",
        )

    now = datetime.now(timezone.utc)
    user_doc = {
        "name": payload.name.strip(),
        "email": payload.email,
        "password_hash": hash_password(payload.password),
        "role": "participant",
        "college": payload.college.strip(),
        "department": payload.department.strip(),
        "contact": payload.contact.strip(),
        "status": "active",
        "created_at": now,
        "updated_at": now,
    }

    try:
        res = await db.users.insert_one(user_doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        ) from exc

    user_id = res.inserted_id
    await db.progress.insert_one(
        {
            "user_id": user_id,
            "completed_levels": [],
            "in_progress_levels": [1],
            "hint_used_levels": [],
            "first_attempt_levels": [],
            "total_points": 0,
            "total_time_seconds": 0,
            "level_started_at": {"1": now},
            "updated_at": now,
        }
    )

    user_doc["_id"] = user_id
    token = create_access_token(str(user_id), "participant")
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": sanitize_user(user_doc),
    }


async def authenticate_user(
    db: Any, payload: LoginRequest, expected_role: str | None = None
) -> dict[str, Any]:
    """Authenticate participant or admin credentials and issue a JWT."""
    user = await db.users.find_one({"email": payload.email})
    if not user or not verify_password(payload.password, user.get("password_hash", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if expected_role and user.get("role") != expected_role:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied for this portal.",
        )

    if user.get("status") == "blocked":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is blocked. Contact the competition administrator.",
        )

    token = create_access_token(str(user["_id"]), user["role"])
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": sanitize_user(user),
    }
