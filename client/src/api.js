// Small fetch wrapper: throws an Error with the server's message on failure.
async function request(path, { method = "GET", body, form } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: form ?? (body ? JSON.stringify(body) : undefined),
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(data?.error?.message || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => request("/health"),
  stats: () => request("/stats"),

  listCvs: () => request("/cvs"),
  getCv: (id) => request(`/cvs/${id}`),
  createCv: (formData) => request("/cvs", { method: "POST", form: formData }),
  updateCv: (id, body) => request(`/cvs/${id}`, { method: "PATCH", body }),
  deleteCv: (id) => request(`/cvs/${id}`, { method: "DELETE" }),

  listQuizzes: (cvId) => request(cvId ? `/quizzes?cvId=${cvId}` : "/quizzes"),
  getQuiz: (id) => request(`/quizzes/${id}`),
  createQuiz: (body) => request("/quizzes", { method: "POST", body }),
  submitQuiz: (id, answers) => request(`/quizzes/${id}/submit`, { method: "POST", body: { answers } }),
  retakeQuiz: (id) => request(`/quizzes/${id}/retake`, { method: "POST" }),
  deleteQuiz: (id) => request(`/quizzes/${id}`, { method: "DELETE" }),
};
