"""AI Flashcard Generator routes."""

from flask import Blueprint, request
from services.ai_service import AIServiceError
from services.flashcard_service import (
    create_flashcards,
    delete_flashcard,
    list_flashcards,
    update_flashcard_status,
)
from utils.helpers import error_response, success_response
from utils.validators import validate_int_range

flashcard_bp = Blueprint("flashcards", __name__)


@flashcard_bp.route("/generate", methods=["POST"])
def generate():
    """Generate flashcards from a topic or uploaded document."""
    data = request.get_json(silent=True) or {}
    topic = str(data.get("topic") or "").strip() or None
    document_id = str(data.get("document_id") or "").strip() or None

    try:
        num_cards = validate_int_range(
            data.get("num_cards"),
            field="num_cards",
            minimum=1,
            maximum=20,
            default=8,
        )
        cards = create_flashcards(
            topic=topic,
            num_cards=num_cards,
            document_id=document_id,
        )
    except LookupError as exc:
        return error_response(str(exc), 404, code="NOT_FOUND")
    except ValueError as exc:
        return error_response(str(exc), 400, code="VALIDATION_ERROR")
    except AIServiceError as exc:
        return error_response(exc.message, exc.status_code, code=exc.code)

    return success_response(
        {"flashcards": cards},
        message=f"Generated {len(cards)} flashcards.",
        status_code=201,
    )


@flashcard_bp.route("", methods=["GET"])
def get_all():
    """List saved flashcards with optional deck and revision status filters."""
    deck = request.args.get("deck", "").strip() or None
    status = request.args.get("status", "").strip() or None
    result = list_flashcards(deck=deck, status=status)
    return success_response(result)


@flashcard_bp.route("/<flashcard_id>", methods=["PATCH", "PUT"])
def update_status(flashcard_id: str):
    """Update a flashcard's revision status ('known' or 'need_revision')."""
    data = request.get_json(silent=True) or {}
    status = str(data.get("status") or "").strip()
    try:
        updated = update_flashcard_status(flashcard_id, status)
    except LookupError as exc:
        return error_response(str(exc), 404, code="NOT_FOUND")
    except ValueError as exc:
        return error_response(str(exc), 400, code="VALIDATION_ERROR")

    return success_response({"flashcard": updated}, message="Flashcard status updated.")


@flashcard_bp.route("/<flashcard_id>", methods=["DELETE"])
def remove(flashcard_id: str):
    """Delete a saved flashcard."""
    try:
        deleted = delete_flashcard(flashcard_id)
    except ValueError as exc:
        return error_response(str(exc), 400, code="VALIDATION_ERROR")

    if not deleted:
        return error_response("Flashcard not found.", 404, code="NOT_FOUND")
    return success_response(message="Flashcard deleted.")
