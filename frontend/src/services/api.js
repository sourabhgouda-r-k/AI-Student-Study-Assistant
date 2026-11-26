import axios from "axios";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:5000/api";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
});

export function extractErrorMessage(error, fallback = "Something went wrong.") {
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }
  if (error?.code === "ERR_NETWORK") {
    return "Cannot reach the Flask backend at http://127.0.0.1:5000. Make sure it is running.";
  }
  return error?.message || fallback;
}

export const healthApi = {
  getBackendHealth: () => apiClient.get("/health").then((r) => r.data),
  getDbHealth: () => apiClient.get("/db-health").then((r) => r.data),
};

export const dashboardApi = {
  getOverview: () => apiClient.get("/dashboard").then((r) => r.data),
};

export const profileApi = {
  getProfile: () => apiClient.get("/profile").then((r) => r.data),
  updateProfile: (payload) => apiClient.put("/profile", payload).then((r) => r.data),
};

export const chatApi = {
  sendMessage: (payload) => apiClient.post("/chat", payload).then((r) => r.data),
  getHistory: (sessionId) =>
    apiClient
      .get("/chat/history", { params: sessionId ? { session_id: sessionId } : {} })
      .then((r) => r.data),
  clearHistory: (sessionId) =>
    apiClient
      .delete("/chat/history", { params: sessionId ? { session_id: sessionId } : {} })
      .then((r) => r.data),
};

export const notesApi = {
  upload: (formData) =>
    apiClient
      .post("/notes/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      .then((r) => r.data),
  list: () => apiClient.get("/notes").then((r) => r.data),
  getDetail: (documentId) => apiClient.get(`/notes/${documentId}`).then((r) => r.data),
  remove: (documentId) => apiClient.delete(`/notes/${documentId}`).then((r) => r.data),
  summarize: (documentId, forceRefresh = false) =>
    apiClient
      .post(`/notes/${documentId}/summarize`, { force_refresh: forceRefresh })
      .then((r) => r.data),
  ask: (documentId, question) =>
    apiClient.post(`/notes/${documentId}/ask`, { question }).then((r) => r.data),
};

export const quizApi = {
  generate: (payload) => apiClient.post("/quiz/generate", payload).then((r) => r.data),
  getQuiz: (quizId) => apiClient.get(`/quiz/${quizId}`).then((r) => r.data),
  submit: (payload) => apiClient.post("/quiz/submit", payload).then((r) => r.data),
  history: () => apiClient.get("/quiz/history").then((r) => r.data),
};

export const flashcardsApi = {
  generate: (payload) =>
    apiClient.post("/flashcards/generate", payload).then((r) => r.data),
  list: (params) => apiClient.get("/flashcards", { params }).then((r) => r.data),
  updateStatus: (flashcardId, status) =>
    apiClient.patch(`/flashcards/${flashcardId}`, { status }).then((r) => r.data),
  remove: (flashcardId) =>
    apiClient.delete(`/flashcards/${flashcardId}`).then((r) => r.data),
};

export const plannerApi = {
  list: () => apiClient.get("/planner").then((r) => r.data),
  create: (payload) => apiClient.post("/planner", payload).then((r) => r.data),
  update: (taskId, payload) =>
    apiClient.put(`/planner/${taskId}`, payload).then((r) => r.data),
  remove: (taskId) => apiClient.delete(`/planner/${taskId}`).then((r) => r.data),
};

export default apiClient;
