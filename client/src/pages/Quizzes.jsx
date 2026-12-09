import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api.js";
import { Badge, Button, Card, EmptyState, ErrorBanner, PageTitle, Spinner, formatDate, scoreTone } from "../components/ui.jsx";

export default function Quizzes() {
  const navigate = useNavigate();
  const [quizzes, setQuizzes] = useState(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");

  const load = () => api.listQuizzes().then(setQuizzes).catch((e) => setError(e.message));
  useEffect(() => {
    load();
  }, []);

  async function retake(q) {
    try {
      const copy = await api.retakeQuiz(q.id);
      navigate(`/quizzes/${copy.id}`);
    } catch (e) {
      setError(e.message);
    }
  }

  async function remove(q) {
    if (!confirm(`Delete "${q.title}"?`)) return;
    try {
      await api.deleteQuiz(q.id);
      load();
    } catch (e) {
      setError(e.message);
    }
  }

  const shown = (quizzes || []).filter((q) => filter === "all" || q.status === filter);

  return (
    <>
      <PageTitle
        title="Quizzes"
        subtitle="All your practice quizzes."
        action={
          <select value={filter} onChange={(e) => setFilter(e.target.value)} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
            <option value="all">All</option>
            <option value="pending">To do</option>
            <option value="completed">Completed</option>
          </select>
        }
      />
      <ErrorBanner error={error} onClose={() => setError("")} />

      {!quizzes ? (
        <Spinner className="h-6 w-6 text-brand-600" />
      ) : shown.length === 0 ? (
        <EmptyState>
          No quiz here. Generate one from a <Link to="/cvs" className="font-medium text-brand-600 underline">CV</Link>.
        </EmptyState>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Quiz</th>
                <th className="px-4 py-3">CV</th>
                <th className="px-4 py-3">Level</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {shown.map((q) => (
                <tr key={q.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <Link to={`/quizzes/${q.id}`} className="font-medium text-slate-900 hover:text-brand-600">
                      {q.title}
                    </Link>
                    <div className="text-xs text-slate-500">{q.questionCount} questions</div>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    <Link to={`/cvs/${q.cvId}`} className="hover:text-brand-600">
                      {q.cvTitle}
                    </Link>
                  </td>
                  <td className="px-4 py-3 capitalize text-slate-600">{q.difficulty}</td>
                  <td className="px-4 py-3">
                    {q.status === "completed" ? <Badge tone={scoreTone(q.score)}>{q.score}%</Badge> : <Badge>to do</Badge>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500">{formatDate(q.submittedAt || q.createdAt)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <div className="inline-flex gap-2">
                      {q.status === "completed" ? (
                        <Button variant="secondary" className="px-3 py-1" onClick={() => retake(q)}>
                          Retake
                        </Button>
                      ) : (
                        <Link to={`/quizzes/${q.id}`}>
                          <Button className="px-3 py-1">Start</Button>
                        </Link>
                      )}
                      <Button variant="danger" className="px-3 py-1" onClick={() => remove(q)}>
                        Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
