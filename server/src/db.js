// SQLite database — 2 entities: cvs and quizzes (1 CV -> many quizzes).
import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const dbFile = process.env.DB_FILE || "./data/prepai.db";
fs.mkdirSync(path.dirname(dbFile), { recursive: true });

export const db = new Database(dbFile);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS cvs (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    title          TEXT    NOT NULL,
    anonymized_text TEXT   NOT NULL,
    summary        TEXT    NOT NULL,
    level          TEXT    NOT NULL,   -- junior | intermediate | senior
    skills         TEXT    NOT NULL,   -- JSON array of strings
    created_at     TEXT    NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS quizzes (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    cv_id       INTEGER NOT NULL REFERENCES cvs(id) ON DELETE CASCADE,
    title       TEXT    NOT NULL,
    difficulty  TEXT    NOT NULL,      -- easy | medium | hard
    questions   TEXT    NOT NULL,      -- JSON array of questions
    answers     TEXT,                  -- JSON object {questionId: answer}, null until submitted
    results     TEXT,                  -- JSON array of per-question results
    score       REAL,                  -- 0..100, null until submitted
    feedback    TEXT,                  -- AI overall feedback
    status      TEXT    NOT NULL DEFAULT 'pending',  -- pending | completed
    created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
    submitted_at TEXT
  );
`);

const parse = (s) => (s == null ? null : JSON.parse(s));

export function rowToCv(row) {
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    anonymizedText: row.anonymized_text,
    summary: row.summary,
    level: row.level,
    skills: parse(row.skills),
    createdAt: row.created_at,
    quizCount: row.quiz_count,
  };
}

export function rowToQuiz(row) {
  if (!row) return null;
  return {
    id: row.id,
    cvId: row.cv_id,
    cvTitle: row.cv_title,
    title: row.title,
    difficulty: row.difficulty,
    questions: parse(row.questions),
    answers: parse(row.answers),
    results: parse(row.results),
    score: row.score,
    feedback: row.feedback,
    status: row.status,
    createdAt: row.created_at,
    submittedAt: row.submitted_at,
  };
}
