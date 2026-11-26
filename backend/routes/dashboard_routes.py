"""Dashboard overview and student profile routes."""

from flask import Blueprint, request
from config import Config
from database import get_db
from utils.helpers import error_response, serialize_doc, success_response, utc_now

dashboard_bp = Blueprint("dashboard", __name__)


def _get_or_create_profile(db) -> dict:
    profile = db.users.find_one({"profile_id": "default_student"})
    if not profile:
        now = utc_now()
        profile = {
            "profile_id": "default_student",
            "name": "MCA Student",
            "course": "MCA 3rd Semester",
            "focus_subject": "Generative AI & LLMs",
            "daily_goal_hours": 3,
            "created_at": now,
            "updated_at": now,
        }
        inserted = db.users.insert_one(profile)
        profile["_id"] = inserted.inserted_id
    return serialize_doc(profile)


@dashboard_bp.route("/dashboard", methods=["GET"])
def get_dashboard():
    """Return aggregated counts, recent activity, and student profile."""
    db = get_db()
    profile = _get_or_create_profile(db)

    notes_count = db.documents.count_documents({})
    quizzes_completed = db.quiz_results.count_documents({})
    flashcards_total = db.flashcards.count_documents({})
    flashcards_known = db.flashcards.count_documents({"status": "known"})
    tasks_total = db.study_plans.count_documents({})
    tasks_completed = db.study_plans.count_documents({"completed": True})
    conversations_count = db.conversations.count_documents({})

    avg_score = 0.0
    if quizzes_completed > 0:
        pipeline = [{"$group": {"_id": None, "avg": {"$avg": "$score_percent"}}}]
        agg = list(db.quiz_results.aggregate(pipeline))
        if agg and agg[0].get("avg") is not None:
            avg_score = round(float(agg[0]["avg"]), 1)

    # Gather recent activity items across collections.
    activity = []
    for doc in db.documents.find().sort("created_at", -1).limit(3):
        item = serialize_doc(doc)
        activity.append(
            {
                "type": "note",
                "title": f"Uploaded note: {item.get('title') or item.get('original_filename')}",
                "meta": f"{item.get('page_count', 0)} pages",
                "timestamp": item.get("created_at"),
                "path": "/notes",
            }
        )

    for res in db.quiz_results.find().sort("created_at", -1).limit(3):
        item = serialize_doc(res)
        activity.append(
            {
                "type": "quiz",
                "title": f"Completed quiz: {item.get('topic')}",
                "meta": f"Score: {item.get('score_percent')}% ({item.get('correct_answers')}/{item.get('total_questions')})",
                "timestamp": item.get("created_at"),
                "path": "/quiz",
            }
        )

    for task in db.study_plans.find().sort("updated_at", -1).limit(3):
        item = serialize_doc(task)
        state = "Completed" if item.get("completed") else f"Due {item.get('due_date')}"
        activity.append(
            {
                "type": "planner",
                "title": f"{item.get('subject')}: {item.get('topic')}",
                "meta": state,
                "timestamp": item.get("updated_at") or item.get("created_at"),
                "path": "/planner",
            }
        )

    for convo in db.conversations.find().sort("updated_at", -1).limit(2):
        item = serialize_doc(convo)
        activity.append(
            {
                "type": "chat",
                "title": f"Tutor chat: {item.get('title', 'Study Chat')}",
                "meta": f"{len(item.get('messages', []))} messages",
                "timestamp": item.get("updated_at"),
                "path": "/chat",
            }
        )

    activity.sort(key=lambda x: x.get("timestamp") or "", reverse=True)

    return success_response(
        {
            "profile": profile,
            "stats": {
                "notes_count": notes_count,
                "quizzes_completed": quizzes_completed,
                "avg_quiz_score": avg_score,
                "flashcards_total": flashcards_total,
                "flashcards_known": flashcards_known,
                "tasks_total": tasks_total,
                "tasks_completed": tasks_completed,
                "conversations_count": conversations_count,
            },
            "system": {
                "gemini_configured": Config.is_gemini_configured(),
                "gemini_model": Config.GEMINI_MODEL,
            },
            "recent_activity": activity[:8],
        }
    )


@dashboard_bp.route("/profile", methods=["GET"])
def get_profile():
    """Return the active student profile."""
    db = get_db()
    return success_response({"profile": _get_or_create_profile(db)})


@dashboard_bp.route("/profile", methods=["PUT", "PATCH"])
def update_profile():
    """Update student profile preferences."""
    data = request.get_json(silent=True) or {}
    if not isinstance(data, dict):
        return error_response("Request body must be a JSON object.", 400)

    updates = {}
    for field, max_len in (("name", 80), ("course", 120), ("focus_subject", 120)):
        if field in data and isinstance(data[field], str) and data[field].strip():
            updates[field] = data[field].strip()[:max_len]

    if "daily_goal_hours" in data:
        try:
            hours = float(data["daily_goal_hours"])
            if not 0.5 <= hours <= 16:
                return error_response("'daily_goal_hours' must be between 0.5 and 16.", 400)
            updates["daily_goal_hours"] = hours
        except (TypeError, ValueError):
            return error_response("'daily_goal_hours' must be a valid number.", 400)

    if not updates:
        return error_response("No valid profile fields provided.", 400)

    updates["updated_at"] = utc_now()
    db = get_db()
    _get_or_create_profile(db)
    updated = db.users.find_one_and_update(
        {"profile_id": "default_student"},
        {"$set": updates},
        return_document=True,
    )
    return success_response({"profile": serialize_doc(updated)}, message="Profile updated.")
