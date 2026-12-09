import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import { Badge, Button, Card, ErrorBanner, PageTitle, Spinner, TYPE_LABELS, formatDate, scoreTone } from "../components/ui.jsx";

export default function CvDetail() {
  const { id } = useParams();
  const [cv, setCv] = useState(null);
  const [quizzes, setQuizzes] = useState([]);
  const [error, setError] = useState("");
  const [showText, setShowText] = useState(false);

  useEffect(() => {
    api.getCv(id).then(setCv).catch((e) => setError(e.message));
    api.listQuizzes(id).then(setQuizzes).catch(() => {});
  }, [id]);

  async function saveSkills(skills) {
    try {
      setCv(await api.updateCv(id, { skills }));
    } catch (e) {
      setError(e.message);
    }
  }

  if (error && !cv) return <ErrorBanner error={error} />;
  if (!cv) return <Spinner className="h-6 w-6 text-brand-600" />;

  return (
    <>
      <Link to="/cvs" className="mb-3 inline-block text-sm text-slate-500 hover:text-brand-600">
        ← All CVs
      </Link>
      <PageTitle title={cv.title} subtitle={`Analysed ${formatDate(cv.createdAt)}`} action={<Badge tone="brand">Level: {cv.level}</Badge>} />
      <ErrorBanner error={error} onClose={() => setError("")} />

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <Card>
            <h2 className="mb-2 font-semibold">AI summary</h2>
            <p className="text-sm leading-relaxed text-slate-700">{cv.summary}</p>
          </Card>

          <Card>
            <h2 className="mb-1 font-semibold">Detected skills</h2>
            <p className="mb-3 text-xs text-slate-500">Quizzes are built from these skills. Remove or add skills to adjust.</p>
            <SkillEditor skills={cv.skills} onSave={saveSkills} />
          </Card>

          <Card>
            <button onClick={() => setShowText((v) => !v)} className="text-sm font-medium text-brand-600">
              {showText ? "Hide" : "Show"} anonymized text sent to the AI
            </button>
            {showText && (
              <pre className="mt-3 max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                {cv.anonymizedText}
              </pre>
            )}
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <GenerateQuiz cvId={cv.id} />
          <Card>
            <h2 className="mb-3 font-semibold">Quizzes for this CV</h2>
            {quizzes.length === 0 ? (
              <p className="text-sm text-slate-500">No quiz yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {quizzes.map((q) => (
                  <li key={q.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                    <Link to={`/quizzes/${q.id}`} className="truncate hover:text-brand-600">
                      {q.title}
                    </Link>
                    {q.status === "completed" ? <Badge tone={scoreTone(q.score)}>{q.score}%</Badge> : <Badge>to do</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

function SkillEditor({ skills, onSave }) {
  const [input, setInput] = useState("");
  const add = (e) => {
    e.preventDefault();
    const s = input.trim();
    if (s && !skills.includes(s)) onSave([...skills, s]);
    setInput("");
  };
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {skills.map((s) => (
          <span key={s} className="inline-flex items-center gap-1 rounded-full bg-slate-100 py-0.5 pl-2.5 pr-1 text-xs font-medium text-slate-700">
            {s}
            {skills.length > 1 && (
              <button
                onClick={() => onSave(skills.filter((x) => x !== s))}
                className="grid h-4 w-4 place-items-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700"
                aria-label={`Remove ${s}`}
              >
                ×
              </button>
            )}
          </span>
        ))}
      </div>
      <form onSubmit={add} className="flex gap-2">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Add a skill…"
          className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:border-brand-500 focus:outline-none"
        />
        <Button type="submit" variant="secondary" className="py-1.5">
          Add
        </Button>
      </form>
    </>
  );
}

function GenerateQuiz({ cvId }) {
  const navigate = useNavigate();
  const [difficulty, setDifficulty] = useState("medium");
  const [count, setCount] = useState(5);
  const [types, setTypes] = useState(["single", "multiple", "text"]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const toggle = (t) => setTypes((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t]));

  async function generate() {
    setError("");
    setLoading(true);
    try {
      const quiz = await api.createQuiz({ cvId, difficulty, count, types });
      navigate(`/quizzes/${quiz.id}`);
    } catch (e) {
      setError(e.message);
      setLoading(false);
    }
  }

  return (
    <Card className="border-brand-100 bg-brand-50/40">
      <h2 className="mb-3 font-semibold">Generate a new quiz</h2>
      <ErrorBanner error={error} onClose={() => setError("")} />

      <p className="mb-1 text-sm font-medium text-slate-700">Difficulty</p>
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-lg bg-white p-1">
        {["easy", "medium", "hard"].map((d) => (
          <button
            key={d}
            onClick={() => setDifficulty(d)}
            className={`rounded-md py-1.5 text-sm capitalize ${difficulty === d ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}
          >
            {d}
          </button>
        ))}
      </div>

      <label className="mb-4 block text-sm">
        <span className="mb-1 flex justify-between font-medium text-slate-700">
          Number of questions <span className="text-brand-700">{count}</span>
        </span>
        <input type="range" min={3} max={15} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-full accent-brand-600" />
      </label>

      <p className="mb-1 text-sm font-medium text-slate-700">Question types</p>
      <div className="mb-5 space-y-1">
        {Object.entries(TYPE_LABELS).map(([t, label]) => (
          <label key={t} className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={types.includes(t)} onChange={() => toggle(t)} className="accent-brand-600" />
            {label}
          </label>
        ))}
      </div>

      <Button onClick={generate} loading={loading} disabled={!types.length} className="w-full">
        {loading ? "AI is writing your questions…" : "Generate quiz"}
      </Button>
    </Card>
  );
}
