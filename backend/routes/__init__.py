"""Flask blueprint registration."""

from routes.chat_routes import chat_bp
from routes.dashboard_routes import dashboard_bp
from routes.flashcard_routes import flashcard_bp
from routes.notes_routes import notes_bp
from routes.planner_routes import planner_bp
from routes.quiz_routes import quiz_bp


def register_routes(app):
    """Register all API blueprints on the Flask application."""
    app.register_blueprint(chat_bp, url_prefix="/api/chat")
    app.register_blueprint(notes_bp, url_prefix="/api/notes")
    app.register_blueprint(quiz_bp, url_prefix="/api/quiz")
    app.register_blueprint(flashcard_bp, url_prefix="/api/flashcards")
    app.register_blueprint(planner_bp, url_prefix="/api/planner")
    app.register_blueprint(dashboard_bp, url_prefix="/api")
