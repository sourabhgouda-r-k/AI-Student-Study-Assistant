"""Input validation utilities for backend routes."""

from datetime import date
from bson import ObjectId
from config import Config


def is_valid_object_id(value: str) -> bool:
    """Return True if value is a valid 24-char MongoDB ObjectId."""
    return isinstance(value, str) and ObjectId.is_valid(value)


def parse_object_id(value: str, label: str = "ID") -> ObjectId:
    """Parse an ObjectId or raise ValueError with a friendly message."""
    if not is_valid_object_id(value):
        raise ValueError(f"Invalid {label}: must be a valid MongoDB ObjectId.")
    return ObjectId(value)


def allowed_pdf_file(filename: str) -> bool:
    """Verify that the uploaded filename has an allowed PDF extension."""
    if not filename or "." not in filename:
        return False
    ext = filename.rsplit(".", 1)[1].lower()
    return ext in Config.ALLOWED_EXTENSIONS


def require_non_empty_string(data: dict, field: str, max_length: int = 5000) -> str:
    """Extract and validate a non-empty string field from a JSON payload."""
    if not isinstance(data, dict):
        raise ValueError("Request body must be a JSON object.")
    value = data.get(field)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"'{field}' is required and must be a non-empty string.")
    cleaned = value.strip()
    if len(cleaned) > max_length:
        raise ValueError(f"'{field}' must not exceed {max_length} characters.")
    return cleaned


def validate_difficulty(value: str | None) -> str:
    """Validate quiz difficulty."""
    allowed = {"beginner", "intermediate", "advanced"}
    normalized = (value or "intermediate").strip().lower()
    if normalized not in allowed:
        raise ValueError("Difficulty must be one of: beginner, intermediate, advanced.")
    return normalized


def validate_priority(value: str | None) -> str:
    """Validate study planner task priority."""
    allowed = {"low", "medium", "high"}
    normalized = (value or "medium").strip().lower()
    if normalized not in allowed:
        raise ValueError("Priority must be one of: low, medium, high.")
    return normalized


def validate_iso_date(value: str | None, field: str = "due_date") -> str:
    """Validate YYYY-MM-DD date string."""
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"'{field}' is required in YYYY-MM-DD format.")
    cleaned = value.strip()
    try:
        date.fromisoformat(cleaned)
    except ValueError as exc:
        raise ValueError(f"'{field}' must be a valid date in YYYY-MM-DD format.") from exc
    return cleaned


def validate_int_range(value, field: str, minimum: int, maximum: int, default: int) -> int:
    """Validate an integer parameter within inclusive bounds."""
    if value is None or value == "":
        return default
    try:
        parsed = int(value)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"'{field}' must be an integer.") from exc
    if parsed < minimum or parsed > maximum:
        raise ValueError(f"'{field}' must be between {minimum} and {maximum}.")
    return parsed
