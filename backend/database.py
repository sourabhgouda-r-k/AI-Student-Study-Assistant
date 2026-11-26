"""MongoDB Atlas connection manager, health diagnostics, and index setup."""

from datetime import datetime, timezone
from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.errors import (
    ConfigurationError,
    OperationFailure,
    PyMongoError,
    ServerSelectionTimeoutError,
)
from config import Config, mask_mongo_uri

_client = None
_db = None
_indexes_initialized = False


def _build_client():
    """Create the MongoClient lazily using validated configuration."""
    config_errors = Config.validate_database_config()
    if config_errors:
        raise ValueError("; ".join(config_errors))

    return MongoClient(
        Config.MONGO_URI,
        serverSelectionTimeoutMS=5000,
        connectTimeoutMS=5000,
        socketTimeoutMS=10000,
    )


def get_client() -> MongoClient:
    """Return a cached MongoClient instance."""
    global _client
    if _client is None:
        _client = _build_client()
    return _client


def get_db():
    """Return the configured MongoDB database instance and ensure indexes once."""
    global _db, _indexes_initialized
    if _db is None:
        client = get_client()
        _db = client[Config.DATABASE_NAME]
    if not _indexes_initialized:
        try:
            ensure_indexes(_db)
            _indexes_initialized = True
        except PyMongoError:
            # Index creation will be retried on subsequent calls once connected.
            pass
    return _db


# Preserve module-level `db` compatibility when configuration is valid.
try:
    client = get_client()
    db = client[Config.DATABASE_NAME]
except Exception:
    client = None
    db = None


def ensure_indexes(database) -> None:
    """Create helpful indexes across application collections."""
    database.conversations.create_index([("session_id", ASCENDING), ("updated_at", DESCENDING)])
    database.documents.create_index([("created_at", DESCENDING)])
    database.quizzes.create_index([("created_at", DESCENDING)])
    database.quiz_results.create_index([("created_at", DESCENDING)])
    database.flashcards.create_index([("deck", ASCENDING), ("created_at", DESCENDING)])
    database.study_plans.create_index([("due_date", ASCENDING), ("completed", ASCENDING)])
    database.users.create_index([("profile_id", ASCENDING)], unique=True)

    # Seed default student profile document if none exists yet.
    if database.users.count_documents({"profile_id": "default_student"}) == 0:
        now = datetime.now(timezone.utc)
        database.users.insert_one(
            {
                "profile_id": "default_student",
                "name": "MCA Student",
                "course": "MCA 3rd Semester",
                "focus_subject": "Generative AI & LLMs",
                "daily_goal_hours": 3,
                "created_at": now,
                "updated_at": now,
            }
        )


def check_connection() -> dict:
    """Test live MongoDB Atlas connectivity and return safe diagnostics."""
    config_errors = Config.validate_database_config()
    if config_errors:
        return {
            "connected": False,
            "error": config_errors[0],
            "code": "CONFIG_ERROR",
            "database_name": Config.DATABASE_NAME,
            "uri_masked": mask_mongo_uri(Config.MONGO_URI_RAW),
        }

    try:
        mongo_client = get_client()
        mongo_client.admin.command("ping")
        database = get_db()
        return {
            "connected": True,
            "database_name": database.name,
            "uri_masked": mask_mongo_uri(Config.MONGO_URI),
        }
    except OperationFailure as exc:
        if exc.code == 8000 or "bad auth" in str(exc).lower():
            msg = (
                "MongoDB Atlas authentication failed (Error 8000). Verify the database "
                "username, password (without '<>' brackets), and URL-encoding in backend/.env."
            )
        else:
            msg = f"MongoDB operation error (code {exc.code})."
        return {
            "connected": False,
            "error": msg,
            "code": exc.code,
            "database_name": Config.DATABASE_NAME,
            "uri_masked": mask_mongo_uri(Config.MONGO_URI),
        }
    except ServerSelectionTimeoutError:
        return {
            "connected": False,
            "error": (
                "Could not reach MongoDB Atlas cluster within 5 seconds. Check your internet "
                "connection and Atlas Network Access (IP allowlist)."
            ),
            "code": "TIMEOUT",
            "database_name": Config.DATABASE_NAME,
            "uri_masked": mask_mongo_uri(Config.MONGO_URI),
        }
    except ConfigurationError as exc:
        return {
            "connected": False,
            "error": f"Invalid MongoDB configuration or SRV DNS lookup failed: {exc}",
            "code": "CONFIGURATION_ERROR",
            "database_name": Config.DATABASE_NAME,
            "uri_masked": mask_mongo_uri(Config.MONGO_URI),
        }
    except Exception as exc:
        return {
            "connected": False,
            "error": f"Unexpected database error: {type(exc).__name__}",
            "code": "UNKNOWN_DB_ERROR",
            "database_name": Config.DATABASE_NAME,
            "uri_masked": mask_mongo_uri(Config.MONGO_URI),
        }


def test_connection() -> bool:
    """Boolean compatibility helper for MongoDB connection checks."""
    status = check_connection()
    if status["connected"]:
        print("MongoDB connected successfully!")
        return True
    print("MongoDB connection failed:", status.get("error"))
    return False
