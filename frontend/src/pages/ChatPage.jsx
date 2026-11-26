import { useEffect, useRef, useState } from "react";
import { MessageSquarePlus, Send, Sparkles, Trash2 } from "lucide-react";
import { chatApi, extractErrorMessage, notesApi } from "../services/api";

const STARTER_PROMPTS = [
  "Explain Transformer self-attention in simple terms with an example.",
  "Compare B-Trees and Hash Indexing in DBMS with time complexity.",
  "Explain ACID properties in Database Management Systems step by step.",
  "What is overfitting in Machine Learning and how do we prevent it?",
];

export default function ChatPage() {
  const [sessions, setSessions] = useState([]);
  const [activeSessionId, setActiveSessionId] = useState("");
  const [messages, setMessages] = useState([]);
  const [notes, setNotes] = useState([]);
  const [selectedDocId, setSelectedDocId] = useState("");
  const [input, setInput] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef(null);

  const loadHistory = async (sessionId = "") => {
    setLoadingHistory(true);
    setError("");
    try {
      const res = await chatApi.getHistory(sessionId);
      setSessions(res.sessions || []);
      if (res.active_session) {
        setActiveSessionId(res.active_session.session_id);
        setMessages(res.messages || []);
      } else {
        setActiveSessionId("");
        setMessages([]);
      }
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load chat history."));
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadHistory();
    notesApi
      .list()
      .then((res) => setNotes((res.documents || []).filter((d) => !d.is_scanned)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  const handleNewConversation = () => {
    setActiveSessionId("");
    setMessages([]);
    setError("");
  };

  const handleSelectSession = async (sessionId) => {
    await loadHistory(sessionId);
  };

  const handleDeleteSession = async (sessionId) => {
    try {
      await chatApi.clearHistory(sessionId);
      if (sessionId === activeSessionId) {
        setActiveSessionId("");
        setMessages([]);
      }
      await loadHistory();
    } catch (err) {
      setError(extractErrorMessage(err, "Could not delete conversation."));
    }
  };

  const handleSend = async (promptOverride = null) => {
    const text = (promptOverride ?? input).trim();
    if (!text || sending) return;

    setError("");
    if (!promptOverride) setInput("");

    const optimisticUser = { role: "user", content: text };
    setMessages((prev) => [...prev, optimisticUser]);
    setSending(true);

    try {
      const res = await chatApi.sendMessage({
        message: text,
        session_id: activeSessionId || undefined,
        document_id: selectedDocId || undefined,
      });
      setActiveSessionId(res.session_id);
      setMessages(res.messages || []);
      const hist = await chatApi.getHistory(res.session_id);
      setSessions(hist.sessions || []);
    } catch (err) {
      setMessages((prev) => prev.slice(0, -1));
      setError(extractErrorMessage(err, "Failed to get AI tutor response."));
      if (!promptOverride) setInput(text);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    handleSend();
  };

  return (
    <div className="chat-layout">
      <div className="card chat-sessions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={handleNewConversation}
          style={{ width: "100%" }}
        >
          <MessageSquarePlus size={16} /> New Conversation
        </button>

        <div className="form-group" style={{ marginTop: 14, marginBottom: 4 }}>
          <label className="label" htmlFor="chat-doc-context">
            Optional Note Context
          </label>
          <select
            id="chat-doc-context"
            className="select"
            value={selectedDocId}
            onChange={(e) => setSelectedDocId(e.target.value)}
          >
            <option value="">General Academic Tutor</option>
            {notes.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.title}
              </option>
            ))}
          </select>
        </div>

        <div className="chat-session-list">
          {loadingHistory ? (
            <div style={{ fontSize: 13, color: "var(--text-subtle)", padding: 8 }}>
              Loading chats...
            </div>
          ) : sessions.length === 0 ? (
            <div style={{ fontSize: 13, color: "var(--text-subtle)", padding: 8 }}>
              No saved conversations yet.
            </div>
          ) : (
            sessions.map((s) => (
              <div
                key={s.session_id}
                className={`chat-session-item ${
                  s.session_id === activeSessionId ? "active" : ""
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectSession(s.session_id)}
                  style={{
                    background: "none",
                    border: "none",
                    textAlign: "left",
                    flex: 1,
                    cursor: "pointer",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    color: "inherit",
                    fontWeight: 500,
                  }}
                >
                  {s.title}
                </button>
                <button
                  type="button"
                  aria-label="Delete conversation"
                  onClick={() => handleDeleteSession(s.session_id)}
                  style={{
                    background: "none",
                    border: "none",
                    cursor: "pointer",
                    color: "var(--text-subtle)",
                    padding: 2,
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="card chat-main">
        {error && (
          <div className="alert alert-error" style={{ marginBottom: 10 }}>
            {error}
          </div>
        )}

        <div className="chat-messages">
          {messages.length === 0 ? (
            <div className="empty-state" style={{ margin: "auto" }}>
              <Sparkles size={32} color="var(--primary)" style={{ margin: "0 auto" }} />
              <h3 style={{ marginTop: 10, fontSize: 18 }}>Ask Your AI Study Tutor</h3>
              <p style={{ maxWidth: 460, margin: "8px auto 18px" }}>
                Ask about any topic in Computer Science, Mathematics, or your uploaded PDF notes.
              </p>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                  gap: 8,
                  maxWidth: 620,
                  margin: "0 auto",
                }}
              >
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{
                      textAlign: "left",
                      justifyContent: "flex-start",
                      fontWeight: 500,
                      whiteSpace: "normal",
                      height: "auto",
                      padding: "10px 12px",
                    }}
                    onClick={() => handleSend(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, index) => (
              <div
                key={index}
                className={`chat-bubble ${
                  msg.role === "user" ? "user" : "assistant"
                }`}
              >
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    opacity: 0.75,
                    marginBottom: 4,
                  }}
                >
                  {msg.role === "user" ? "You" : "AI Tutor"}
                </div>
                {msg.content}
              </div>
            ))
          )}

          {sending && (
            <div className="chat-bubble assistant" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span className="spinner" />
              <span>Thinking through an explanation...</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={handleSubmit} className="chat-input-bar">
          <input
            type="text"
            className="input"
            placeholder="Ask an academic question (e.g., Explain normalization in DBMS with an example)..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={sending || !input.trim()}
          >
            <Send size={16} /> Send
          </button>
        </form>
      </div>
    </div>
  );
}
