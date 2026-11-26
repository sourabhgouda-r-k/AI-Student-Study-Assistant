"""Smart Study Planner CRUD, progress tracking, and weekly schedule grouping."""

from datetime import date, timedelta
from database import get_db
from utils.helpers import serialize_doc, utc_now
from utils.validators import (
    parse_object_id,
    require_non_empty_string,
    validate_iso_date,
    validate_priority,
)


def create_task(data: dict) -> dict:
    """Create a new study planner task in MongoDB."""
    subject = require_non_empty_string(data, "subject", max_length=120)
    topic = require_non_empty_string(data, "topic", max_length=250)
    due_date = validate_iso_date(data.get("due_date"))
    priority = validate_priority(data.get("priority"))
    notes = str(data.get("notes") or "").strip()[:1000]
    estimated_hours = data.get("estimated_hours", 1)
    try:
        estimated_hours = max(0.5, min(24.0, float(estimated_hours)))
    except (TypeError, ValueError):
        estimated_hours = 1.0

    now = utc_now()
    task_doc = {
        "subject": subject,
        "topic": topic,
        "due_date": due_date,
        "priority": priority,
        "notes": notes,
        "estimated_hours": estimated_hours,
        "completed": False,
        "completed_at": None,
        "created_at": now,
        "updated_at": now,
    }

    db = get_db()
    inserted = db.study_plans.insert_one(task_doc)
    task_doc["_id"] = inserted.inserted_id
    return serialize_doc(task_doc)


def list_tasks() -> dict:
    """List all study tasks with progress metrics and a 7-day weekly schedule."""
    db = get_db()
    tasks = [
        serialize_doc(doc)
        for doc in db.study_plans.find().sort([("completed", 1), ("due_date", 1), ("created_at", -1)])
    ]

    total = len(tasks)
    completed_count = sum(1 for t in tasks if t.get("completed"))
    pending_count = total - completed_count
    completion_rate = round((completed_count / total) * 100, 1) if total > 0 else 0.0

    today = date.today()
    week_days = []
    for offset in range(7):
        day_obj = today + timedelta(days=offset)
        iso_day = day_obj.isoformat()
        day_tasks = [t for t in tasks if t.get("due_date") == iso_day]
        week_days.append(
            {
                "date": iso_day,
                "label": day_obj.strftime("%a, %d %b"),
                "is_today": offset == 0,
                "tasks": day_tasks,
            }
        )

    return {
        "tasks": tasks,
        "summary": {
            "total": total,
            "completed": completed_count,
            "pending": pending_count,
            "completion_rate": completion_rate,
        },
        "weekly_schedule": week_days,
    }


def update_task(task_id: str, data: dict) -> dict:
    """Update fields or completion status on a study planner task."""
    oid = parse_object_id(task_id, "task_id")
    if not isinstance(data, dict):
        raise ValueError("Request body must be a JSON object.")

    updates = {}
    if "subject" in data:
        updates["subject"] = require_non_empty_string(data, "subject", max_length=120)
    if "topic" in data:
        updates["topic"] = require_non_empty_string(data, "topic", max_length=250)
    if "due_date" in data:
        updates["due_date"] = validate_iso_date(data.get("due_date"))
    if "priority" in data:
        updates["priority"] = validate_priority(data.get("priority"))
    if "notes" in data:
        updates["notes"] = str(data.get("notes") or "").strip()[:1000]
    if "estimated_hours" in data:
        try:
            updates["estimated_hours"] = max(0.5, min(24.0, float(data["estimated_hours"])))
        except (TypeError, ValueError) as exc:
            raise ValueError("'estimated_hours' must be a number.") from exc
    if "completed" in data:
        completed = bool(data["completed"])
        updates["completed"] = completed
        updates["completed_at"] = utc_now() if completed else None

    if not updates:
        raise ValueError("No valid fields provided for update.")

    updates["updated_at"] = utc_now()
    db = get_db()
    updated = db.study_plans.find_one_and_update(
        {"_id": oid},
        {"$set": updates},
        return_document=True,
    )
    if not updated:
        raise LookupError("Study task not found.")
    return serialize_doc(updated)


def delete_task(task_id: str) -> bool:
    """Delete a study planner task."""
    oid = parse_object_id(task_id, "task_id")
    db = get_db()
    result = db.study_plans.delete_one({"_id": oid})
    return result.deleted_count > 0
