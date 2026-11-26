"""Shared helper functions for serialization, dates, and API responses."""

from datetime import datetime, timezone
from bson import ObjectId
from flask import jsonify


def utc_now() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


def serialize_value(value):
    """Recursively convert MongoDB ObjectIds and datetimes into JSON-safe values."""
    if isinstance(value, ObjectId):
        return str(value)
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.isoformat()
    if isinstance(value, list):
        return [serialize_value(item) for item in value]
    if isinstance(value, dict):
        return {key: serialize_value(val) for key, val in value.items()}
    return value


def serialize_doc(doc: dict | None) -> dict | None:
    """Serialize a MongoDB document, renaming `_id` to `id`."""
    if doc is None:
        return None
    serialized = serialize_value(doc)
    if "_id" in serialized:
        serialized["id"] = serialized.pop("_id")
    return serialized


def success_response(data=None, message: str | None = None, status_code: int = 200):
    """Build a consistent success JSON response."""
    payload = {"status": "success"}
    if message:
        payload["message"] = message
    if data is not None:
        if isinstance(data, dict):
            payload.update(data)
        else:
            payload["data"] = data
    return jsonify(payload), status_code


def error_response(message: str, status_code: int = 400, code: str | None = None, details=None):
    """Build a consistent error JSON response."""
    payload = {
        "status": "error",
        "message": message,
    }
    if code:
        payload["code"] = code
    if details is not None:
        payload["details"] = details
    return jsonify(payload), status_code
