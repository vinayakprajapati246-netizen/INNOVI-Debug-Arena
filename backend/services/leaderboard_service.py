"""Dynamic leaderboard computation from MongoDB records."""

from typing import Any


async def compute_leaderboard(db: Any, search: str = "") -> list[dict[str, Any]]:
    """Compute rankings sorted by total_points desc, then total_time_seconds asc."""
    participants = await db.users.find({"role": "participant"}).to_list(length=5000)
    progress_docs = await db.progress.find({}).to_list(length=5000)
    progress_by_user = {str(p["user_id"]): p for p in progress_docs}

    sub_stats_pipeline = [
        {
            "$group": {
                "_id": "$user_id",
                "total": {"$sum": 1},
                "accepted": {
                    "$sum": {"$cond": [{"$eq": ["$status", "Accepted"]}, 1, 0]}
                },
            }
        }
    ]
    sub_stats = await db.submissions.aggregate(sub_stats_pipeline).to_list(length=5000)
    stats_by_user = {str(s["_id"]): s for s in sub_stats}

    rows: list[dict[str, Any]] = []
    for user in participants:
        uid = str(user["_id"])
        prog = progress_by_user.get(uid, {})
        st = stats_by_user.get(uid, {"total": 0, "accepted": 0})
        total_subs = st["total"]
        accuracy = round((st["accepted"] / total_subs) * 100) if total_subs > 0 else 0
        completed_count = len(prog.get("completed_levels", []))

        rows.append(
            {
                "user_id": uid,
                "name": user["name"],
                "college": user.get("college", ""),
                "department": user.get("department", ""),
                "total_points": prog.get("total_points", 0),
                "completed_levels": completed_count,
                "accuracy": accuracy,
                "total_time_seconds": prog.get("total_time_seconds", 0),
                "status": user.get("status", "active"),
            }
        )

    rows.sort(
        key=lambda r: (
            -r["total_points"],
            r["total_time_seconds"],
            -r["completed_levels"],
        )
    )

    ranked = [{"rank": idx + 1, **row} for idx, row in enumerate(rows)]

    q = search.strip().lower()
    if q:
        ranked = [
            r
            for r in ranked
            if q in r["name"].lower() or q in r["college"].lower()
        ]
    return ranked


async def append_admin_log(
    db: Any,
    action: str,
    admin_user: dict[str, Any],
    target: str,
    details: str,
) -> None:
    """Persist an administrative audit event to MongoDB."""
    from datetime import datetime, timezone

    await db.admin_logs.insert_one(
        {
            "action": action,
            "admin_id": admin_user["id"],
            "admin_name": admin_user["name"],
            "target": target,
            "details": details,
            "timestamp": datetime.now(timezone.utc),
        }
    )
