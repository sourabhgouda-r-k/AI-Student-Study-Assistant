"""Google Gemini AI service with separate academic prompts and structured output validation."""

import time
import random
import json
import re
from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from config import Config

MAX_CONTEXT_CHARS = 24000


class AIServiceError(Exception):
    """Domain error raised when Gemini AI is unavailable, misconfigured, or returns invalid output."""

    def __init__(self, message: str, status_code: int = 503, code: str = "AI_SERVICE_ERROR"):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code


def _get_client() -> genai.Client:
    if not Config.is_gemini_configured():
        raise AIServiceError(
            "Gemini API key is not configured. Add a valid GEMINI_API_KEY in backend/.env "
            "and restart the Flask backend.",
            status_code=503,
            code="GEMINI_NOT_CONFIGURED",
        )
    return genai.Client(api_key=Config.GEMINI_API_KEY)


def _extract_json_payload(raw_text: str):
    """Parse JSON from Gemini output, stripping markdown code fences if present."""
    if not raw_text or not raw_text.strip():
        raise AIServiceError(
            "AI returned an empty response. Please try again.",
            status_code=502,
            code="EMPTY_AI_RESPONSE",
        )

    cleaned = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()

    try:
        return json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise AIServiceError(
            "AI returned malformed structured output. Please try generating again.",
            status_code=502,
            code="INVALID_AI_JSON",
        ) from exc



def _call_gemini(
    contents,
    system_instruction: str,
    temperature: float = 0.4,
    expect_json: bool = False,
) -> str:
    """Invoke Gemini with retries for temporary server overloads."""

    client = _get_client()

    config_kwargs = {
        "system_instruction": system_instruction,
        "temperature": temperature,
    }

    if expect_json:
        config_kwargs["response_mime_type"] = "application/json"

    try:
        # Retry Gemini requests when its servers are temporarily overloaded.
        max_attempts = 3
        response = None

        for attempt in range(max_attempts):
            try:
                response = client.models.generate_content(
                    model=Config.GEMINI_MODEL,
                    contents=contents,
                    config=types.GenerateContentConfig(**config_kwargs),
                )

                # Request succeeded.
                break

            except genai_errors.APIError as exc:
                status = getattr(exc, "code", None)

                # Retry only temporary server overload errors.
                if status == 503 and attempt < max_attempts - 1:

                    delay = (2 ** (attempt + 1)) + random.uniform(0, 0.5)

                    print(
                        f"Gemini server is busy. "
                        f"Retrying attempt {attempt + 2}/{max_attempts} "
                        f"in {delay:.1f} seconds..."
                    )

                    time.sleep(delay)
                    continue

                # Other API errors, or the final failed attempt.
                raise

        # Validate Gemini response.
        text = getattr(response, "text", None)

        if not text:
            raise AIServiceError(
                "Gemini did not return any text output. Please rephrase and try again.",
                status_code=502,
                code="EMPTY_AI_RESPONSE",
            )

        return text.strip()

    except AIServiceError:
        raise

    except genai_errors.APIError as exc:

        status = getattr(exc, "code", None) or 502
        msg_lower = str(exc).lower()

        # Quota or rate-limit error.
        if status == 429 or "quota" in msg_lower or "resource_exhausted" in msg_lower:
            raise AIServiceError(
                "Gemini API quota or rate limit exceeded. "
                "Wait a moment or check your Google AI Studio billing/quota.",
                status_code=429,
                code="GEMINI_QUOTA_EXCEEDED",
            ) from exc

        # Authentication error.
        if status in (400, 401, 403) and (
            "api key" in msg_lower
            or "permission" in msg_lower
            or "unauthenticated" in msg_lower
        ):
            raise AIServiceError(
                "Gemini API key is invalid or unauthorized. "
                "Please check GEMINI_API_KEY in backend/.env.",
                status_code=503,
                code="GEMINI_AUTH_ERROR",
            ) from exc

        # Gemini server overload after retries.
        if status == 503:
            raise AIServiceError(
                "Gemini is currently experiencing high demand. "
                "Please try again in a few moments.",
                status_code=503,
                code="GEMINI_OVERLOADED",
            ) from exc

        # Other Gemini API errors.
        raise AIServiceError(
            f"Gemini API error ({status}): {exc}",
            status_code=502,
            code="GEMINI_API_ERROR",
        ) from exc

    except Exception as exc:
        raise AIServiceError(
            f"Unable to reach Gemini API: {type(exc).__name__}",
            status_code=503,
            code="GEMINI_UNAVAILABLE",
        ) from exc



