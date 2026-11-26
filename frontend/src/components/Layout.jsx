import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  BookOpen,
  CalendarCheck,
  FileText,
  GraduationCap,
  HelpCircle,
  Layers,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Settings,
  X,
} from "lucide-react";
import { healthApi } from "../services/api";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/chat", label: "AI Chat", icon: MessageSquare },
  { to: "/notes", label: "My Notes", icon: FileText },
  { to: "/quiz", label: "Quiz Generator", icon: HelpCircle },
  { to: "/flashcards", label: "Flashcards", icon: Layers },
  { to: "/planner", label: "Study Planner", icon: CalendarCheck },
  { to: "/settings", label: "Settings", icon: Settings },
];

const TITLES = {
  "/": "Dashboard",
  "/chat": "AI Academic Tutor",
  "/notes": "PDF Notes & Summarizer",
  "/quiz": "AI Quiz Generator",
  "/flashcards": "AI Flashcards",
  "/planner": "Smart Study Planner",
  "/settings": "Settings & System Health",
};

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [status, setStatus] = useState({
    backend: "checking",
    db: "checking",
    gemini: false,
  });
  const location = useLocation();

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const backendData = await healthApi.getBackendHealth();
        let dbOk = false;
        try {
          const dbData = await healthApi.getDbHealth();
          dbOk = dbData.database === "connected";
        } catch {
          dbOk = false;
        }
        if (active) {
          setStatus({
            backend: "ok",
            db: dbOk ? "ok" : "err",
            gemini: Boolean(backendData.gemini_configured),
          });
        }
      } catch {
        if (active) {
          setStatus({ backend: "err", db: "err", gemini: false });
        }
      }
    };

    checkStatus();
    return () => {
      active = false;
    };
  }, [location.pathname]);

  const pageTitle = TITLES[location.pathname] || "StudyMind AI";

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? "open" : ""}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="brand">
          <div className="brand-icon">
            <GraduationCap size={22} />
          </div>
          <div>
            <div className="brand-title">StudyMind AI</div>
            <div className="brand-sub">MCA Study Assistant</div>
          </div>
        </div>

        <nav className="nav-list">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `nav-link ${isActive ? "active" : ""}`
                }
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="status-row">
            <span>API Server</span>
            <span
              className={`status-pill ${
                status.backend === "ok"
                  ? "ok"
                  : status.backend === "err"
                  ? "err"
                  : "warn"
              }`}
            >
              {status.backend === "ok"
                ? "Online"
                : status.backend === "err"
                ? "Offline"
                : "..."}
            </span>
          </div>
          <div className="status-row">
            <span>MongoDB Atlas</span>
            <span
              className={`status-pill ${
                status.db === "ok"
                  ? "ok"
                  : status.db === "err"
                  ? "err"
                  : "warn"
              }`}
            >
              {status.db === "ok"
                ? "Connected"
                : status.db === "err"
                ? "Error"
                : "..."}
            </span>
          </div>
          <div className="status-row">
            <span>Gemini AI</span>
            <span className={`status-pill ${status.gemini ? "ok" : "warn"}`}>
              {status.gemini ? "Ready" : "Key Needed"}
            </span>
          </div>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-btn"
              aria-label="Toggle menu"
              onClick={() => setSidebarOpen((prev) => !prev)}
            >
              {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <h1 className="page-title">{pageTitle}</h1>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <span className="badge badge-primary">
              <BookOpen size={13} /> Generative AI &amp; LLMs
            </span>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
