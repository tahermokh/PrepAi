import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../api.js";
import { Badge, Button, Card, ErrorBanner, PageTitle, Spinner, TYPE_LABELS, scoreTone } from "../components/ui.jsx";

export default function QuizPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [quiz, setQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setQuiz(null);
    setAnswers({});
    api.getQuiz(id).then(setQuiz).catch((e) => setError(e.message));
  }, [id]);

  if (error && !quiz) return <ErrorBanner error={error} />;
  if (!quiz) return <Spinner className="h-6 w-6 text-brand-600" />;

  const done = quiz.status === "completed";
  const answeredCount = quiz.questions.filter((q) => {
    const a = answers[q.id];
    return Array.isArray(a) ? a.length > 0 : Boolean(a?.trim());
  }).length;

  async function submit() {
    if (answeredCount < quiz.questions.length && !confirm("Some questions are not answered. Submit anyway?")) return;
    setError("");
    setSubmitting(true);
    try {
      setQuiz(await api.submitQuiz(quiz.id, answers));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function retake() {
    try {
      const copy = await api.retakeQuiz(quiz.id);
      navigate(`/quizzes/${copy.id}`);
    } catch (e) {
      setError(e.message);
    }
  }

  const resultOf = (qid) => quiz.results?.find((r) => r.questionId === qid);

  return (
    <>
      <Link to={`/cvs/${quiz.cvId}`} className="mb-3 inline-block text-sm text-slate-500 hover:text-brand-600">
        ← {quiz.cvTitle}
      </Link>
      <PageTitle
        title={quiz.title}
        subtitle={`${quiz.questions.length} questions · ${quiz.difficulty}`}
        action={done && <Button variant="secondary" onClick={retake}>Retake this quiz</Button>}
      />
      <ErrorBanner error={error} onClose={() => setError("")} />

      {done && (
        <Card className="mb-6">
          <div className="flex flex-wrap items-center gap-6">
            <div className="text-center">
              <p className="text-4xl font-bold text-slate-900">{quiz.score}%</p>
              <Badge tone={scoreTone(quiz.score)}>{quiz.score >= 70 ? "Great" : quiz.score >= 40 ? "Keep going" : "Needs practice"}</Badge>
            </div>
            <div className="min-w-60 flex-1">
              <h2 className="mb-1 font-semibold">AI coach feedback</h2>
              <p className="text-sm leading-relaxed text-slate-700">{quiz.feedback}</p>
            </div>
          </div>
        </Card>
      )}

      <ol className="space-y-4">
        {quiz.questions.map((q, i) => (
          <QuestionCard
            key={q.id}
            index={i}
            question={q}
            value={done ? quiz.answers?.[q.id] : answers[q.id]}
            onChange={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))}
            result={done ? resultOf(q.id) : null}
            readOnly={done}
          />
        ))}
      </ol>

      {!done && (
        <div className="sticky bottom-0 mt-6 flex items-center justify-between gap-4 border-t border-slate-200 bg-slate-50/95 py-4 backdrop-blur">
          <span className="text-sm text-slate-500">
            {answeredCount} / {quiz.questions.length} answered
          </span>
          <Button onClick={submit} loading={submitting}>
            {submitting ? "AI is grading…" : "Submit answers"}
          </Button>
        </div>
      )}
    </>
  );
}

function QuestionCard({ index, question: q, value, onChange, result, readOnly }) {
  const selected = Array.isArray(value) ? value.map(Number) : [];

  function pick(i) {
    if (readOnly) return;
    if (q.type === "single") onChange([i]);
    else onChange(selected.includes(i) ? selected.filter((x) => x !== i) : [...selected, i]);
  }

  const border = result ? (result.correct ? "border-emerald-300" : result.score > 0 ? "border-amber-300" : "border-red-300") : "";

  return (
    <li>
      <Card className={border}>
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-400">Q{index + 1}</span>
          <Badge tone="brand">{TYPE_LABELS[q.type]}</Badge>
          <Badge>{q.skill}</Badge>
          {result && <span className="ml-auto font-semibold text-slate-700">{result.score} / 10</span>}
        </div>
        <p className="mb-4 whitespace-pre-wrap font-medium text-slate-900">{q.prompt}</p>
        {q.type === "multiple" && !readOnly && <p className="-mt-2 mb-3 text-xs text-slate-500">Select all correct answers.</p>}

        {q.type === "text" ? (
          <textarea
            value={value || ""}
            onChange={(e) => onChange(e.target.value)}
            readOnly={readOnly}
            rows={4}
            maxLength={3000}
            placeholder="Write your answer…"
            className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-brand-500 focus:outline-none read-only:bg-slate-50"
          />
        ) : (
          <div className="space-y-2">
            {q.options.map((opt, i) => {
              const isSel = selected.includes(i);
              const isCorrect = readOnly && q.correct?.includes(i);
              let style = isSel ? "border-brand-500 bg-brand-50" : "border-slate-200 hover:bg-slate-50";
              if (readOnly) {
                style = isCorrect ? "border-emerald-400 bg-emerald-50" : isSel ? "border-red-300 bg-red-50" : "border-slate-200";
              }
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => pick(i)}
                  className={`flex w-full items-start gap-3 rounded-lg border px-3 py-2 text-left text-sm transition ${style} ${readOnly ? "cursor-default" : ""}`}
                >
                  <span
                    className={`mt-0.5 grid h-4 w-4 shrink-0 place-items-center border ${q.type === "single" ? "rounded-full" : "rounded"} ${isSel ? "border-brand-600 bg-brand-600 text-white" : "border-slate-400"}`}
                  >
                    {isSel && <span className="text-[10px] leading-none">✓</span>}
                  </span>
                  <span className="flex-1">{opt}</span>
                  {readOnly && isCorrect && <span className="text-xs font-semibold text-emerald-700">correct</span>}
                </button>
              );
            })}
          </div>
        )}

        {readOnly && (
          <div className="mt-4 space-y-2 rounded-lg bg-slate-50 p-3 text-sm">
            {result?.feedback && (
              <p>
                <span className="font-semibold">AI feedback: </span>
                {result.feedback}
              </p>
            )}
            {q.expectedAnswer && (
              <p>
                <span className="font-semibold">Expected key points: </span>
                {q.expectedAnswer}
              </p>
            )}
            <p className="text-slate-600">
              <span className="font-semibold text-slate-700">Explanation: </span>
              {q.explanation}
            </p>
          </div>
        )}
      </Card>
    </li>
  );
}
