"""PDF upload, PyPDF text extraction, scanned-PDF detection, and document storage."""

import os
import uuid
from pathlib import Path
from pypdf import PdfReader
from pypdf.errors import PdfReadError
from werkzeug.utils import secure_filename
from config import Config
from database import get_db
from services.ai_service import ask_about_notes, summarize_study_notes
from utils.helpers import serialize_doc, utc_now
from utils.validators import allowed_pdf_file, parse_object_id

MIN_READABLE_CHARS = 40


def extract_pdf_text(file_path: str) -> dict:
    """Extract text from a PDF using PyPDF and detect scanned/image-only documents."""
    try:
        reader = PdfReader(file_path)
    except PdfReadError as exc:
        raise ValueError(f"Could not read PDF file: {exc}") from exc
    except Exception as exc:
        raise ValueError(f"Invalid or corrupted PDF file: {type(exc).__name__}") from exc

    if reader.is_encrypted:
        try:
            reader.decrypt("")
        except Exception as exc:
            raise ValueError(
                "This PDF is password-protected/encrypted. Please upload an unlocked PDF."
            ) from exc

    page_count = len(reader.pages)
    if page_count == 0:
        raise ValueError("The uploaded PDF contains 0 pages.")

    extracted_pages = []
    for index, page in enumerate(reader.pages, start=1):
        page_text = (page.extract_text() or "").strip()
        if page_text:
            extracted_pages.append(f"--- Page {index} ---\n{page_text}")

    combined_text = "\n\n".join(extracted_pages).strip()
    alnum_count = sum(1 for ch in combined_text if ch.isalnum())

    is_scanned = alnum_count < MIN_READABLE_CHARS
    ocr_notice = None
    if is_scanned:
        ocr_notice = (
            "Little or no selectable text could be extracted from this PDF. "
            "It appears to be a scanned or image-based PDF, so OCR (Optical Character Recognition) "
            "is required before AI summarization or document Q&A can analyze its contents."
        )

    return {
        "page_count": page_count,
        "extracted_text": combined_text,
        "char_count": len(combined_text),
        "word_count": len(combined_text.split()) if combined_text else 0,
        "is_scanned": is_scanned,
        "ocr_notice": ocr_notice,
    }


def save_uploaded_pdf(file_storage, title: str | None = None) -> dict:
    """Save an uploaded PDF to disk, extract text, and store metadata in MongoDB."""
    if file_storage is None or not file_storage.filename:
        raise ValueError("Please choose a PDF file to upload.")

    original_name = file_storage.filename
    if not allowed_pdf_file(original_name):
        raise ValueError("Only PDF (.pdf) files are supported.")

    os.makedirs(Config.UPLOAD_FOLDER, exist_ok=True)
    safe_original = secure_filename(original_name) or "study_notes.pdf"
    stored_filename = f"{uuid.uuid4().hex}_{safe_original}"
    file_path = str(Path(Config.UPLOAD_FOLDER) / stored_filename)
    file_storage.save(file_path)

    try:
        file_size = os.path.getsize(file_path)
        if file_size == 0:
            raise ValueError("The uploaded PDF file is empty.")

        extraction = extract_pdf_text(file_path)
    except Exception:
        if os.path.exists(file_path):
            os.remove(file_path)
        raise

    now = utc_now()
    display_title = (title or "").strip() or Path(original_name).stem
    doc_record = {
        "title": display_title,
        "original_filename": original_name,
        "stored_filename": stored_filename,
        "file_path": file_path,
        "file_size_bytes": file_size,
        "page_count": extraction["page_count"],
        "word_count": extraction["word_count"],
        "char_count": extraction["char_count"],
        "is_scanned": extraction["is_scanned"],
        "ocr_notice": extraction["ocr_notice"],
        "extracted_text": extraction["extracted_text"],
        "summary": None,
        "qa_history": [],
        "created_at": now,
        "updated_at": now,
    }

    db = get_db()
    result = db.documents.insert_one(doc_record)
    doc_record["_id"] = result.inserted_id
    return serialize_document_summary(doc_record, include_text=True)


