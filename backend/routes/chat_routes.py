"""AI Chat Assistant routes with MongoDB conversation history."""

import uuid
from flask import Blueprint, request
from database import get_db
from services.ai_service import AIServiceError, generate_tutor_reply
from utils.helpers import error_response, serialize_doc, success_response, utc_now
from utils.validators import parse_object_id, require_non_empty_string

chat_bp = Blueprint("chat", __name__)


@chat_bp.route("", methods=["POST"])
def send_message():
    """Send an academic question to the AI tutor and persist the conversation."""
    data = request.get_json(silent=True) or {}
    try:
        message = require_non_empty_string(data, "message", max_length=4000)
    except ValueError as exc:
        return error_response(str(exc), 400, code="VALIDATION_ERROR")

    session_id = str(data.get("session_id") or "").strip() or uuid.uuid4().hex
    document_id = str(data.get("document_id") or "").strip() or None

    db = get_db()
    existing = db.conversations.find_one({"session_id": session_id})
    history = existing.get("messages", []) if existing else []

    doc_context = None
    doc_title = None
    if document_id:
        try:
            doc_oid = parse_object_id(document_id, "document_id")
            doc = db.documents.find_one({"_id": doc_oid})
            if doc and not doc.get("is_scanned") and doc.get("extracted_text"):
                doc_context = doc["extracted_text"]
                doc_title = doc.get("title") or doc.get("original_filename")
        except ValueError as exc:
            return error_response(str(exc), 400, code="VALIDATION_ERROR")

    try:
        reply = generate_tutor_reply(
            question=message,
            history=history,
            document_context=doc_context,
            document_title=doc_title,
        )
    except AIServiceError as exc:
        return error_response(exc.message, exc.status_code, code=exc.code)

    now = utc_now()
    user_msg = {"role": "user", "content": message, "timestamp": now}
    ai_msg = {"role": "assistant", "content": reply, "timestamp": now}

    if existing:
        db.conversations.update_one(
            {"_id": existing["_id"]},
            {
                "$push": {"messages": {"$each": [user_msg, ai_msg]}},
                "$set": {"updated_at": now},
            },
        )
        updated = db.conversations.find_one({"_id": existing["_id"]})
    else:
        title = message[:60] + ("..." if len(message) > 60 else "")
        convo = {
            "session_id": session_id,
            "title": title,
            "messages": [user_msg, ai_msg],
            "created_at": now,
            "updated_at": now,
        }
        inserted = db.conversations.insert_one(convo)
        convo["_id"] = inserted.inserted_id
        updated = convo

    serialized = serialize_doc(updated)
    return success_response(
        {
            "session_id": serialized["session_id"],
            "title": serialized.get("title"),
            "reply": reply,
            "messages": serialized.get("messages", []),
        }
    )


@chat_bp.route("/history", methods=["GET"])
def get_history():
    """Fetch conversation sessions or a specific session's message history."""
    session_id = request.args.get("session_id", "").strip()
    db = get_db()

    sessions = []
    for doc in db.conversations.find().sort("updated_at", -1).limit(30):
        item = serialize_doc(doc)
        msgs = item.get("messages", [])
        sessions.append(
            {
                "id": item["id"],
                "session_id": item["session_id"],
                "title": item.get("title") or "Study Chat",
                "message_count": len(msgs),
                "updated_at": item.get("updated_at"),
            }
        )

    active_session = None
    if session_id:
        found = db.conversations.find_one({"session_id": session_id})
        if found:
            active_session = serialize_doc(found)
    elif sessions:
        found = db.conversations.find_one({"session_id": sessions[0]["session_id"]})
        if found:
            active_session = serialize_doc(found)

    return success_response(
        {
            "sessions": sessions,
            "active_session": active_session,
            "messages": active_session.get("messages", []) if active_session else [],
        }
    )


@chat_bp.route("/history", methods=["DELETE"])
def clear_history():
    """Delete a specific conversation session or clear all chat history."""
    session_id = request.args.get("session_id", "").strip()
    db = get_db()

    if session_id:
        result = db.conversations.delete_one({"session_id": session_id})
        return success_response(
            {"deleted_count": result.deleted_count},
            message="Conversation deleted.",
        )

    result = db.conversations.delete_many({})
    return success_response(
        {"deleted_count": result.deleted_count},
        message="All conversation history cleared.",
    )
