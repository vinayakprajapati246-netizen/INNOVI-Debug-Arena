"""Automated API, RBAC, Progression, Scoring, and Security Test Suite.

Run after installing dependencies (`pip install -r requirements.txt`):
    pytest -v tests/test_api.py
"""

from collections.abc import Iterable
from datetime import datetime, timezone
from typing import Any
from unittest.mock import AsyncMock, patch

from bson import ObjectId
from fastapi.testclient import TestClient
from pymongo.errors import DuplicateKeyError

from backend.database import get_database
from backend.main import app
from backend.utils.security import hash_password
from backend.utils.seed_data import ensure_seed_data


class _InsertResult:
    def __init__(self, inserted_id: Any) -> None:
        self.inserted_id = inserted_id


class _UpdateResult:
    def __init__(self, modified_count: int) -> None:
        self.modified_count = modified_count


def _match_filter(doc: dict[str, Any], flt: dict[str, Any]) -> bool:
    for key, expected in flt.items():
        if key == "completed_levels" and isinstance(expected, dict) and "$ne" in expected:
            if expected["$ne"] in doc.get("completed_levels", []):
                return False
            continue
        if doc.get(key) != expected:
            return False
    return True


class _InMemoryCursor:
    def __init__(self, docs: list[dict[str, Any]]) -> None:
        self._docs = list(docs)

    def sort(self, field: str, direction: int) -> "_InMemoryCursor":
        self._docs.sort(key=lambda d: d.get(field) or 0, reverse=(direction < 0))
        return self

    def limit(self, n: int) -> "_InMemoryCursor":
        self._docs = self._docs[:n]
        return self

    async def to_list(self, length: int = 1000) -> list[dict[str, Any]]:
        return [dict(d) for d in self._docs[:length]]


class InMemoryCollection:
    """Minimal async MongoDB collection mock for isolated API testing."""

    def __init__(self, unique_fields: Iterable[str] = ()) -> None:
        self.docs: list[dict[str, Any]] = []
        self.unique_fields = set(unique_fields)

    async def create_index(self, *args: Any, **kwargs: Any) -> None:
        return None

    async def count_documents(self, flt: dict[str, Any]) -> int:
        return sum(1 for d in self.docs if _match_filter(d, flt))

    async def find_one(self, flt: dict[str, Any]) -> dict[str, Any] | None:
        for d in self.docs:
            if _match_filter(d, flt):
                return dict(d)
        return None

    def find(self, flt: dict[str, Any]) -> _InMemoryCursor:
        return _InMemoryCursor([d for d in self.docs if _match_filter(d, flt)])

    async def insert_one(self, doc: dict[str, Any]) -> _InsertResult:
        for uf in self.unique_fields:
            if uf in doc and any(d.get(uf) == doc[uf] for d in self.docs):
                raise DuplicateKeyError(f"Duplicate key on {uf}")
        copy = dict(doc)
        copy.setdefault("_id", ObjectId())
        self.docs.append(copy)
        return _InsertResult(copy["_id"])

    async def update_one(
        self, flt: dict[str, Any], update: dict[str, Any], upsert: bool = False
    ) -> _UpdateResult:
        for d in self.docs:
            if _match_filter(d, flt):
                self._apply_update(d, update)
                return _UpdateResult(1)
        if upsert:
            new_doc = dict(flt)
            self._apply_update(new_doc, update, is_insert=True)
            new_doc.setdefault("_id", ObjectId())
            self.docs.append(new_doc)
            return _UpdateResult(1)
        return _UpdateResult(0)

    async def update_many(self, flt: dict[str, Any], update: dict[str, Any]) -> _UpdateResult:
        count = 0
        for d in self.docs:
            if _match_filter(d, flt):
                self._apply_update(d, update)
                count += 1
        return _UpdateResult(count)

    async def find_one_and_update(
        self,
        flt: dict[str, Any],
        update: dict[str, Any],
        upsert: bool = False,
        return_document: bool = True,
    ) -> dict[str, Any] | None:
        await self.update_one(flt, update, upsert=upsert)
        return await self.find_one(flt)

    async def find_one_and_delete(self, flt: dict[str, Any]) -> dict[str, Any] | None:
        for idx, d in enumerate(self.docs):
            if _match_filter(d, flt):
                return dict(self.docs.pop(idx))
        return None

    async def delete_many(self, flt: dict[str, Any]) -> None:
        self.docs = [d for d in self.docs if not _match_filter(d, flt)]

    def aggregate(self, pipeline: list[dict[str, Any]]) -> _InMemoryCursor:
        grouped: dict[Any, dict[str, Any]] = {}
        for d in self.docs:
            uid = d["user_id"]
            if uid not in grouped:
                grouped[uid] = {"_id": uid, "total": 0, "accepted": 0}
            grouped[uid]["total"] += 1
            if d.get("status") == "Accepted":
                grouped[uid]["accepted"] += 1
        return _InMemoryCursor(list(grouped.values()))

    @staticmethod
    def _apply_update(doc: dict[str, Any], update: dict[str, Any], is_insert: bool = False) -> None:
        for k, v in update.get("$set", {}).items():
            if "." in k:
                parent, child = k.split(".", 1)
                doc.setdefault(parent, {})[child] = v
            else:
                doc[k] = v
        if is_insert:
            for k, v in update.get("$setOnInsert", {}).items():
                doc.setdefault(k, v)
        for k, v in update.get("$inc", {}).items():
            doc[k] = doc.get(k, 0) + v
        for k, v in update.get("$addToSet", {}).items():
            arr = doc.setdefault(k, [])
            if v not in arr:
                arr.append(v)
        for k, v in update.get("$pull", {}).items():
            if k in doc and isinstance(doc[k], list):
                doc[k] = [x for x in doc[k] if x != v]


