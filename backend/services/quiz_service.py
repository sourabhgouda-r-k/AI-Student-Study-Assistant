"""Quiz generation, grading, and history persistence service."""

from database import get_db
from services.ai_service import generate_quiz_questions
from utils.helpers import serialize_doc, utc_now
from utils.validators import parse_object_id


def _sanitize_quiz_for_attempt(quiz_doc: dict) -> dict:
    """Return a quiz representation for attempting without revealing answer keys prematurely."""
    serialized = serialize_doc(quiz_doc)
    questions = []
    for idx, q in enumerate(serialized.get("questions", [])):
        questions.append(
            {
                "index": idx,
                "question": q["question"],
                "options": q["options"],
            }
        )
    serialized["questions"] = questions
    return serialized


def create_quiz(
    topic: str | None = None,
    difficulty: str = "intermediate",
    num_questions: int = 5,
    document_id: str | None = None,
) -> dict:
    """Generate a quiz from a topic or uploaded document and save it in MongoDB."""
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
                or "Selected PDF has no extractable text (OCR required) to generate a quiz."
            )
        source_text = doc["extracted_text"]
        doc_title = doc.get("title") or doc.get("original_filename")

    effective_topic = (topic or "").strip() or doc_title
    if not effective_topic:
        raise ValueError("Please enter a quiz topic or select an uploaded PDF note.")

    questions = generate_quiz_questions(
        topic=effective_topic,
        difficulty=difficulty,
        num_questions=num_questions,
        source_text=source_text,
    )

    now = utc_now()
    quiz_record = {
        "topic": effective_topic,
        "difficulty": difficulty,
        "num_questions": len(questions),
        "document_id": str(doc_oid) if doc_oid else None,
        "document_title": doc_title,
        "questions": questions,
        "created_at": now,
    }
    inserted = db.quizzes.insert_one(quiz_record)
    quiz_record["_id"] = inserted.inserted_id
    return _sanitize_quiz_for_attempt(quiz_record)


def get_quiz_for_attempt(quiz_id: str) -> dict | None:
    """Fetch a previously generated quiz for taking/retaking."""
    oid = parse_object_id(quiz_id, "quiz_id")
    db = get_db()
    quiz = db.quizzes.find_one({"_id": oid})
    if not quiz:
        return None
    return _sanitize_quiz_for_attempt(quiz)


def submit_quiz(quiz_id: str, answers: dict | list) -> dict:
    """Grade submitted answers, store result in quiz_results, and return explanations."""
    oid = parse_object_id(quiz_id, "quiz_id")
    db = get_db()
    quiz = db.quizzes.find_one({"_id": oid})
    if not quiz:
        raise LookupError("Quiz not found.")

    questions = quiz.get("questions", [])
    total = len(questions)
    if total == 0:
        raise ValueError("Quiz has no questions to grade.")

    normalized_answers: dict[int, int | None] = {}
    if isinstance(answers, list):
        for idx, val in enumerate(answers):
            normalized_answers[idx] = val if isinstance(val, int) else None
    elif isinstance(answers, dict):
        for key, val in answers.items():
            try:
                idx = int(key)
            except (TypeError, ValueError):
                continue
            normalized_answers[idx] = val if isinstance(val, int) else None
    else:
        raise ValueError("'answers' must be a list or object mapping question index to option index.")

    correct_count = 0
    breakdown = []
    for idx, q in enumerate(questions):
        selected = normalized_answers.get(idx)
        correct_idx = q["correct_index"]
        is_correct = selected == correct_idx
        if is_correct:
            correct_count += 1

        breakdown.append(
            {
                "index": idx,
                "question": q["question"],
                "options": q["options"],
                "selected_index": selected,
                "correct_index": correct_idx,
                "is_correct": is_correct,
                "explanation": q.get("explanation", ""),
            }
        )

    score_percent = round((correct_count / total) * 100, 1)
    now = utc_now()
    result_doc = {
        "quiz_id": str(oid),
        "topic": quiz.get("topic"),
        "difficulty": quiz.get("difficulty"),
        "document_title": quiz.get("document_title"),
        "total_questions": total,
        "correct_answers": correct_count,
        "score_percent": score_percent,
        "breakdown": breakdown,
        "created_at": now,
    }
    inserted = db.quiz_results.insert_one(result_doc)
    result_doc["_id"] = inserted.inserted_id
    return serialize_doc(result_doc)


def get_quiz_history(limit: int = 25) -> list[dict]:
    """Return past quiz attempt results newest first."""
    db = get_db()
    results = db.quiz_results.find().sort("created_at", -1).limit(limit)
    return [serialize_doc(item) for item in results]
