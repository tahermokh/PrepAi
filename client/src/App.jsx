import { useEffect, useState } from "react";
import { NavLink, Route, Routes } from "react-router-dom";
import { api } from "./api.js";
import Dashboard from "./pages/Dashboard.jsx";
import Cvs from "./pages/Cvs.jsx";
import CvDetail from "./pages/CvDetail.jsx";
import Quizzes from "./pages/Quizzes.jsx";
import QuizPage from "./pages/QuizPage.jsx";

const links = [
  { to: "/", label: "Dashboard", end: true },
  { to: "/cvs", label: "My CVs" },
  { to: "/quizzes", label: "Quizzes" },
];

export default function App() {
  const [health, setHealth] = useState(null);
  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth({ ok: false }));
  }, []);

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <NavLink to="/" className="flex items-center gap-2 text-lg font-bold text-slate-900">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-600 text-sm text-white">AI</span>
            PrepAI
          </NavLink>
          <nav className="flex gap-1">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-1.5 text-sm font-medium ${isActive ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-slate-100"}`
                }
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
        </div>
        {health && !health.ok && (
          <div className="bg-red-600 px-4 py-1.5 text-center text-xs text-white">Cannot reach the API server. Is it running on port 3101?</div>
        )}
        {health?.ok && health.mock && (
          <div className="bg-amber-100 px-4 py-1.5 text-center text-xs text-amber-800">
            Mock mode: AI answers are fake. Set <code>AI_MOCK=false</code> and an API key in <code>server/.env</code> for real AI.
          </div>
        )}
        {health?.ok && !health.mock && !health.aiConfigured && (
          <div className="bg-amber-100 px-4 py-1.5 text-center text-xs text-amber-800">
            No AI key configured: set <code>ANTHROPIC_API_KEY</code> in <code>server/.env</code>.
          </div>
        )}
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/cvs" element={<Cvs />} />
          <Route path="/cvs/:id" element={<CvDetail />} />
          <Route path="/quizzes" element={<Quizzes />} />
          <Route path="/quizzes/:id" element={<QuizPage />} />
          <Route path="*" element={<p className="text-slate-500">Page not found.</p>} />
        </Routes>
      </main>
    </div>
  );
}