class InMemoryDB:
    def __init__(self) -> None:
        self.users = InMemoryCollection(unique_fields=("email",))
        self.levels = InMemoryCollection(unique_fields=("level_number",))
        self.questions = InMemoryCollection()
        self.submissions = InMemoryCollection()
        self.progress = InMemoryCollection(unique_fields=("user_id",))
        self.competition_settings = InMemoryCollection()
        self.admin_logs = InMemoryCollection()
        self.achievements = InMemoryCollection()
        self.leaderboard_archives = InMemoryCollection()


def _make_test_client() -> tuple[TestClient, InMemoryDB]:
    db = InMemoryDB()
    import asyncio

    asyncio.run(ensure_seed_data(db))
    asyncio.run(
        db.users.insert_one(
            {
                "name": "Vinayak Prajapati",
                "email": "vinayakprajapati1470@gmail.com",
                "password_hash": hash_password("Vinayak@DEBUG#"),
                "role": "admin",
                "college": "INNOVI",
                "department": "CSE",
                "contact": "",
                "status": "active",
                "created_at": datetime.now(timezone.utc),
            }
        )
    )
    app.dependency_overrides[get_database] = lambda: db
    return TestClient(app, raise_server_exceptions=True), db


def test_registration_sequential_lock_scoring_and_rbac() -> None:
    client, _ = _make_test_client()

    # 1. Register participant
    reg = client.post(
        "/api/auth/register",
        json={
            "name": "Test Coder",
            "email": "coder@innovi.edu",
            "password": "Password123",
            "confirm_password": "Password123",
            "college": "INNOVI",
            "department": "CSE",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Duplicate registration rejected
    dup = client.post(
        "/api/auth/register",
        json={
            "name": "Test Coder",
            "email": "coder@innovi.edu",
            "password": "Password123",
            "confirm_password": "Password123",
            "college": "INNOVI",
            "department": "CSE",
        },
    )
    assert dup.status_code == 409

    # 3. Participant cannot access Admin routes
    assert client.get("/api/admin/dashboard", headers=headers).status_code == 403

    # 4. Locked level 2 cannot be fetched or submitted
    assert client.get("/api/challenges/2", headers=headers).status_code == 403

    # 5. Hidden test cases are never exposed on Level 1
    lvl1 = client.get("/api/challenges/1", headers=headers)
    assert lvl1.status_code == 200
    assert "hidden_test_cases" not in lvl1.json()["question"]

    # 6. Solve Level 1 on first attempt without hint -> 100 + 20 = 120 pts, unlocks Level 2
    passing_eval = {
        "compiled": True,
        "passed": True,
        "status": "Accepted",
        "error": "",
        "sample_passed": True,
        "execution_time_ms": 22,
        "memory_kb": 12000,
        "hidden_passed_count": 3,
        "hidden_total_count": 3,
    }
    with patch(
        "backend.routes.challenges.evaluate_test_suite",
        new=AsyncMock(return_value=passing_eval),
    ):
        sub1 = client.post(
            "/api/challenges/submit",
            headers=headers,
            json={"level_number": 1, "language": "python", "source_code": "print(150)"},
        )
        assert sub1.status_code == 200
        body = sub1.json()
        assert body["points_awarded"] == 120
        assert body["bonus_awarded"] == 20
        assert body["newly_unlocked_level"] == 2

        # Duplicate point prevention on re-submission
        sub1_again = client.post(
            "/api/challenges/submit",
            headers=headers,
            json={"level_number": 1, "language": "python", "source_code": "print(150)"},
        )
        assert sub1_again.status_code == 200
        assert sub1_again.json()["points_awarded"] == 0
        assert sub1_again.json()["total_points"] == 120

    # 7. Level 2 is now unlocked; revealing hint forfeits +20 bonus
    assert client.get("/api/challenges/2", headers=headers).status_code == 200
    hint_res = client.post("/api/challenges/hint", headers=headers, json={"level_number": 2})
    assert hint_res.status_code == 200
    assert hint_res.json()["first_attempt_bonus_eligible"] is False

    with patch(
        "backend.routes.challenges.evaluate_test_suite",
        new=AsyncMock(return_value=passing_eval),
    ):
        sub2 = client.post(
            "/api/challenges/submit",
            headers=headers,
            json={"level_number": 2, "language": "python", "source_code": "print('YES')"},
        )
        assert sub2.json()["points_awarded"] == 100
        assert sub2.json()["bonus_awarded"] == 0
        assert sub2.json()["total_points"] == 220

    # 8. Admin login & delete participant works and logs audit event
    adm = client.post(
        "/api/auth/admin/login",
        json={"email": "vinayakprajapati1470@gmail.com", "password": "Vinayak@DEBUG#"},
    )
    assert adm.status_code == 200
    adm_headers = {"Authorization": f"Bearer {adm.json()['access_token']}"}
    participants = client.get("/api/admin/participants", headers=adm_headers).json()["participants"]
    assert len(participants) == 1
    del_res = client.delete(
        f"/api/admin/participants/{participants[0]['id']}", headers=adm_headers
    )
    assert del_res.status_code == 200
    logs = client.get("/api/admin/logs", headers=adm_headers).json()["logs"]
    assert any(l["action"] == "PARTICIPANT_DELETED" for l in logs)
