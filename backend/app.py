"""Main Flask application entrypoint for AI Student Study Assistant."""

import os
from flask import Flask, jsonify
from flask_cors import CORS
from pymongo.errors import PyMongoError
from werkzeug.exceptions import RequestEntityTooLarge
from config import Config
from database import check_connection
from routes import register_routes


def create_app() -> Flask:
    """Application factory configuring CORS, upload limits, blueprints, and error handlers."""
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = Config.MAX_CONTENT_LENGTH
    app.config["UPLOAD_FOLDER"] = Config.UPLOAD_FOLDER
    os.makedirs(Config.UPLOAD_FOLDER, exist_ok=True)

    CORS(app, resources={r"/api/*": {"origins": Config.CORS_ORIGINS}})

    @app.route("/")
    def home():
        return jsonify(
            {
                "status": "success",
                "message": "AI Student Study Assistant Backend is Running!",
                "version": "1.0.0",
            }
        )

    @app.route("/api/health")
    def health():
        return jsonify(
            {
                "status": "success",
                "message": "Backend is working properly",
                "gemini_configured": Config.is_gemini_configured(),
                "gemini_model": Config.GEMINI_MODEL,
            }
        )

    @app.route("/api/db-health")
    def database_health():
        db_status = check_connection()
        if db_status["connected"]:
            return jsonify(
                {
                    "status": "success",
                    "database": "connected",
                    "database_name": db_status["database_name"],
                    "message": "MongoDB connected successfully!",
                }
            )

        return (
            jsonify(
                {
                    "status": "error",
                    "database": "disconnected",
                    "code": db_status.get("code"),
                    "message": db_status.get("error", "MongoDB connection failed"),
                }
            ),
            503,
        )

    register_routes(app)

    @app.errorhandler(RequestEntityTooLarge)
    def handle_file_too_large(_err):
        return (
            jsonify(
                {
                    "status": "error",
                    "code": "FILE_TOO_LARGE",
                    "message": f"Uploaded file exceeds the {Config.MAX_UPLOAD_MB} MB limit.",
                }
            ),
            413,
        )

    @app.errorhandler(PyMongoError)
    def handle_mongo_error(_err):
        return (
            jsonify(
                {
                    "status": "error",
                    "code": "DATABASE_ERROR",
                    "message": "A database error occurred. Check /api/db-health for connection status.",
                }
            ),
            503,
        )

    @app.errorhandler(404)
    def handle_not_found(_err):
        return jsonify({"status": "error", "code": "NOT_FOUND", "message": "Endpoint not found."}), 404

    @app.errorhandler(500)
    def handle_internal_error(_err):
        return (
            jsonify(
                {
                    "status": "error",
                    "code": "INTERNAL_SERVER_ERROR",
                    "message": "An unexpected server error occurred.",
                }
            ),
            500,
        )

    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=(Config.FLASK_ENV == "development"), port=Config.FLASK_PORT)