def serialize_document_summary(doc: dict, include_text: bool = False) -> dict:
    """Return a frontend-safe serialized PDF document."""
    serialized = serialize_doc(doc)
    serialized.pop("file_path", None)
    serialized.pop("stored_filename", None)
    if include_text:
        text = serialized.get("extracted_text") or ""
        serialized["text_preview"] = text[:1200]
    else:
        serialized.pop("extracted_text", None)
    return serialized


def list_documents() -> list[dict]:
    """List uploaded study documents newest first."""
    db = get_db()
    docs = db.documents.find().sort("created_at", -1)
    return [serialize_document_summary(doc, include_text=False) for doc in docs]


def get_document(document_id: str, include_text: bool = True) -> dict | None:
    """Fetch a single uploaded document by ID."""
    oid = parse_object_id(document_id, "document_id")
    db = get_db()
    doc = db.documents.find_one({"_id": oid})
    if not doc:
        return None
    return serialize_document_summary(doc, include_text=include_text)


def delete_document(document_id: str) -> bool:
    """Delete a document from MongoDB and remove its stored PDF file."""
    oid = parse_object_id(document_id, "document_id")
    db = get_db()
    doc = db.documents.find_one({"_id": oid})
    if not doc:
        return False

    file_path = doc.get("file_path")
    if file_path and os.path.exists(file_path):
        try:
            os.remove(file_path)
        except OSError:
            pass

    db.documents.delete_one({"_id": oid})
    return True


def summarize_document(document_id: str, force_refresh: bool = False) -> dict:
    """Summarize an uploaded PDF document and cache the summary in MongoDB."""
    oid = parse_object_id(document_id, "document_id")
    db = get_db()
    doc = db.documents.find_one({"_id": oid})
    if not doc:
        raise LookupError("Document not found.")

    if doc.get("is_scanned") or not (doc.get("extracted_text") or "").strip():
        raise ValueError(
            doc.get("ocr_notice")
            or "No extractable text was found in this PDF. OCR is required for scanned PDFs."
        )

    if doc.get("summary") and not force_refresh:
        return {
            "document_id": str(oid),
            "title": doc.get("title"),
            "summary": doc["summary"],
            "cached": True,
        }

    summary = summarize_study_notes(doc["extracted_text"], title=doc.get("title") or "Study Notes")
    now = utc_now()
    summary_with_meta = {**summary, "generated_at": now}

    db.documents.update_one(
        {"_id": oid},
        {"$set": {"summary": summary_with_meta, "updated_at": now}},
    )

    return {
        "document_id": str(oid),
        "title": doc.get("title"),
        "summary": serialize_doc(summary_with_meta),
        "cached": False,
    }


def ask_document_question(document_id: str, question: str) -> dict:
    """Answer a question using the uploaded PDF's extracted text and persist Q&A history."""
    oid = parse_object_id(document_id, "document_id")
    db = get_db()
    doc = db.documents.find_one({"_id": oid})
    if not doc:
        raise LookupError("Document not found.")

    if doc.get("is_scanned") or not (doc.get("extracted_text") or "").strip():
        raise ValueError(
            doc.get("ocr_notice")
            or "No extractable text was found in this PDF. OCR is required before asking questions."
        )

    answer = ask_about_notes(
        question=question,
        document_text=doc["extracted_text"],
        document_title=doc.get("title") or "Uploaded Notes",
    )

    qa_entry = {
        "question": question,
        "answer": answer,
        "created_at": utc_now(),
    }
    db.documents.update_one(
        {"_id": oid},
        {
            "$push": {"qa_history": qa_entry},
            "$set": {"updated_at": utc_now()},
        },
    )

    return {
        "document_id": str(oid),
        "question": question,
        "answer": answer,
        "created_at": serialize_doc(qa_entry)["created_at"],
    }
