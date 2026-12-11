"""Authentication routes: registration, participant/admin login, current user."""

from typing import Any

from fastapi import APIRouter, Depends, Request, status

from backend.config import get_settings
from backend.database import get_database
from backend.middleware.auth import get_current_user
from backend.middleware.rate_limit import SlidingWindowRateLimiter, client_rate_key
from backend.schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    RegisterRequest,
    TokenResponse,
)
from backend.services.auth_service import authenticate_user, register_participant

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
_auth_limiter = SlidingWindowRateLimiter(
    max_requests=get_settings().AUTH_RATE_LIMIT_PER_MINUTE,
    window_seconds=60,
)


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
)
async def register(
    request: Request,
    payload: RegisterRequest,
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    _auth_limiter.check(client_rate_key(request, "register"))
    return await register_participant(db, payload)


@router.post("/login", response_model=TokenResponse)
async def login(
    request: Request,
    payload: LoginRequest,
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    _auth_limiter.check(client_rate_key(request, "login"))
    return await authenticate_user(db, payload, expected_role="participant")


@router.post("/admin/login", response_model=TokenResponse)
async def admin_login(
    request: Request,
    payload: LoginRequest,
    db: Any = Depends(get_database),
) -> dict[str, Any]:
    _auth_limiter.check(client_rate_key(request, "admin_login"))
    return await authenticate_user(db, payload, expected_role="admin")


@router.get("/me")
async def get_me(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    return {"user": current_user}


@router.post("/forgot-password")
async def forgot_password(payload: ForgotPasswordRequest) -> dict[str, str]:
    return {
        "message": f"If an account exists for {payload.email.strip().lower()}, password reset instructions have been queued."
    }
