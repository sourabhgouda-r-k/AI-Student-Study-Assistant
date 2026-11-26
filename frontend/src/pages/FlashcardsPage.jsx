import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Layers,
  RotateCw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { extractErrorMessage, flashcardsApi, notesApi } from "../services/api";

export default function FlashcardsPage() {
  const [topic, setTopic] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [numCards, setNumCards] = useState(8);
  const [notes, setNotes] = useState([]);

  const [cards, setCards] = useState([]);
  const [decks, setDecks] = useState([]);
  const [stats, setStats] = useState({ total: 0, known: 0, need_revision: 0 });
  const [selectedDeck, setSelectedDeck] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  const [currentIndex, setCurrentIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  const loadCards = async (deck = selectedDeck, status = statusFilter) => {
    setLoading(true);
    try {
      const res = await flashcardsApi.list({
        deck: deck !== "all" ? deck : undefined,
        status: status !== "all" ? status : undefined,
      });
      setCards(res.flashcards || []);
      setDecks(res.decks || []);
      setStats(res.stats || { total: 0, known: 0, need_revision: 0 });
      setCurrentIndex(0);
      setFlipped(false);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to load flashcards."));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCards();
    notesApi
      .list()
      .then((res) => setNotes((res.documents || []).filter((d) => !d.is_scanned)))
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!topic.trim() && !documentId) {
      setError("Enter a topic or select an uploaded PDF note.");
      return;
    }

    setError("");
    setGenerating(true);
    try {
      await flashcardsApi.generate({
        topic: topic.trim() || undefined,
        document_id: documentId || undefined,
        num_cards: Number(numCards),
      });
      setTopic("");
      setSelectedDeck("all");
      setStatusFilter("all");
      await loadCards("all", "all");
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to generate flashcards."));
    } finally {
      setGenerating(false);
    }
  };

  const currentCard = cards[currentIndex] || null;

  const handleStatusChange = async (newStatus) => {
    if (!currentCard) return;
    try {
      const res = await flashcardsApi.updateStatus(currentCard.id, newStatus);
      setCards((prev) =>
        prev.map((c) => (c.id === currentCard.id ? res.flashcard : c))
      );
      const refreshed = await flashcardsApi.list({
        deck: selectedDeck !== "all" ? selectedDeck : undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
      });
      setStats(refreshed.stats || stats);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to update flashcard status."));
    }
  };

  const handleDelete = async (cardId) => {
    try {
      await flashcardsApi.remove(cardId);
      await loadCards(selectedDeck, statusFilter);
    } catch (err) {
      setError(extractErrorMessage(err, "Failed to delete flashcard."));
    }
  };

  const handleNext = () => {
    if (cards.length === 0) return;
    setFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % cards.length);
  };

  const handlePrev = () => {
    if (cards.length === 0) return;
    setFlipped(false);
    setCurrentIndex((prev) => (prev - 1 + cards.length) % cards.length);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Layers size={18} /> Generate AI Flashcards
          </h2>
        </div>

        <form onSubmit={handleGenerate} className="grid-4" style={{ alignItems: "end" }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="fc-topic">
              Topic
            </label>
            <input
              id="fc-topic"
              type="text"
              className="input"
              placeholder="e.g., Computer Networks OSI Layers"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
            />
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="label" htmlFor="fc-doc">
              Or From Uploaded PDF
            </label>
            <select
              id="fc-doc"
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
            <label className="label" htmlFor="fc-count">
              Number of Cards
            </label>
            <select
              id="fc-count"
              className="select"
              value={numCards}
              onChange={(e) => setNumCards(Number(e.target.value))}
            >
              {[4, 6, 8, 12, 16].map((n) => (
                <option key={n} value={n}>
                  {n} cards
                </option>
              ))}
            </select>
          </div>

          <button type="submit" className="btn btn-primary" disabled={generating}>
            {generating ? (
              <>
                <span className="spinner" /> Generating...
              </>
            ) : (
              <>
                <Sparkles size={16} /> Create Flashcards
              </>
            )}
          </button>
        </form>
      </div>

      <div className="card">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
            marginBottom: 20,
          }}
        >
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <select
              aria-label="Filter by deck"
              className="select"
              style={{ width: 220 }}
              value={selectedDeck}
              onChange={(e) => {
                setSelectedDeck(e.target.value);
                loadCards(e.target.value, statusFilter);
              }}
            >
              <option value="all">All Decks ({stats.total})</option>
              {decks.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by revision status"
              className="select"
              style={{ width: 190 }}
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                loadCards(selectedDeck, e.target.value);
              }}
            >
              <option value="all">All Statuses</option>
              <option value="need_revision">Needs Revision ({stats.need_revision})</option>
              <option value="known">Known ({stats.known})</option>
            </select>
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <span className="badge badge-success">Known: {stats.known}</span>
            <span className="badge badge-medium">Need Revision: {stats.need_revision}</span>
          </div>
        </div>

        {loading ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: 20 }}>
            <span className="spinner" /> Loading flashcards...
          </div>
        ) : !currentCard ? (
          <div className="empty-state">
            <Layers size={32} style={{ margin: "0 auto", opacity: 0.45 }} />
            <p>No flashcards match this filter. Generate a deck above to begin revising!</p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ textAlign: "center", fontSize: 13, color: "var(--text-subtle)" }}>
              Card {currentIndex + 1} of {cards.length} &bull; Deck: <strong>{currentCard.deck}</strong>
            </div>

            <div className="flashcard-stage">
              <div
                className={`flashcard-inner ${flipped ? "flipped" : ""}`}
                onClick={() => setFlipped((prev) => !prev)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === " " || e.key === "Enter") {
                    e.preventDefault();
                    setFlipped((prev) => !prev);
                  }
                }}
              >
                <div className="flashcard-face">
                  <span className="badge badge-primary" style={{ marginBottom: 14 }}>
                    Question (Click to Flip)
                  </span>
                  <div style={{ fontSize: 20, fontWeight: 600 }}>{currentCard.question}</div>
                  {currentCard.hint && (
                    <div style={{ fontSize: 13, color: "var(--text-subtle)", marginTop: 14 }}>
                      Hint: {currentCard.hint}
                    </div>
                  )}
                </div>

                <div className="flashcard-face flashcard-back">
                  <span className="badge badge-success" style={{ marginBottom: 14 }}>
                    Answer
                  </span>
                  <div style={{ fontSize: 18, fontWeight: 500 }}>{currentCard.answer}</div>
                </div>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <button type="button" className="btn btn-secondary" onClick={handlePrev}>
                <ChevronLeft size={16} /> Previous
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setFlipped((prev) => !prev)}
              >
                <RotateCw size={15} /> Flip Card
              </button>

              <button
                type="button"
                className={`btn ${
                  currentCard.status === "known" ? "btn-success" : "btn-secondary"
                }`}
                onClick={() => handleStatusChange("known")}
              >
                <CheckCircle2 size={15} /> Mark Known
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleStatusChange("need_revision")}
              >
                Needs Revision
              </button>

              <button type="button" className="btn btn-secondary" onClick={handleNext}>
                Next <ChevronRight size={16} />
              </button>

              <button
                type="button"
                className="btn btn-danger"
                aria-label="Delete flashcard"
                onClick={() => handleDelete(currentCard.id)}
              >
                <Trash2 size={15} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
