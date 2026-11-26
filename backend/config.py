"""Application configuration and environment validation."""

import os
from pathlib import Path
from urllib.parse import quote_plus, unquote
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = BASE_DIR / ".env"

load_dotenv(dotenv_path=ENV_PATH, override=True)


def normalize_mongo_uri(raw_uri: str) -> str:
    """Safely percent-encode username and password in a MongoDB URI without double-encoding."""
    if not raw_uri:
        return ""

    uri = raw_uri.strip()
    for scheme in ("mongodb+srv://", "mongodb://"):
        if uri.startswith(scheme):
            rest = uri[len(scheme):]
            if "@" not in rest:
                return uri

            # Split at the last '@' so passwords containing '@' are handled properly.
            credentials, host_part = rest.rsplit("@", 1)
            if ":" not in credentials:
                return uri

            username, password = credentials.split(":", 1)
            encoded_user = quote_plus(unquote(username))
            encoded_pass = quote_plus(unquote(password))
            return f"{scheme}{encoded_user}:{encoded_pass}@{host_part}"

    return uri


def mask_mongo_uri(raw_uri: str) -> str:
    """Return a redacted URI safe for diagnostic logs and error messages."""
    if not raw_uri:
        return "<not-configured>"

    uri = raw_uri.strip()
    for scheme in ("mongodb+srv://", "mongodb://"):
        if uri.startswith(scheme):
            rest = uri[len(scheme):]
            if "@" in rest:
                credentials, host_part = rest.rsplit("@", 1)
                username = credentials.split(":", 1)[0] if ":" in credentials else credentials
                host_only = host_part.split("/", 1)[0]
                return f"{scheme}{username}:***@{host_only}"
            return f"{scheme}{rest.split('/', 1)[0]}"
    return "<invalid-uri-scheme>"


class Config:
    """Centralized configuration read from environment variables."""

    MONGO_URI_RAW = os.getenv("MONGO_URI", "").strip()
    MONGO_URI = normalize_mongo_uri(MONGO_URI_RAW)
    DATABASE_NAME = os.getenv("DATABASE_NAME", "ai_student_assistant").strip() or "ai_student_assistant"

    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.8-flash").strip() or "gemini-3.8-flash"

    FLASK_ENV = os.getenv("FLASK_ENV", "development").strip()
    FLASK_PORT = int(os.getenv("FLASK_PORT", "5000"))

    UPLOAD_FOLDER = str(BASE_DIR / "uploads")
    MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "16"))
    MAX_CONTENT_LENGTH = MAX_UPLOAD_MB * 1024 * 1024
    ALLOWED_EXTENSIONS = {"pdf"}

    CORS_ORIGINS = [
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173",
        ).split(",")
        if origin.strip()
    ]

    @classmethod
    def validate_database_config(cls) -> list[str]:
        """Return a list of configuration errors for MongoDB without leaking secrets."""
        errors = []
        if not cls.MONGO_URI_RAW:
            errors.append("MONGO_URI is missing from backend/.env")
        elif not (
            cls.MONGO_URI_RAW.startswith("mongodb+srv://")
            or cls.MONGO_URI_RAW.startswith("mongodb://")
        ):
            errors.append("MONGO_URI must start with mongodb+srv:// or mongodb://")
        elif ":<" in cls.MONGO_URI_RAW and ">@" in cls.MONGO_URI_RAW:
            errors.append(
                "MONGO_URI appears to contain angle brackets '<...>' around the password. "
                "Remove < and > from the password in backend/.env."
            )
        if not cls.DATABASE_NAME:
            errors.append("DATABASE_NAME is missing from backend/.env")
        return errors

    @classmethod
    def is_gemini_configured(cls) -> bool:
        """Check whether a non-placeholder Gemini API key is configured."""
        return bool(
            cls.GEMINI_API_KEY
            and cls.GEMINI_API_KEY != "your_gemini_api_key_here"
        )
