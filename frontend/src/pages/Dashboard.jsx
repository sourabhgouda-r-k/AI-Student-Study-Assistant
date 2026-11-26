import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  FileText,
  HelpCircle,
  Layers,
  MessageSquare,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { dashboardApi, extractErrorMessage } from "../services/api";

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadDashboard = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await dashboardApi.getOverview();
      setData(res);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load dashboard overview."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading) {
    return (
      <div className="card" style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <span className="spinner" />
        <span>Loading your study workspace...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="alert alert-error" style={{ justifyContent: "space-between" }}>
        <div>
          <strong>Dashboard unavailable:</strong> {error}
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={loadDashboard}>
          <RefreshCw size={14} /> Retry
        </button>
      </div>
    );
  }

  const profile = data?.profile || {};
  const stats = data?.stats || {};
  const system = data?.system || {};
  const recent = data?.recent_activity || [];

  const quickActions = [
    {
      title: "Ask AI Tutor",
      desc: "Get step-by-step explanations and worked examples.",
      to: "/chat",
      icon: MessageSquare,
    },
    {
      title: "Upload & Summarize PDF",
      desc: "Extract notes, key concepts, and ask PDF questions.",
      to: "/notes",
      icon: FileText,
    },
    {
      title: "Generate Practice Quiz",
      desc: "Test yourself with AI MCQs and instant explanations.",
      to: "/quiz",
      icon: HelpCircle,
    },
    {
      title: "Revise Flashcards",
      desc: "Flip Q&A cards and track concepts needing revision.",
      to: "/flashcards",
      icon: Layers,
    },
    {
      title: "Organize Study Plan",
      desc: "Schedule subjects, priorities, and weekly goals.",
      to: "/planner",
      icon: CalendarCheck,
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      {!system.gemini_configured && (
        <div className="alert alert-warning">
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <strong>Gemini API key not configured yet.</strong> Database features work right now,
            but AI Chat, PDF Summarization, Quiz Generation, and Flashcard Generation require a{" "}
            <code>GEMINI_API_KEY</code> in <code>backend/.env</code>. Visit{" "}
            <Link to="/settings" style={{ textDecoration: "underline", fontWeight: 600 }}>
              Settings
            </Link>{" "}
            for setup steps.
          </div>
        </div>
      )}

      <div
        className="card"
        style={{
          background: "linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)",
          color: "#ffffff",
          border: "none",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 16,
        }}
      >
        <div>
          <div style={{ fontSize: 13, opacity: 0.85, marginBottom: 4 }}>
            {profile.course || "MCA 3rd Semester"} &bull; Focus: {profile.focus_subject || "Generative AI"}
          </div>
          <h2 style={{ fontSize: 24, fontWeight: 700, marginBottom: 6 }}>
            Welcome back, {profile.name || "Student"}
          </h2>
          <p style={{ fontSize: 14, opacity: 0.9, maxWidth: 620 }}>
            Upload lecture PDFs, generate revision quizzes and flashcards, or ask your AI tutor
            anything in your syllabus.
          </p>
        </div>

        <Link
          to="/chat"
          className="btn"
          style={{ background: "#ffffff", color: "#3730a3" }}
        >
          <Sparkles size={16} /> Start Studying
        </Link>
      </div>

      <div className="grid-4">
        <div className="card">
          <div style={{ fontSize: 13, color: "var(--text-subtle)" }}>Uploaded Notes</div>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 6 }}>
            {stats.notes_count ?? 0}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
            PDF study materials stored
          </div>
        </div>

        <div className="card">
          <div style={{ fontSize: 13, color: "var(--text-subtle)" }}>Quizzes Completed</div>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 6 }}>
            {stats.quizzes_completed ?? 0}
          </div>
          <div style={{ fontSize: 12, color: "var(--success)", marginTop: 4 }}>
            Avg score: {stats.avg_quiz_score ?? 0}%
          </div>
        </div>

        <div className="card">
          <div style={{ fontSize: 13, color: "var(--text-subtle)" }}>Flashcards Created</div>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 6 }}>
            {stats.flashcards_total ?? 0}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
            {stats.flashcards_known ?? 0} mastered
          </div>
        </div>

        <div className="card">
          <div style={{ fontSize: 13, color: "var(--text-subtle)" }}>Study Tasks Completed</div>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 6 }}>
            {stats.tasks_completed ?? 0} / {stats.tasks_total ?? 0}
          </div>
          <div style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 4 }}>
            Daily goal: {profile.daily_goal_hours ?? 3} hrs
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Quick Actions</h3>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {quickActions.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: "12px 14px",
                    borderRadius: 10,
                    border: "1px solid var(--border)",
                    background: "var(--bg)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 8,
                        background: "var(--primary-soft)",
                        color: "var(--primary)",
                        display: "grid",
                        placeItems: "center",
                      }}
                    >
                      <Icon size={18} />
                    </div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>{item.title}</div>
                      <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>{item.desc}</div>
                    </div>
                  </div>
                  <ArrowRight size={16} color="var(--text-subtle)" />
                </Link>
              );
            })}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Recent Activity</h3>
            <button type="button" className="btn btn-secondary btn-sm" onClick={loadDashboard}>
              <RefreshCw size={13} /> Refresh
            </button>
          </div>

          {recent.length === 0 ? (
            <div className="empty-state">
              <CheckCircle2 size={28} style={{ margin: "0 auto", opacity: 0.5 }} />
              <p>No study activity yet. Upload a PDF note, chat with the AI tutor, or add a task!</p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {recent.map((act, idx) => (
                <Link
                  key={`${act.type}-${idx}`}
                  to={act.path}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: "10px 12px",
                    borderRadius: 8,
                    border: "1px solid var(--border)",
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 500 }}>{act.title}</div>
                    <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>{act.meta}</div>
                  </div>
                  <span className="badge badge-primary">{act.type}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
