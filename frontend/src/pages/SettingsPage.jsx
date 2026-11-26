import { useEffect, useState } from "react";
import { CheckCircle2, Database, RefreshCw, Save, Server, Sparkles, XCircle } from "lucide-react";
import { extractErrorMessage, healthApi, profileApi } from "../services/api";

export default function SettingsPage() {
  const [profile, setProfile] = useState({
    name: "",
    course: "",
    focus_subject: "",
    daily_goal_hours: 3,
  });
  const [health, setHealth] = useState(null);
  const [dbHealth, setDbHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadAll = async () => {
    setLoading(true);
    setError("");
    try {
      const [backendRes, profileRes] = await Promise.all([
        healthApi.getBackendHealth(),
        profileApi.getProfile(),
      ]);
      setHealth(backendRes);
      if (profileRes.profile) {
        setProfile({
          name: profileRes.profile.name || "",
          course: profileRes.profile.course || "",
          focus_subject: profileRes.profile.focus_subject || "",
          daily_goal_hours: profileRes.profile.daily_goal_hours ?? 3,
        });
      }
      try {
        const dbRes = await healthApi.getDbHealth();
        setDbHealth({ ok: true, ...dbRes });
      } catch (dbErr) {
        setDbHealth({
          ok: false,
          message: extractErrorMessage(dbErr, "MongoDB Atlas disconnected"),
        });
      }
    } catch (err) {
      setError(extractErrorMessage(err, "Could not connect to backend."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setSaving(true);
    try {
      await profileApi.updateProfile({
        name: profile.name,
        course: profile.course,
        focus_subject: profile.focus_subject,
        daily_goal_hours: Number(profile.daily_goal_hours),
      });
      setSuccess("Student profile saved to MongoDB.");
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to save profile."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {error && <div className="alert alert-error">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Student Profile</h2>
          </div>

          <form onSubmit={handleSaveProfile}>
            <div className="form-group">
              <label className="label" htmlFor="prof-name">
                Student Name
              </label>
              <input
                id="prof-name"
                type="text"
                className="input"
                value={profile.name}
                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="label" htmlFor="prof-course">
                Program / Semester
              </label>
              <input
                id="prof-course"
                type="text"
                className="input"
                value={profile.course}
                onChange={(e) => setProfile({ ...profile, course: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="label" htmlFor="prof-subject">
                Primary Focus Subject
              </label>
              <input
                id="prof-subject"
                type="text"
                className="input"
                value={profile.focus_subject}
                onChange={(e) => setProfile({ ...profile, focus_subject: e.target.value })}
              />
            </div>

            <div className="form-group">
              <label className="label" htmlFor="prof-hours">
                Daily Study Goal (Hours)
              </label>
              <input
                id="prof-hours"
                type="number"
                min="0.5"
                max="16"
                step="0.5"
                className="input"
                value={profile.daily_goal_hours}
                onChange={(e) =>
                  setProfile({ ...profile, daily_goal_hours: e.target.value })
                }
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving || loading}>
              {saving ? <span className="spinner" /> : <Save size={16} />} Save Profile
            </button>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <h2 className="card-title">System &amp; API Diagnostics</h2>
            <button type="button" className="btn btn-secondary btn-sm" onClick={loadAll}>
              <RefreshCw size={14} /> Re-test
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div
              style={{
                padding: 12,
                borderRadius: 8,
                border: "1px solid var(--border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Server size={18} color="var(--primary)" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>Flask Backend API</div>
                  <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                    {health?.message || "Checking..."}
                  </div>
                </div>
              </div>
              {health ? (
                <CheckCircle2 size={20} color="var(--success)" />
              ) : (
                <XCircle size={20} color="var(--danger)" />
              )}
            </div>

            <div
              style={{
                padding: 12,
                borderRadius: 8,
                border: "1px solid var(--border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Database size={18} color="var(--primary)" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>MongoDB Atlas</div>
                  <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                    {dbHealth?.ok
                      ? `Connected (${dbHealth.database_name})`
                      : dbHealth?.message || "Checking..."}
                  </div>
                </div>
              </div>
              {dbHealth?.ok ? (
                <CheckCircle2 size={20} color="var(--success)" />
              ) : (
                <XCircle size={20} color="var(--danger)" />
              )}
            </div>

            <div
              style={{
                padding: 12,
                borderRadius: 8,
                border: "1px solid var(--border)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Sparkles size={18} color="var(--primary)" />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>
                    Google Gemini ({health?.gemini_model || "gemini-2.5-flash"})
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                    {health?.gemini_configured
                      ? "API key configured on backend"
                      : "Missing GEMINI_API_KEY in backend/.env"}
                  </div>
                </div>
              </div>
              {health?.gemini_configured ? (
                <CheckCircle2 size={20} color="var(--success)" />
              ) : (
                <XCircle size={20} color="var(--warning)" />
              )}
            </div>

            <div className="alert alert-info" style={{ marginBottom: 0, marginTop: 6 }}>
              <div>
                <strong>Security Note:</strong> Database credentials and Gemini API keys are
                stored strictly on the Flask backend inside <code>backend/.env</code> and are
                never exposed to the React client.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
