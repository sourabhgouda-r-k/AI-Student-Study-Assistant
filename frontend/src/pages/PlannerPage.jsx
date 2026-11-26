import { useEffect, useState } from "react";
import { CalendarCheck, CheckCircle2, Circle, Plus, Trash2 } from "lucide-react";
import { extractErrorMessage, plannerApi } from "../services/api";

export default function PlannerPage() {
  const [tasks, setTasks] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    completed: 0,
    pending: 0,
    completion_rate: 0,
  });
  const [weeklySchedule, setWeeklySchedule] = useState([]);
  const [viewMode, setViewMode] = useState("tasks");
  const [statusFilter, setStatusFilter] = useState("all");

  const [subject, setSubject] = useState("");
  const [topic, setTopic] = useState("");
  const [dueDate, setDueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [priority, setPriority] = useState("medium");
  const [estimatedHours, setEstimatedHours] = useState(2);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const loadTasks = async () => {
    setLoading(true);
    try {
      const res = await plannerApi.list();
      setTasks(res.tasks || []);
      setSummary(res.summary || { total: 0, completed: 0, pending: 0, completion_rate: 0 });
      setWeeklySchedule(res.weekly_schedule || []);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load study planner."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, []);

  const handleAddTask = async (e) => {
    e.preventDefault();
    if (!subject.trim() || !topic.trim()) {
      setError("Please enter both a subject and a topic.");
      return;
    }

    setError("");
    setSaving(true);
    try {
      await plannerApi.create({
        subject: subject.trim(),
        topic: topic.trim(),
        due_date: dueDate,
        priority,
        estimated_hours: Number(estimatedHours),
      });
      setSubject("");
      setTopic("");
      await loadTasks();
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to add study task."));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleComplete = async (task) => {
    try {
      await plannerApi.update(task.id, { completed: !task.completed });
      await loadTasks();
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to update task."));
    }
  };

  const handleDelete = async (taskId) => {
    try {
      await plannerApi.remove(taskId);
      await loadTasks();
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to delete task."));
    }
  };

  const filteredTasks = tasks.filter((t) => {
    if (statusFilter === "pending") return !t.completed;
    if (statusFilter === "completed") return t.completed;
    return true;
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 10,
          }}
        >
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 700 }}>Overall Study Progress</h2>
            <div style={{ fontSize: 13, color: "var(--text-subtle)" }}>
              {summary.completed} completed &bull; {summary.pending} pending ({summary.total} total)
            </div>
          </div>
          <div style={{ fontSize: 22, fontWeight: 700, color: "var(--primary)" }}>
            {summary.completion_rate}%
          </div>
        </div>
        <div className="progress-track">
          <div
            className="progress-fill"
            style={{ width: `${summary.completion_rate}%` }}
          />
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Plus size={18} /> Add Study Task
          </h3>
        </div>

        <form onSubmit={handleAddTask} className="grid-4" style={{ alignItems: "end" }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="planner-subject">
              Subject
            </label>
            <input
              id="planner-subject"
              type="text"
              className="input"
              placeholder="e.g., Generative AI"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="planner-topic">
              Topic
            </label>
            <input
              id="planner-topic"
              type="text"
              className="input"
              placeholder="e.g., RAG Architecture & Embeddings"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="planner-date">
              Target Date &amp; Priority
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                id="planner-date"
                type="date"
                className="input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
              <select
                aria-label="Priority"
                className="select"
                style={{ width: 115 }}
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, alignItems: "end" }}>
            <div style={{ width: 90 }}>
              <label className="label" htmlFor="planner-hours" style={{ display: "block", marginBottom: 6 }}>
                Hours
              </label>
              <input
                id="planner-hours"
                type="number"
                min="0.5"
                max="24"
                step="0.5"
                className="input"
                value={estimatedHours}
                onChange={(e) => setEstimatedHours(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={saving} style={{ flex: 1 }}>
              {saving ? <span className="spinner" /> : "Add Task"}
            </button>
          </div>
        </form>
      </div>

      <div className="card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 10,
            marginBottom: 16,
          }}
        >
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className={`btn btn-sm ${viewMode === "tasks" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setViewMode("tasks")}
            >
              <CalendarCheck size={14} /> Task List
            </button>
            <button
              type="button"
              className={`btn btn-sm ${viewMode === "weekly" ? "btn-primary" : "btn-secondary"}`}
              onClick={() => setViewMode("weekly")}
            >
              Weekly Schedule
            </button>
          </div>

          {viewMode === "tasks" && (
            <select
              aria-label="Filter tasks by status"
              className="select"
              style={{ width: 170 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All ({summary.total})</option>
              <option value="pending">Pending ({summary.pending})</option>
              <option value="completed">Completed ({summary.completed})</option>
            </select>
          )}
        </div>

        {loading ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="spinner" /> Loading study schedule...
          </div>
        ) : viewMode === "tasks" ? (
          filteredTasks.length === 0 ? (
            <div className="empty-state">
              <p>No study tasks in this view. Add a study goal above to get organized.</p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {filteredTasks.map((task) => (
                <div
                  key={task.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: "12px 14px",
                    borderRadius: 10,
                    border: "1px solid var(--border)",
                    background: task.completed ? "var(--surface-muted)" : "var(--bg)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <button
                      type="button"
                      aria-label={`Toggle ${task.topic}`}
                      onClick={() => handleToggleComplete(task)}
                      style={{
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        color: task.completed ? "var(--success)" : "var(--text-subtle)",
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      {task.completed ? <CheckCircle2 size={22} /> : <Circle size={22} />}
                    </button>

                    <div>
                      <div
                        style={{
                          fontWeight: 600,
                          fontSize: 15,
                          textDecoration: task.completed ? "line-through" : "none",
                          color: task.completed ? "var(--text-subtle)" : "var(--text)",
                        }}
                      >
                        {task.subject} — {task.topic}
                      </div>
                      <div style={{ fontSize: 12, color: "var(--text-subtle)", marginTop: 2 }}>
                        Due: {task.due_date} &bull; {task.estimated_hours || 1} hr(s)
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className={`badge badge-${task.priority}`}>{task.priority}</span>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      aria-label={`Delete ${task.topic}`}
                      onClick={() => handleDelete(task.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="grid-3">
            {weeklySchedule.map((day) => (
              <div
                key={day.date}
                style={{
                  padding: 14,
                  borderRadius: 10,
                  border: `1px solid ${day.is_today ? "var(--primary)" : "var(--border)"}`,
                  background: day.is_today ? "var(--primary-soft)" : "var(--bg)",
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>
                  {day.label} {day.is_today ? "(Today)" : ""}
                </div>
                {day.tasks.length === 0 ? (
                  <div style={{ fontSize: 13, color: "var(--text-subtle)" }}>
                    No tasks scheduled
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {day.tasks.map((t) => (
                      <div
                        key={t.id}
                        style={{
                          padding: 8,
                          borderRadius: 6,
                          background: "var(--surface)",
                          border: "1px solid var(--border)",
                          fontSize: 13,
                        }}
                      >
                        <div style={{ fontWeight: 600 }}>{t.subject}</div>
                        <div style={{ color: "var(--text-muted)" }}>{t.topic}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