def generate_tutor_reply(
    question: str,
    history: list[dict] | None = None,
    document_context: str | None = None,
    document_title: str | None = None,
) -> str:
    """Generate an academic tutor reply with optional conversation history and note context."""
    system_instruction = (
        "You are an encouraging, knowledgeable University & MCA Academic Study Tutor. "
        "Explain complex concepts in clear, simple language with step-by-step reasoning, "
        "concrete examples, and key takeaways when helpful. Use clean Markdown formatting "
        "(headings, bullet points, and code blocks for programming topics). "
        "Stay focused on academic learning and clarify assumptions if a question is ambiguous."
    )

    prompt_parts = []
    if document_context:
        excerpt = document_context[:MAX_CONTEXT_CHARS]
        title_label = document_title or "Uploaded Study Notes"
        prompt_parts.append(
            f"Reference Study Material ({title_label}):\n\"\"\"\n{excerpt}\n\"\"\""
        )

    if history:
        recent = history[-10:]
        formatted_history = "\n".join(
            f"{'Student' if msg.get('role') == 'user' else 'Tutor'}: {msg.get('content', '')}"
            for msg in recent
            if msg.get("content")
        )
        if formatted_history:
            prompt_parts.append(f"Previous conversation:\n{formatted_history}")

    prompt_parts.append(f"Student's current question:\n{question}")
    full_prompt = "\n\n".join(prompt_parts)

    return _call_gemini(full_prompt, system_instruction=system_instruction, temperature=0.5)


def summarize_study_notes(text: str, title: str = "Study Notes") -> dict:
    """Generate short summary, detailed summary, important concepts, and revision points."""
    excerpt = text[:MAX_CONTEXT_CHARS]
    system_instruction = (
        "You are an expert academic summarizer. Analyze student study material and return "
        "valid JSON ONLY with keys: 'short_summary' (string, 2-4 sentences), "
        "'detailed_summary' (string, structured multi-paragraph summary), "
        "'important_concepts' (array of 5-10 concise concept strings with brief definitions), "
        "and 'key_points' (array of 5-10 actionable revision bullet strings)."
    )

    prompt = (
        f"Document Title: {title}\n\n"
        f"Study Material Content:\n\"\"\"\n{excerpt}\n\"\"\"\n\n"
        "Generate the structured JSON study summary now."
    )

    raw = _call_gemini(prompt, system_instruction=system_instruction, temperature=0.3, expect_json=True)
    data = _extract_json_payload(raw)

    if not isinstance(data, dict):
        raise AIServiceError("AI summary output must be a JSON object.", status_code=502, code="INVALID_SUMMARY")

    short_summary = str(data.get("short_summary") or "").strip()
    detailed_summary = str(data.get("detailed_summary") or "").strip()
    concepts = [str(item).strip() for item in (data.get("important_concepts") or []) if str(item).strip()]
    key_points = [str(item).strip() for item in (data.get("key_points") or []) if str(item).strip()]

    if not short_summary or not detailed_summary:
        raise AIServiceError(
            "AI summary was incomplete. Please try summarizing again.",
            status_code=502,
            code="INCOMPLETE_SUMMARY",
        )

    return {
        "short_summary": short_summary,
        "detailed_summary": detailed_summary,
        "important_concepts": concepts[:12],
        "key_points": key_points[:12],
    }


def ask_about_notes(question: str, document_text: str, document_title: str = "Uploaded Notes") -> str:
    """Answer a student's question grounded in the extracted PDF study notes."""
    excerpt = document_text[:MAX_CONTEXT_CHARS]
    system_instruction = (
        "You are an academic tutor answering questions strictly based on the provided student notes. "
        "Cite relevant points from the notes clearly and explain them in simple, step-by-step terms. "
        "If the uploaded notes do not contain enough information to fully answer the question, "
        "state clearly what is missing from the notes before offering brief general academic guidance."
    )

    prompt = (
        f"Document Title: {document_title}\n\n"
        f"Extracted Notes Content:\n\"\"\"\n{excerpt}\n\"\"\"\n\n"
        f"Student Question: {question}"
    )

    return _call_gemini(prompt, system_instruction=system_instruction, temperature=0.3)


