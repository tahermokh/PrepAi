// CRUD for the Quiz entity + submit / retake + stats.
import { Router } from "express";
import { db, rowToCv, rowToQuiz } from "../db.js";
import { generateQuiz, gradeOpenAnswers } from "../ai/service.js";
import { gradeChoice, computeFinalScore } from "../grading.js";
import { badRequest, notFound, AppError } from "../errors.js";

export const quizzesRouter = Router();

const DIFFICULTIES = ["easy", "medium", "hard"];
const TYPES = ["single", "multiple", "text"];

const SELECT_QUIZ = `SELECT q.*, c.title AS cv_title FROM quizzes q JOIN cvs c ON c.id = q.cv_id`;

function getQuiz(id) {
  const quiz = rowToQuiz(db.prepare(`${SELECT_QUIZ} WHERE q.id = ?`).get(id));
  if (!quiz) throw notFound("Quiz");
  return quiz;
}

// While a quiz is not submitted, never send the answers to the browser.
function publicView(quiz) {
  if (quiz.status === "completed") return quiz;
  return {
    ...quiz,
    questions: quiz.questions.map(({ correct, expectedAnswer, explanation, ...q }) => q),
  };
}

// Create: generate a quiz for a CV with the AI
quizzesRouter.post("/", async (req, res) => {
  const { cvId, difficulty = "medium" } = req.body;
  const count = Number(req.body.count ?? 5);
  const types = Array.isArray(req.body.types) ? req.body.types.filter((t) => TYPES.includes(t)) : TYPES;

  if (!DIFFICULTIES.includes(difficulty)) throw badRequest("difficulty must be easy, medium or hard");
  if (!Number.isInteger(count) || count < 3 || count > 15) throw badRequest("count must be between 3 and 15");
  if (!types.length) throw badRequest("choose at least one question type");

  const cv = rowToCv(db.prepare(`SELECT * FROM cvs WHERE id = ?`).get(cvId));
  if (!cv) throw notFound("CV");

  const { title, questions } = await generateQuiz({ cv, difficulty, count, types });

  const info = db
    .prepare(`INSERT INTO quizzes (cv_id, title, difficulty, questions) VALUES (?, ?, ?, ?)`)
    .run(cv.id, title, difficulty, JSON.stringify(questions));
  res.status(201).json(publicView(getQuiz(info.lastInsertRowid)));
});

// Read all (optionally filtered by CV) — light version without questions
quizzesRouter.get("/", (req, res) => {
  const rows = req.query.cvId
    ? db.prepare(`${SELECT_QUIZ} WHERE q.cv_id = ? ORDER BY q.id DESC`).all(req.query.cvId)
    : db.prepare(`${SELECT_QUIZ} ORDER BY q.id DESC`).all();
  res.json(
    rows.map(rowToQuiz).map(({ questions, answers, results, ...q }) => ({
      ...q,
      questionCount: questions.length,
    })),
  );
});

// Read one
quizzesRouter.get("/:id", (req, res) => {
  res.json(publicView(getQuiz(req.params.id)));
});

// Submit answers: choice questions graded in code, open questions graded by the AI
quizzesRouter.post("/:id/submit", async (req, res) => {
  const quiz = getQuiz(req.params.id);
  if (quiz.status === "completed") throw new AppError(409, "ALREADY_SUBMITTED", "This quiz was already submitted.");

  const answers = req.body.answers && typeof req.body.answers === "object" ? req.body.answers : {};

  const results = [];
  const textItems = [];
  for (const q of quiz.questions) {
    if (q.type === "text") {
      const answer = String(answers[q.id] ?? "").slice(0, 3000);
      textItems.push({ ...q, answer });
    } else {
      const { score, correct } = gradeChoice(q, answers[q.id]);
      results.push({ questionId: q.id, score, correct, feedback: null });
    }
  }

  const choiceSummary = results
    .map((r) => {
      const q = quiz.questions.find((x) => x.id === r.questionId);
      return `- [${q.skill}] ${r.correct ? "correct" : "wrong"} (${r.score}/10): ${q.prompt}`;
    })
    .join("\n");

  const { grades, overallFeedback } = await gradeOpenAnswers({ textItems, choiceSummary });
  for (const g of grades) {
    results.push({ questionId: g.questionId, score: g.score, correct: g.score >= 7, feedback: g.feedback });
  }

  // keep the original question order
  const order = new Map(quiz.questions.map((q, i) => [q.id, i]));
  results.sort((a, b) => order.get(a.questionId) - order.get(b.questionId));

  const score = computeFinalScore(results);
  db.prepare(
    `UPDATE quizzes SET answers = ?, results = ?, score = ?, feedback = ?, status = 'completed',
     submitted_at = datetime('now') WHERE id = ?`,
  ).run(JSON.stringify(answers), JSON.stringify(results), score, overallFeedback, quiz.id);

  res.json(getQuiz(quiz.id));
});

// Retake: new attempt with the same questions (no AI call)
quizzesRouter.post("/:id/retake", (req, res) => {
  const quiz = getQuiz(req.params.id);
  const title = quiz.title.replace(/ \(retake.*\)$/, "") + " (retake)";
  const info = db
    .prepare(`INSERT INTO quizzes (cv_id, title, difficulty, questions) VALUES (?, ?, ?, ?)`)
    .run(quiz.cvId, title, quiz.difficulty, JSON.stringify(quiz.questions));
  res.status(201).json(publicView(getQuiz(info.lastInsertRowid)));
});

// Update the title
quizzesRouter.patch("/:id", (req, res) => {
  const quiz = getQuiz(req.params.id);
  const title = String(req.body.title ?? "").trim();
  if (!title) throw badRequest("title is required");
  db.prepare(`UPDATE quizzes SET title = ? WHERE id = ?`).run(title, quiz.id);
  res.json(publicView(getQuiz(quiz.id)));
});

// Delete
quizzesRouter.delete("/:id", (req, res) => {
  const info = db.prepare(`DELETE FROM quizzes WHERE id = ?`).run(req.params.id);
  if (!info.changes) throw notFound("Quiz");
  res.status(204).end();
});

// Dashboard stats: totals, average, score history, accuracy per skill
export function statsHandler(_req, res) {
  const completed = db
    .prepare(`${SELECT_QUIZ} WHERE q.status = 'completed' ORDER BY q.submitted_at ASC, q.id ASC`)
    .all()
    .map(rowToQuiz);

  const perSkill = new Map();
  for (const quiz of completed) {
    for (const r of quiz.results) {
      const q = quiz.questions.find((x) => x.id === r.questionId);
      if (!q) continue;
      const s = perSkill.get(q.skill) ?? { skill: q.skill, total: 0, count: 0 };
      s.total += r.score;
      s.count += 1;
      perSkill.set(q.skill, s);
    }
  }

  res.json({
    cvCount: db.prepare(`SELECT COUNT(*) AS n FROM cvs`).get().n,
    quizCount: db.prepare(`SELECT COUNT(*) AS n FROM quizzes`).get().n,
    completedCount: completed.length,
    averageScore: completed.length
      ? Math.round((completed.reduce((s, q) => s + q.score, 0) / completed.length) * 10) / 10
      : null,
    history: completed.map((q) => ({ id: q.id, title: q.title, score: q.score, date: q.submittedAt })),
    skills: [...perSkill.values()]
      .map((s) => ({ skill: s.skill, average: Math.round((s.total / s.count) * 10), questions: s.count }))
      .sort((a, b) => a.average - b.average),
  });
}
