"""MongoDB document serialization and ObjectId conversion helpers."""

from datetime import datetime
from typing import Any

from bson import ObjectId


def parse_object_id(value: str) -> ObjectId | None:
    """Safely parse a string into a BSON ObjectId, returning None if invalid."""
    if not value or not ObjectId.is_valid(value):
        return None
    return ObjectId(value)


def serialize_value(val: Any) -> Any:
    """Recursively convert BSON ObjectIds and datetimes into JSON-safe types."""
    if isinstance(val, ObjectId):
        return str(val)
    if isinstance(val, datetime):
        return val.isoformat()
    if isinstance(val, list):
        return [serialize_value(item) for item in val]
    if isinstance(val, dict):
        return {k: serialize_value(v) for k, v in val.items()}
    return val


def serialize_doc(doc: dict[str, Any] | None) -> dict[str, Any] | None:
    """Normalize a MongoDB document, mapping `_id` to `id`."""
    if doc is None:
        return None
    out = serialize_value(dict(doc))
    if "_id" in out:
        out["id"] = out.pop("_id")
    return out
