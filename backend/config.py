"""Application configuration loaded from environment variables."""

from functools import lru_cache
import os
from pathlib import Path

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


class Settings:
    """Central settings object for INNOVI Debug Arena."""

    APP_NAME: str = os.getenv("APP_NAME", "INNOVI Debug Arena")
    ENVIRONMENT: str = os.getenv("ENVIRONMENT", "development")
    DEBUG: bool = os.getenv("DEBUG", "true").lower() == "true"

    MONGODB_URI: str = os.getenv("MONGODB_URI", "mongodb://localhost:27017")
    MONGODB_DB_NAME: str = os.getenv("MONGODB_DB_NAME", "innovi_debug_arena")

    JWT_SECRET_KEY: str = os.getenv(
        "JWT_SECRET_KEY",
        "dev-insecure-change-me-in-production-innovi-debug-arena-secret",
    )
    JWT_ALGORITHM: str = os.getenv("JWT_ALGORITHM", "HS256")
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES: int = int(
        os.getenv("JWT_ACCESS_TOKEN_EXPIRE_MINUTES", "720")
    )

    CORS_ORIGINS: list[str] = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5500,http://127.0.0.1:5500,http://localhost:3000",
        ).split(",")
        if origin.strip()
    ]

    JUDGE0_API_URL: str = os.getenv("JUDGE0_API_URL", "https://ce.judge0.com").rstrip("/")
    JUDGE0_API_KEY: str = os.getenv("JUDGE0_API_KEY", "")
    JUDGE0_TIMEOUT_SECONDS: float = float(os.getenv("JUDGE0_TIMEOUT_SECONDS", "5.0"))
    JUDGE0_MEMORY_LIMIT_KB: int = int(os.getenv("JUDGE0_MEMORY_LIMIT_KB", "262144"))

    SUBMISSION_RATE_LIMIT_PER_MINUTE: int = int(
        os.getenv("SUBMISSION_RATE_LIMIT_PER_MINUTE", "12")
    )
    AUTH_RATE_LIMIT_PER_MINUTE: int = int(
        os.getenv("AUTH_RATE_LIMIT_PER_MINUTE", "20")
    )

    INITIAL_ADMIN_NAME: str = os.getenv("INITIAL_ADMIN_NAME", "Vinayak Prajapati")
    INITIAL_ADMIN_EMAIL: str = os.getenv("INITIAL_ADMIN_EMAIL", "")
    INITIAL_ADMIN_PASSWORD: str = os.getenv("INITIAL_ADMIN_PASSWORD", "")


@lru_cache
def get_settings() -> Settings:
    return Settings()
