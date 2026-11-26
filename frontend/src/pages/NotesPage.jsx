import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BookOpenCheck,
  FileText,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { extractErrorMessage, notesApi } from "../services/api";

export default function NotesPage() {
  const [documents, setDocuments] = useState([]);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState("");
  const [question, setQuestion] = useState("");
  const [showTextPreview, setShowTextPreview] = useState(false);

  const [loadingList, setLoadingList] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const fetchNotes = async (selectId = null) => {
    setLoadingList(true);
    try {
      const res = await notesApi.list();
      const docs = res.documents || [];
      setDocuments(docs);
      const targetId = selectId || selectedDoc?.id || docs[0]?.id;
      if (targetId) {
        const detail = await notesApi.getDetail(targetId);
        setSelectedDoc(detail.document);
      } else {
        setSelectedDoc(null);
      }
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load uploaded notes."));
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    fetchNotes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectDoc = async (docId) => {
    setError("");
    setStatusMsg("");
    try {
      const detail = await notesApi.getDetail(docId);
      setSelectedDoc(detail.document);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load document details."));
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setError("Please select a PDF file to upload.");
      return;
    }
    setError("");
    setStatusMsg("");
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append("file", file);
      if (title.trim()) formData.append("title", title.trim());

      const res = await notesApi.upload(formData);
      setStatusMsg(res.message || "PDF uploaded successfully.");
      setFile(null);
      setTitle("");
      const inputEl = document.getElementById("pdf-file-input");
      if (inputEl) inputEl.value = "";
      await fetchNotes(res.document.id);
    } catch (err) {
      setError(extractErrorMessage(err, "PDF upload failed."));
    } finally {
      setUploading(false);
    }
  };

  const handleSummarize = async (forceRefresh = false) => {
    if (!selectedDoc) return;
    setError("");
    setStatusMsg("");
    setSummarizing(true);
    try {
      await notesApi.summarize(selectedDoc.id, forceRefresh);
      const detail = await notesApi.getDetail(selectedDoc.id);
      setSelectedDoc(detail.document);
      setStatusMsg("Summary generated and saved.");
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to summarize PDF."));
    } finally {
      setSummarizing(false);
    }
  };

  const handleAskQuestion = async (e) => {
    e.preventDefault();
    if (!selectedDoc || !question.trim()) return;
    setError("");
    setAsking(true);
    try {
      await notesApi.ask(selectedDoc.id, question.trim());
      setQuestion("");
      const detail = await notesApi.getDetail(selectedDoc.id);
      setSelectedDoc(detail.document);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to answer question from PDF."));
    } finally {
      setAsking(false);
    }
  };

  const handleDelete = async (docId) => {
    setError("");
    try {
      await notesApi.remove(docId);
      setStatusMsg("Document deleted.");
      await fetchNotes(selectedDoc?.id === docId ? null : selectedDoc?.id);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to delete document."));
    }
  };

  const formatSize = (bytes) => {
    if (!bytes) return "0 KB";
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {error && <div className="alert alert-error">{error}</div>}
      {statusMsg && <div className="alert alert-success">{statusMsg}</div>}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Upload size={18} /> Upload Study Material (PDF)
          </h2>
        </div>

        <form
          onSubmit={handleUpload}
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1.2fr auto",
            gap: 12,
            alignItems: "end",
          }}
        >
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="note-title-input">
              Note Title (Optional)
            </label>
            <input
              id="note-title-input"
              type="text"
              className="input"
              placeholder="e.g., Unit 3 - Neural Networks"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="pdf-file-input">
              Select PDF File (max 16 MB)
            </label>
            <input
              id="pdf-file-input"
              type="file"
              accept=".pdf,application/pdf"
              className="input"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={uploading}>
            {uploading ? (
              <>
                <span className="spinner" /> Uploading...
              </>
            ) : (
              <>
                <Upload size={16} /> Upload PDF
              </>
            )}
          </button>
        </form>
      </div>

      <div className="grid-2" style={{ gridTemplateColumns: "320px 1fr", alignItems: "start" }}>
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <FileText size={18} /> Uploaded Documents ({documents.length})
            </h3>
          </div>

          {loadingList ? (
            <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
              <span className="spinner" /> Loading notes...
            </div>
          ) : documents.length === 0 ? (
            <div className="empty-state">
              <FileText size={28} style={{ margin: "0 auto", opacity: 0.45 }} />
              <p>No PDFs uploaded yet. Upload your first lecture notes above.</p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {documents.map((doc) => {
                const active = selectedDoc?.id === doc.id;
                return (
                  <div
                    key={doc.id}
                    style={{
                      padding: 12,
                      borderRadius: 10,
                      border: `1px solid ${active ? "var(--primary)" : "var(--border)"}`,
                      background: active ? "var(--primary-soft)" : "var(--bg)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      gap: 8,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectDoc(doc.id)}
                      style={{
                        background: "none",
                        border: "none",
                        textAlign: "left",
                        cursor: "pointer",
                        flex: 1,
                        color: "inherit",
                      }}
                    >
                      <div style={{ fontWeight: 600, fontSize: 14 }}>{doc.title}</div>
                      <div style={{ fontSize: 12, color: "var(--text-subtle)", marginTop: 3 }}>
                        {doc.page_count} pages &bull; {doc.word_count} words &bull;{" "}
                        {formatSize(doc.file_size_bytes)}
                      </div>
                      {doc.is_scanned && (
                        <span className="badge badge-medium" style={{ marginTop: 6 }}>
                          OCR Required
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      aria-label={`Delete ${doc.title}`}
                      onClick={() => handleDelete(doc.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="card">
          {!selectedDoc ? (
            <div className="empty-state">
              <BookOpenCheck size={32} style={{ margin: "0 auto", opacity: 0.45 }} />
              <p>Select an uploaded PDF document to view its summary or ask questions.</p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                  flexWrap: "wrap",
                  gap: 12,
                  paddingBottom: 14,
                  borderBottom: "1px solid var(--border)",
                }}
              >
                <div>
                  <h3 style={{ fontSize: 20, fontWeight: 700 }}>{selectedDoc.title}</h3>
                  <div style={{ fontSize: 13, color: "var(--text-subtle)", marginTop: 4 }}>
                    File: {selectedDoc.original_filename} &bull; {selectedDoc.page_count} pages &bull;{" "}
                    {selectedDoc.word_count} words extracted
                  </div>
                </div>

                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowTextPreview((prev) => !prev)}
                  >
                    {showTextPreview ? "Hide Extracted Text" : "Preview Extracted Text"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={summarizing || selectedDoc.is_scanned}
                    onClick={() => handleSummarize(Boolean(selectedDoc.summary))}
                  >
                    {summarizing ? (
                      <>
                        <span className="spinner" /> Summarizing...
                      </>
                    ) : selectedDoc.summary ? (
                      <>
                        <RefreshCw size={14} /> Regenerate Summary
                      </>
                    ) : (
                      <>
                        <Sparkles size={14} /> Summarize Notes
                      </>
                    )}
                  </button>
                </div>
              </div>

              {selectedDoc.is_scanned && (
                <div className="alert alert-warning" style={{ marginBottom: 0 }}>
                  <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong>Scanned PDF Detected:</strong> {selectedDoc.ocr_notice}
                  </div>
                </div>
              )}

              {showTextPreview && selectedDoc.text_preview && (
                <div
                  style={{
                    background: "var(--surface-muted)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    padding: 14,
                    fontSize: 13,
                    whiteSpace: "pre-wrap",
                    maxHeight: 240,
                    overflowY: "auto",
                  }}
                >
                  {selectedDoc.text_preview}
                </div>
              )}

              {selectedDoc.summary ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                  <div
                    style={{
                      padding: 14,
                      borderRadius: 10,
                      background: "var(--primary-soft)",
                      border: "1px solid #c7d2fe",
                    }}
                  >
                    <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>
                      Short Summary
                    </h4>
                    <p style={{ fontSize: 14 }}>{selectedDoc.summary.short_summary}</p>
                  </div>

                  <div>
                    <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>
                      Detailed Summary
                    </h4>
                    <p style={{ fontSize: 14, whiteSpace: "pre-wrap", color: "var(--text-muted)" }}>
                      {selectedDoc.summary.detailed_summary}
                    </p>
                  </div>

                  {selectedDoc.summary.important_concepts?.length > 0 && (
                    <div>
                      <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>
                        Important Concepts
                      </h4>
                      <ul style={{ paddingLeft: 20, display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
                        {selectedDoc.summary.important_concepts.map((c, idx) => (
                          <li key={idx}>{c}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {selectedDoc.summary.key_points?.length > 0 && (
                    <div>
                      <h4 style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>
                        Key Revision Points
                      </h4>
                      <ul style={{ paddingLeft: 20, display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
                        {selectedDoc.summary.key_points.map((pt, idx) => (
                          <li key={idx}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                !selectedDoc.is_scanned && (
                  <div
                    style={{
                      padding: 16,
                      borderRadius: 10,
                      background: "var(--surface-muted)",
                      fontSize: 14,
                      color: "var(--text-muted)",
                    }}
                  >
                    Click <strong>Summarize Notes</strong> above to generate a short summary,
                    detailed breakdown, important concepts, and revision bullet points.
                  </div>
                )
              )}

              <div style={{ borderTop: "1px solid var(--border)", paddingTop: 16 }}>
                <h4 style={{ fontSize: 15, fontWeight: 700, marginBottom: 10 }}>
                  Ask Questions About This Note
                </h4>
                <form onSubmit={handleAskQuestion} style={{ display: "flex", gap: 10 }}>
                  <input
                    type="text"
                    className="input"
                    placeholder="Ask something specific from these uploaded notes..."
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    disabled={asking || selectedDoc.is_scanned}
                  />
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={asking || selectedDoc.is_scanned || !question.trim()}
                  >
                    {asking ? <span className="spinner" /> : <Send size={15} />} Ask
                  </button>
                </form>

                {selectedDoc.qa_history?.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 14 }}>
                    {selectedDoc.qa_history
                      .slice()
                      .reverse()
                      .map((qa, idx) => (
                        <div
                          key={idx}
                          style={{
                            padding: 12,
                            borderRadius: 8,
                            border: "1px solid var(--border)",
                            background: "var(--bg)",
                          }}
                        >
                          <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>
                            Q: {qa.question}
                          </div>
                          <div
                            style={{
                              fontSize: 14,
                              color: "var(--text-muted)",
                              whiteSpace: "pre-wrap",
                            }}
                          >
                            {qa.answer}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
