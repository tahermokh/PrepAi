import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { Badge, Button, Card, EmptyState, ErrorBanner, PageTitle, Spinner, formatDate } from "../components/ui.jsx";

export default function Cvs() {
  const [cvs, setCvs] = useState(null);
  const [error, setError] = useState("");

  const load = () => api.listCvs().then(setCvs).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  async function remove(cv) {
    if (!confirm(`Delete "${cv.title}" and its ${cv.quizCount} quiz(zes)?`)) return;
    try {
      await api.deleteCv(cv.id);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <>
      <PageTitle title="My CVs" subtitle="Upload a CV: personal data is removed, then the AI extracts your skills." />
      <ErrorBanner error={error} onClose={() => setError("")} />
      <UploadForm onCreated={load} />

      <h2 className="mb-3 mt-8 font-semibold">Saved CVs</h2>
      {!cvs ? (
        <Spinner className="h-6 w-6 text-brand-600" />
      ) : cvs.length === 0 ? (
        <EmptyState>No CV yet. Upload one above.</EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {cvs.map((cv) => (
            <Card key={cv.id} className="flex flex-col">
              <div className="mb-2 flex items-start justify-between gap-2">
                <Link to={`/cvs/${cv.id}`} className="font-semibold text-slate-900 hover:text-brand-600">
                  {cv.title}
                </Link>
                <Badge tone="brand">{cv.level}</Badge>
              </div>
              <p className="mb-3 line-clamp-3 text-sm text-slate-600">{cv.summary}</p>
              <div className="mb-4 flex flex-wrap gap-1.5">
                {cv.skills.slice(0, 8).map((s) => (
                  <Badge key={s}>{s}</Badge>
                ))}
                {cv.skills.length > 8 && <Badge>+{cv.skills.length - 8}</Badge>}
              </div>
              <div className="mt-auto flex items-center justify-between text-xs text-slate-500">
                <span>
                  {formatDate(cv.createdAt)} · {cv.quizCount} quiz(zes)
                </span>
                <div className="flex gap-2">
                  <Link to={`/cvs/${cv.id}`}>
                    <Button variant="secondary" className="px-3 py-1">Open</Button>
                  </Link>
                  <Button variant="danger" className="px-3 py-1" onClick={() => remove(cv)}>
                    Delete
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}

function UploadForm({ onCreated }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState("file");
  const [file, setFile] = useState(null);
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    setError("");
    const form = new FormData();
    if (mode === "file") {
      if (!file) return setError("Choose a PDF or .txt file.");
      form.append("file", file);
    } else {
      form.append("text", text);
    }
    form.append("title", title);
    form.append("fullName", fullName);

    setLoading(true);
    try {
      const cv = await api.createCv(form);
      onCreated?.();
      navigate(`/cvs/${cv.id}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  const tab = (m, label) => (
    <button
      type="button"
      onClick={() => setMode(m)}
      className={`rounded-lg px-3 py-1.5 text-sm font-medium ${mode === m ? "bg-brand-50 text-brand-700" : "text-slate-500 hover:bg-slate-100"}`}
    >
      {label}
    </button>
  );

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4">
        <div className="flex gap-1">
          {tab("file", "Upload file")}
          {tab("text", "Paste text")}
        </div>
        <ErrorBanner error={error} onClose={() => setError("")} />

        {mode === "file" ? (
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-slate-300 px-4 py-8 text-sm text-slate-500 hover:border-brand-500">
            <input type="file" accept=".pdf,.txt,application/pdf,text/plain" className="hidden" onChange={(e) => setFile(e.target.files[0] || null)} />
            {file ? <span className="font-medium text-slate-800">{file.name}</span> : <span>Click to choose a PDF or .txt file (max 5 MB)</span>}
          </label>
        ) : (
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={8}
            placeholder="Paste the content of your CV here…"
            className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-brand-500 focus:outline-none"
          />
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title (optional)" value={title} onChange={setTitle} placeholder="e.g. My CV – 2026" />
          <Field
            label="Your full name (optional)"
            value={fullName}
            onChange={setFullName}
            placeholder="Removed from the text, never sent to the AI"
          />
        </div>

        <Button type="submit" loading={loading}>
          {loading ? "Analysing with AI…" : "Analyse CV"}
        </Button>
      </form>
    </Card>
  );
}

function Field({ label, value, onChange, placeholder }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-brand-500 focus:outline-none"
      />
    </label>
  );
}
