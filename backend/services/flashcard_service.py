"""Flashcard generation and revision status service."""

from database import get_db
from services.ai_service import generate_flashcards
from utils.helpers import serialize_doc, utc_now
from utils.validators import parse_object_id


def create_flashcards(
    topic: str | None = None,
    num_cards: int = 8,
    document_id: str | None = None,
) -> list[dict]:
    """Generate flashcards via Gemini and save them in MongoDB."""
    db = get_db()
    source_text = None
    doc_title = None
    doc_oid = None

    if document_id:
        doc_oid = parse_object_id(document_id, "document_id")
        doc = db.documents.find_one({"_id": doc_oid})
        if not doc:
            raise LookupError("Selected study note document was not found.")
        if doc.get("is_scanned") or not (doc.get("extracted_text") or "").strip():
            raise ValueError(
                doc.get("ocr_notice")
                or "Selected PDF has no extractable text (OCR required) to generate flashcards."
            )
        source_text = doc["extracted_text"]
        doc_title = doc.get("title") or doc.get("original_filename")

    effective_topic = (topic or "").strip() or doc_title
    if not effective_topic:
        raise ValueError("Please enter a flashcard topic or select an uploaded PDF note.")

    cards = generate_flashcards(
        topic=effective_topic,
        num_cards=num_cards,
        source_text=source_text,
    )

    now = utc_now()
    records = [
        {
            "deck": effective_topic,
            "question": card["question"],
            "answer": card["answer"],
            "hint": card.get("hint", ""),
            "status": "need_revision",
            "document_id": str(doc_oid) if doc_oid else None,
            "document_title": doc_title,
            "created_at": now,
            "updated_at": now,
        }
        for card in cards
    ]

    result = db.flashcards.insert_many(records)
    for rec, inserted_id in zip(records, result.inserted_ids):
        rec["_id"] = inserted_id

    return [serialize_doc(rec) for rec in records]


def list_flashcards(deck: str | None = None, status: str | None = None) -> dict:
    """List saved flashcards with optional deck/status filters and deck summary."""
    db = get_db()
    query = {}
    if deck and deck != "all":
        query["deck"] = deck
    if status in {"known", "need_revision"}:
        query["status"] = status

    cards = [serialize_doc(doc) for doc in db.flashcards.find(query).sort("created_at", -1)]
    all_decks = sorted({d for d in db.flashcards.distinct("deck") if d})
    total_all = db.flashcards.count_documents({})
    known_count = db.flashcards.count_documents({"status": "known"})

    return {
        "flashcards": cards,
        "decks": all_decks,
        "stats": {
            "total": total_all,
            "known": known_count,
            "need_revision": total_all - known_count,
        },
    }


def update_flashcard_status(flashcard_id: str, status: str) -> dict:
    """Update a flashcard's revision status ('known' or 'need_revision')."""
    if status not in {"known", "need_revision"}:
        raise ValueError("Status must be 'known' or 'need_revision'.")

    oid = parse_object_id(flashcard_id, "flashcard_id")
    db = get_db()
    updated = db.flashcards.find_one_and_update(
        {"_id": oid},
        {"$set": {"status": status, "updated_at": utc_now()}},
        return_document=True,
    )
    if not updated:
        raise LookupError("Flashcard not found.")
    return serialize_doc(updated)


def delete_flashcard(flashcard_id: str) -> bool:
    """Delete a flashcard by ID."""
    oid = parse_object_id(flashcard_id, "flashcard_id")
    db = get_db()
    result = db.flashcards.delete_one({"_id": oid})
    return result.deleted_count > 0
