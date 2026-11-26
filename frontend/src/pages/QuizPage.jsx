import { useEffect, useState } from "react";
import { CheckCircle2, HelpCircle, History, RotateCcw, Sparkles, XCircle } from "lucide-react";
import { extractErrorMessage, notesApi, quizApi } from "../services/api";

export default function QuizPage() {
  const [topic, setTopic] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [difficulty, setDifficulty] = useState("intermediate");
  const [numQuestions, setNumQuestions] = useState(5);
  const [notes, setNotes] = useState([]);

  const [activeQuiz, setActiveQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);

  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const loadInitialData = async () => {
    try {
      const [notesRes, histRes] = await Promise.all([notesApi.list(), quizApi.history()]);
      setNotes((notesRes.documents || []).filter((d) => !d.is_scanned));
      setHistory(histRes.history || []);
    } catch {
      // Non-blocking initial load; actions show explicit errors.
    }
  };

  useEffect(() => {
    loadInitialData();
  }, []);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!topic.trim() && !documentId) {
      setError("Enter a topic or select an uploaded PDF note.");
      return;
    }

    setError("");
    setResult(null);
    setAnswers({});
    setGenerating(true);

    try {
      const res = await quizApi.generate({
        topic: topic.trim() || undefined,
        document_id: documentId || undefined,
        difficulty,
        num_questions: Number(numQuestions),
      });
      setActiveQuiz(res.quiz);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to generate quiz."));
    } finally {
      setGenerating(false);
    }
  };

  const handleSelectOption = (questionIndex, optionIndex) => {
    setAnswers((prev) => ({ ...prev, [questionIndex]: optionIndex }));
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz) return;
    setError("");
    setSubmitting(true);
    try {
      const res = await quizApi.submit({
        quiz_id: activeQuiz.id,
        answers,
      });
      setResult(res.result);
      const histRes = await quizApi.history();
      setHistory(histRes.history || []);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to grade quiz."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRetake = async (quizId) => {
    setError("");
    setResult(null);
    setAnswers({});
    try {
      const res = await quizApi.getQuiz(quizId);
      setActiveQuiz(res.quiz);
    } catch (err) {
      setError(extractErrorMessage(err, "Could not load quiz for retake."));
    }
  };

  const answeredCount = Object.keys(answers).length;
  const totalQuestions = activeQuiz?.questions?.length || 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <HelpCircle size={18} /> Generate AI Quiz
          </h2>
        </div>

        <form onSubmit={handleGenerate} className="grid-4" style={{ alignItems: "end" }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="quiz-topic">
              Topic
            </label>
            <input
              id="quiz-topic"
              type="text"
              className="input"
              placeholder="e.g., Operating Systems Deadlocks"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="quiz-doc">
              Or From Uploaded PDF
            </label>
            <select
              id="quiz-doc"
              className="select"
              value={documentId}
              onChange={(e) => setDocumentId(e.target.value)}
            >
              <option value="">None (Use topic only)</option>
              {notes.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="quiz-difficulty">
              Difficulty &amp; Count
            </label>
            <div style={{ display: "flex", gap: 8 }}>
              <select
                id="quiz-difficulty"
                className="select"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
              <select
                aria-label="Number of questions"
                className="select"
                style={{ width: 92 }}
                value={numQuestions}
                onChange={(e) => setNumQuestions(Number(e.target.value))}
              >
                {[3, 5, 8, 10, 15].map((n) => (
                  <option key={n} value={n}>
                    {n} Qs
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button type="submit" className="btn btn-primary" disabled={generating}>
            {generating ? (
              <>
                <span className="spinner" /> Generating...
              </>
            ) : (
              <>
                <Sparkles size={16} /> Generate Quiz
              </>
            )}
          </button>
        </form>
      </div>

      {activeQuiz && !result && (
        <div className="card">
          <div className="card-header">
            <div>
              <h3 style={{ fontSize: 18, fontWeight: 700 }}>{activeQuiz.topic}</h3>
              <div style={{ fontSize: 13, color: "var(--text-subtle)" }}>
                Difficulty: <strong style={{ textTransform: "capitalize" }}>{activeQuiz.difficulty}</strong>{" "}
                &bull; Answered {answeredCount} of {totalQuestions}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={submitting || answeredCount === 0}
              onClick={handleSubmitQuiz}
            >
              {submitting ? <span className="spinner" /> : "Submit Quiz"}
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            {activeQuiz.questions.map((q) => (
              <div
                key={q.index}
                style={{
                  padding: 16,
                  borderRadius: 10,
                  border: "1px solid var(--border)",
                  background: "var(--bg)",
                }}
              >
                <div style={{ fontWeight: 600, marginBottom: 12 }}>
                  {q.index + 1}. {q.question}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {q.options.map((opt, optIdx) => {
                    const selected = answers[q.index] === optIdx;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        className={`quiz-option ${selected ? "selected" : ""}`}
                        onClick={() => handleSelectOption(q.index, optIdx)}
                      >
                        <strong style={{ minWidth: 22 }}>
                          {String.fromCharCode(65 + optIdx)}.
                        </strong>
                        <span>{opt}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {result && (
        <div className="card">
          <div className="card-header" style={{ flexWrap: "wrap" }}>
            <div>
              <h3 style={{ fontSize: 20, fontWeight: 700 }}>
                Quiz Result: {result.score_percent}% ({result.correct_answers}/
                {result.total_questions})
              </h3>
              <div style={{ fontSize: 13, color: "var(--text-subtle)" }}>
                Topic: {result.topic} &bull; Difficulty: {result.difficulty}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => handleRetake(result.quiz_id)}
            >
              <RotateCcw size={15} /> Retake Quiz
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {result.breakdown.map((item) => (
              <div
                key={item.index}
                style={{
                  padding: 16,
                  borderRadius: 10,
                  border: `1px solid ${item.is_correct ? "#a7f3d0" : "#fecaca"}`,
                  background: item.is_correct ? "var(--success-soft)" : "var(--danger-soft)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 600 }}>
                  {item.is_correct ? (
                    <CheckCircle2 size={18} color="var(--success)" />
                  ) : (
                    <XCircle size={18} color="var(--danger)" />
                  )}
                  <span>
                    {item.index + 1}. {item.question}
                  </span>
                </div>

                <div style={{ fontSize: 13, marginTop: 8 }}>
                  <strong>Your Answer:</strong>{" "}
                  {item.selected_index !== null && item.selected_index !== undefined
                    ? item.options[item.selected_index]
                    : "Not answered"}
                  {" | "}
                  <strong>Correct Answer:</strong> {item.options[item.correct_index]}
                </div>
                <div style={{ fontSize: 13, marginTop: 6, color: "var(--text)" }}>
                  <strong>Explanation:</strong> {item.explanation}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <History size={18} /> Past Quiz History
          </h3>
        </div>

        {history.length === 0 ? (
          <div className="empty-state">
            <p>No quizzes completed yet. Generate your first quiz above!</p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {history.map((item) => (
              <div
                key={item.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: 12,
                  padding: "12px 14px",
                  borderRadius: 8,
                  border: "1px solid var(--border)",
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{item.topic}</div>
                  <div style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                    Difficulty: {item.difficulty} &bull; Score: {item.correct_answers}/
                    {item.total_questions} ({item.score_percent}%)
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    className={`badge ${
                      item.score_percent >= 70 ? "badge-success" : "badge-medium"
                    }`}
                  >
                    {item.score_percent}%
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleRetake(item.quiz_id)}
                  >
                    <RotateCcw size={13} /> Retake
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
