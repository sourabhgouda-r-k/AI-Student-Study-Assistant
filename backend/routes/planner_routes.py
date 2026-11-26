"""Smart Study Planner CRUD routes."""

from flask import Blueprint, request
from services.planner_service import create_task, delete_task, list_tasks, update_task
from utils.helpers import error_response, success_response

planner_bp = Blueprint("planner", __name__)


@planner_bp.route("", methods=["POST"])
def add_task():
    """Create a new study planner task."""
    data = request.get_json(silent=True) or {}
    try:
        task = create_task(data)
    except ValueError as exc:
        return error_response(str(exc), 400, code="VALIDATION_ERROR")

    return success_response({"task": task}, message="Study task added.", status_code=201)


@planner_bp.route("", methods=["GET"])
def get_tasks():
    """Get all study tasks, progress summary, and weekly schedule."""
    result = list_tasks()
    return success_response(result)


@planner_bp.route("/<task_id>", methods=["PUT", "PATCH"])
def edit_task(task_id: str):
    """Update a study planner task or toggle completion."""
    data = request.get_json(silent=True) or {}
    try:
        task = update_task(task_id, data)
    except LookupError as exc:
        return error_response(str(exc), 404, code="NOT_FOUND")
    except ValueError as exc:
        return error_response(str(exc), 400, code="VALIDATION_ERROR")

    return success_response({"task": task}, message="Study task updated.")


@planner_bp.route("/<task_id>", methods=["DELETE"])
def remove_task(task_id: str):
    """Delete a study planner task."""
    try:
        deleted = delete_task(task_id)
    except ValueError as exc:
        return error_response(str(exc), 400, code="VALIDATION_ERROR")

    if not deleted:
        return error_response("Study task not found.", 404, code="NOT_FOUND")
    return success_response(message="Study task deleted.")
