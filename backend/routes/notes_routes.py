"""PDF study notes upload, extraction, summarization, and document Q&A routes."""

from flask import Blueprint, request
from services.ai_service import AIServiceError
from services.pdf_service import (
    ask_document_question,
    delete_document,
    get_document,
    list_documents,
    save_uploaded_pdf,
    summarize_document,
)
from utils.helpers import error_response, success_response
from utils.validators import require_non_empty_string

notes_bp = Blueprint("notes", __name__)


@notes_bp.route("/upload", methods=["POST"])
def upload_note():
    """Upload a PDF file, extract text with PyPDF, and store metadata in MongoDB."""
    file_storage = request.files.get("file")
    title = request.form.get("title")
    try:
        document = save_uploaded_pdf(file_storage, title=title)
    except ValueError as exc:
        return error_response(str(exc), 400, code="UPLOAD_VALIDATION_ERROR")

    msg = (
        "PDF uploaded, but little selectable text was found (OCR required)."
        if document.get("is_scanned")
        else "PDF uploaded and text extracted successfully."
    )
    return success_response({"document": document}, message=msg, status_code=201)


@notes_bp.route("", methods=["GET"])
def get_notes():
    """List all uploaded study documents."""
    documents = list_documents()
    return success_response({"documents": documents})


@notes_bp.route("/<document_id>", methods=["GET"])
def get_note_detail(document_id: str):
    """Retrieve a single uploaded document including extracted text preview and Q&A history."""
    try:
        document = get_document(document_id, include_text=True)
    except ValueError as exc:
        return error_response(str(exc), 400, code="VALIDATION_ERROR")

    if not document:
        return error_response("Document not found.", 404, code="NOT_FOUND")
    return success_response({"document": document})


@notes_bp.route("/<document_id>", methods=["DELETE"])
def remove_note(document_id: str):
    """Delete an uploaded PDF document."""
    try:
        deleted = delete_document(document_id)
    except ValueError as exc:
        return error_response(str(exc), 400, code="VALIDATION_ERROR")

    if not deleted:
        return error_response("Document not found.", 404, code="NOT_FOUND")
    return success_response(message="Document deleted successfully.")


@notes_bp.route("/<document_id>/summarize", methods=["POST"])
def summarize_note(document_id: str):
    """Generate short & detailed summaries, key concepts, and revision points for a PDF."""
    data = request.get_json(silent=True) or {}
    force_refresh = bool(data.get("force_refresh", False))
    try:
        result = summarize_document(document_id, force_refresh=force_refresh)
    except LookupError as exc:
        return error_response(str(exc), 404, code="NOT_FOUND")
    except ValueError as exc:
        return error_response(str(exc), 400, code="PDF_TEXT_UNAVAILABLE")
    except AIServiceError as exc:
        return error_response(exc.message, exc.status_code, code=exc.code)

    return success_response(result, message="Study summary generated successfully.")


@notes_bp.route("/<document_id>/ask", methods=["POST"])
def ask_note(document_id: str):
    """Ask an academic question grounded in the uploaded PDF's extracted text."""
    data = request.get_json(silent=True) or {}
    try:
        question = require_non_empty_string(data, "question", max_length=2000)
        result = ask_document_question(document_id, question)
    except LookupError as exc:
        return error_response(str(exc), 404, code="NOT_FOUND")
    except ValueError as exc:
        return error_response(str(exc), 400, code="VALIDATION_ERROR")
    except AIServiceError as exc:
        return error_response(exc.message, exc.status_code, code=exc.code)

    return success_response(result)
