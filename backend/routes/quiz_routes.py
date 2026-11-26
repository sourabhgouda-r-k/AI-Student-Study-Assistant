"""AI Quiz Generator, submission/scoring, and quiz history routes."""

from flask import Blueprint, request
from services.ai_service import AIServiceError
from services.quiz_service import create_quiz, get_quiz_for_attempt, get_quiz_history, submit_quiz
from utils.helpers import error_response, success_response
from utils.validators import validate_difficulty, validate_int_range

quiz_bp = Blueprint("quiz", __name__)


@quiz_bp.route("/generate", methods=["POST"])
def generate_quiz():
    """Generate a multiple-choice quiz from a topic or uploaded document."""
    data = request.get_json(silent=True) or {}
    topic = str(data.get("topic") or "").strip() or None
    document_id = str(data.get("document_id") or "").strip() or None

    try:
        difficulty = validate_difficulty(data.get("difficulty"))
        num_questions = validate_int_range(
            data.get("num_questions"),
            field="num_questions",
            minimum=1,
            maximum=15,
            default=5,
        )
        quiz = create_quiz(
            topic=topic,
            difficulty=difficulty,
            num_questions=num_questions,
            document_id=document_id,
        )
    except LookupError as exc:
        return error_response(str(exc), 404, code="NOT_FOUND")
    except ValueError as exc:
        return error_response(str(exc), 400, code="VALIDATION_ERROR")
    except AIServiceError as exc:
        return error_response(exc.message, exc.status_code, code=exc.code)

    return success_response({"quiz": quiz}, message="Quiz generated successfully.", status_code=201)


@quiz_bp.route("/submit", methods=["POST"])
def submit_quiz_attempt():
    """Score a quiz attempt and save the result in MongoDB."""
    data = request.get_json(silent=True) or {}
    quiz_id = str(data.get("quiz_id") or "").strip()
    answers = data.get("answers")

    if not quiz_id:
        return error_response("'quiz_id' is required.", 400, code="VALIDATION_ERROR")

    try:
        result = submit_quiz(quiz_id=quiz_id, answers=answers)
    except LookupError as exc:
        return error_response(str(exc), 404, code="NOT_FOUND")
    except ValueError as exc:
        return error_response(str(exc), 400, code="VALIDATION_ERROR")

    return success_response({"result": result}, message="Quiz graded successfully.")


@quiz_bp.route("/history", methods=["GET"])
def quiz_history():
    """Retrieve past quiz attempts and scores."""
    history = get_quiz_history()
    return success_response({"history": history})


@quiz_bp.route("/<quiz_id>", methods=["GET"])
def get_quiz(quiz_id: str):
    """Retrieve a saved quiz to attempt again."""
    try:
        quiz = get_quiz_for_attempt(quiz_id)
    except ValueError as exc:
        return error_response(str(exc), 400, code="VALIDATION_ERROR")

    if not quiz:
        return error_response("Quiz not found.", 404, code="NOT_FOUND")
    return success_response({"quiz": quiz})
