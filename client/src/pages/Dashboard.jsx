import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../api.js";
import { Card, ErrorBanner, EmptyState, PageTitle, Spinner, Button } from "../components/ui.jsx";

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.stats().then(setStats).catch((e) => setError(e.message));
  }, []);

  if (error) return <ErrorBanner error={error} />;
  if (!stats) return <Spinner className="h-6 w-6 text-brand-600" />;

  return (
    <>
      <PageTitle title="Dashboard" subtitle="Your practice progress at a glance." />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatTile label="CVs analysed" value={stats.cvCount} />
        <StatTile label="Quizzes completed" value={`${stats.completedCount} / ${stats.quizCount}`} />
        <StatTile label="Average score" value={stats.averageScore == null ? "—" : `${stats.averageScore}%`} />
      </div>

      {stats.cvCount === 0 ? (
        <EmptyState>
          <p className="mb-4">Start by uploading your CV. The AI will read your skills and build quizzes for you.</p>
          <Link to="/cvs">
            <Button>Upload my CV</Button>
          </Link>
        </EmptyState>
      ) : stats.completedCount === 0 ? (
        <EmptyState>
          No completed quiz yet. Open a <Link to="/cvs" className="font-medium text-brand-600 underline">CV</Link> and generate your first quiz.
        </EmptyState>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <h2 className="mb-1 font-semibold">Score per quiz</h2>
            <p className="mb-4 text-xs text-slate-500">Last {Math.min(12, stats.history.length)} completed quizzes, in %</p>
            <ScoreHistory history={stats.history.slice(-12)} />
          </Card>
          <Card>
            <h2 className="mb-1 font-semibold">Skills to work on</h2>
            <p className="mb-4 text-xs text-slate-500">Average score per skill (weakest first)</p>
            <SkillBars skills={stats.skills.slice(0, 8)} />
          </Card>
        </div>
      )}
    </>
  );
}

function StatTile({ label, value }) {
  return (
    <Card>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-bold text-slate-900">{value}</p>
    </Card>
  );
}

// Vertical bars, one per quiz, 0–100 scale with a baseline.
function ScoreHistory({ history }) {
  return (
    <div>
      <div className="flex h-40 items-end gap-1.5 border-b border-slate-300">
        {history.map((h) => (
          <Link
            key={h.id}
            to={`/quizzes/${h.id}`}
            title={`${h.title}: ${h.score}%`}
            className="group relative flex h-full max-w-12 flex-1 items-end"
          >
            <div
              className="w-full rounded-t bg-brand-500 transition group-hover:bg-brand-700"
              style={{ height: `${Math.max(2, h.score)}%` }}
            />
            <span className="pointer-events-none absolute -top-6 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded bg-slate-800 px-1.5 py-0.5 text-xs text-white group-hover:block">
              {h.score}%
            </span>
          </Link>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-xs text-slate-400">
        <span>oldest</span>
        <span>latest</span>
      </div>
    </div>
  );
}

// Horizontal bars, one per skill.
function SkillBars({ skills }) {
  return (
    <ul className="space-y-3">
      {skills.map((s) => (
        <li key={s.skill} title={`${s.skill}: ${s.average}% over ${s.questions} question(s)`}>
          <div className="mb-1 flex justify-between text-sm">
            <span className="font-medium text-slate-700">{s.skill}</span>
            <span className="text-slate-500">{s.average}%</span>
          </div>
          <div className="h-2 rounded-full bg-slate-100">
            <div className="h-2 rounded-full bg-brand-500" style={{ width: `${Math.max(2, s.average)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
