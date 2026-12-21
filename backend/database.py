"""Async MongoDB connection management and collection indexes."""

from typing import Any, Optional

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from backend.config import get_settings


class DatabaseManager:
    """Holds the active Motor client and database instance."""

    client: Optional[AsyncIOMotorClient] = None
    db: Optional[AsyncIOMotorDatabase] = None


db_manager = DatabaseManager()


async def connect_to_mongo() -> None:
    """Connect to MongoDB and ensure required indexes exist."""
    settings = get_settings()
    db_manager.client = AsyncIOMotorClient(
        settings.MONGODB_URI,
        tz_aware=True,
        serverSelectionTimeoutMS=5000,
    )
    db_manager.db = db_manager.client[settings.MONGODB_DB_NAME]
    await ensure_indexes(db_manager.db)


async def close_mongo_connection() -> None:
    """Close MongoDB client gracefully on shutdown."""
    if db_manager.client is not None:
        db_manager.client.close()
        db_manager.client = None
        db_manager.db = None


def get_database() -> Any:
    """Return active database handle for FastAPI dependencies."""
    if db_manager.db is None:
        raise RuntimeError("Database connection is not initialized.")
    return db_manager.db


async def ensure_indexes(db: Any) -> None:
    """Create unique and query-performance indexes across collections."""
    await db.users.create_index("email", unique=True)
    await db.users.create_index("role")
    await db.levels.create_index("level_number", unique=True)
    await db.questions.create_index("difficulty")
    await db.progress.create_index("user_id", unique=True)
    await db.submissions.create_index([("user_id", 1), ("level_number", 1)])
    await db.submissions.create_index("created_at")
    await db.admin_logs.create_index("timestamp")
    await db.achievements.create_index([("user_id", 1), ("badge_id", 1)], unique=True)