def generate_quiz_questions(
    topic: str,
    difficulty: str = "intermediate",
    num_questions: int = 5,
    source_text: str | None = None,
) -> list[dict]:
    """Generate validated multiple-choice questions via Gemini."""
    system_instruction = (
        "You are an academic assessment designer. Return valid JSON ONLY as an object with a "
        "'questions' array. Each item must have: "
        "'question' (string), 'options' (array of exactly 4 distinct answer strings), "
        "'correct_index' (integer 0, 1, 2, or 3), and 'explanation' (string explaining why the answer is correct)."
    )

    context_block = ""
    if source_text:
        context_block = (
            f"\nBase the questions primarily on these study notes:\n\"\"\"\n{source_text[:MAX_CONTEXT_CHARS]}\n\"\"\"\n"
        )

    prompt = (
        f"Create {num_questions} multiple-choice questions on the topic: '{topic}'.\n"
        f"Difficulty level: {difficulty}.\n"
        f"{context_block}"
        "Ensure every question has 4 clear options, exactly one correct option index (0-3), "
        "and a helpful educational explanation."
    )

    raw = _call_gemini(prompt, system_instruction=system_instruction, temperature=0.4, expect_json=True)
    payload = _extract_json_payload(raw)

    raw_questions = payload.get("questions") if isinstance(payload, dict) else payload
    if not isinstance(raw_questions, list) or len(raw_questions) == 0:
        raise AIServiceError("AI failed to produce valid quiz questions.", status_code=502, code="INVALID_QUIZ")

    validated = []
    for item in raw_questions:
        if not isinstance(item, dict):
            continue
        q_text = str(item.get("question") or "").strip()
        options = item.get("options")
        correct_idx = item.get("correct_index")
        explanation = str(item.get("explanation") or "").strip()

        if (
            q_text
            and isinstance(options, list)
            and len(options) == 4
            and all(isinstance(opt, str) and opt.strip() for opt in options)
            and isinstance(correct_idx, int)
            and 0 <= correct_idx <= 3
        ):
            validated.append(
                {
                    "question": q_text,
                    "options": [opt.strip() for opt in options],
                    "correct_index": correct_idx,
                    "explanation": explanation or "Review the core concept behind this question.",
                }
            )

    if not validated:
        raise AIServiceError(
            "AI generated questions in an invalid format. Please try again.",
            status_code=502,
            code="INVALID_QUIZ_ITEMS",
        )

    return validated[:num_questions]


def generate_flashcards(
    topic: str,
    num_cards: int = 8,
    source_text: str | None = None,
) -> list[dict]:
    """Generate validated Q&A flashcards via Gemini."""
    system_instruction = (
        "You are an academic flashcard creator helping university students memorize and understand concepts. "
        "Return valid JSON ONLY as an object with a 'flashcards' array. Each item must have: "
        "'question' (clear front-of-card prompt), 'answer' (concise, accurate back-of-card answer), "
        "and 'hint' (short memory cue or keyword)."
    )

    context_block = ""
    if source_text:
        context_block = (
            f"\nGenerate flashcards from these study notes:\n\"\"\"\n{source_text[:MAX_CONTEXT_CHARS]}\n\"\"\"\n"
        )

    prompt = (
        f"Create {num_cards} high-yield study flashcards on the topic: '{topic}'.\n"
        f"{context_block}"
        "Keep answers clear, accurate, and easy to revise."
    )

    raw = _call_gemini(prompt, system_instruction=system_instruction, temperature=0.4, expect_json=True)
    payload = _extract_json_payload(raw)

    raw_cards = payload.get("flashcards") if isinstance(payload, dict) else payload
    if not isinstance(raw_cards, list) or len(raw_cards) == 0:
        raise AIServiceError("AI failed to produce valid flashcards.", status_code=502, code="INVALID_FLASHCARDS")

    validated = []
    for item in raw_cards:
        if not isinstance(item, dict):
            continue
        question = str(item.get("question") or "").strip()
        answer = str(item.get("answer") or "").strip()
        hint = str(item.get("hint") or "").strip()
        if question and answer:
            validated.append(
                {
                    "question": question,
                    "answer": answer,
                    "hint": hint,
                }
            )

    if not validated:
        raise AIServiceError(
            "AI generated flashcards in an invalid format. Please try again.",
            status_code=502,
            code="INVALID_FLASHCARD_ITEMS",
        )

    return validated[:num_cards]
