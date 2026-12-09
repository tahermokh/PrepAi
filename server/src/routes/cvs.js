// CRUD for the CV entity.
import { Router } from "express";
import multer from "multer";
import { extractText, getDocumentProxy } from "unpdf";
import { db, rowToCv } from "../db.js";
import { anonymize } from "../anonymize.js";
import { analyzeCv } from "../ai/service.js";
import { badRequest, notFound } from "../errors.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ok = file.mimetype === "application/pdf" || file.mimetype === "text/plain";
    cb(ok ? null : badRequest("Only PDF or .txt files are accepted"), ok);
  },
});

export const cvsRouter = Router();

const SELECT_CV = `
  SELECT c.*, (SELECT COUNT(*) FROM quizzes q WHERE q.cv_id = c.id) AS quiz_count
  FROM cvs c`;

async function readUploadedText(file) {
  if (file.mimetype === "text/plain") return file.buffer.toString("utf8");
  try {
    const pdf = await getDocumentProxy(new Uint8Array(file.buffer));
    const { text } = await extractText(pdf, { mergePages: true });
    return text;
  } catch {
    throw badRequest("Could not read this PDF. Is it a scanned image? Try pasting the text instead.");
  }
}

// Create: upload (PDF/txt) or pasted text -> anonymize -> AI analysis -> save
cvsRouter.post("/", upload.single("file"), async (req, res) => {
  const { title, text, fullName } = req.body;
  const rawText = req.file ? await readUploadedText(req.file) : text || "";

  if (rawText.trim().length < 100) {
    throw badRequest("The CV text is too short (minimum 100 characters).");
  }

  const { text: anonymizedText, removed } = anonymize(rawText, fullName);
  const analysis = await analyzeCv(anonymizedText);

  const finalTitle = (title || "").trim() || req.file?.originalname?.replace(/\.\w+$/, "") || "My CV";
  const info = db
    .prepare(
      `INSERT INTO cvs (title, anonymized_text, summary, level, skills) VALUES (?, ?, ?, ?, ?)`,
    )
    .run(finalTitle, anonymizedText, analysis.summary, analysis.level, JSON.stringify(analysis.skills));

  const cv = rowToCv(db.prepare(`${SELECT_CV} WHERE c.id = ?`).get(info.lastInsertRowid));
  res.status(201).json({ ...cv, removedPersonalItems: removed });
});

// Read all
cvsRouter.get("/", (_req, res) => {
  const rows = db.prepare(`${SELECT_CV} ORDER BY c.created_at DESC, c.id DESC`).all();
  res.json(rows.map(rowToCv));
});

// Read one
cvsRouter.get("/:id", (req, res) => {
  const cv = rowToCv(db.prepare(`${SELECT_CV} WHERE c.id = ?`).get(req.params.id));
  if (!cv) throw notFound("CV");
  res.json(cv);
});

// Update (title and skills can be corrected by the student)
cvsRouter.patch("/:id", (req, res) => {
  const existing = db.prepare(`SELECT * FROM cvs WHERE id = ?`).get(req.params.id);
  if (!existing) throw notFound("CV");

  const title = req.body.title?.trim() || existing.title;
  let skills = JSON.parse(existing.skills);
  if (Array.isArray(req.body.skills)) {
    skills = [...new Set(req.body.skills.map((s) => String(s).trim()).filter(Boolean))].slice(0, 20);
    if (!skills.length) throw badRequest("A CV needs at least one skill.");
  }
  db.prepare(`UPDATE cvs SET title = ?, skills = ? WHERE id = ?`).run(title, JSON.stringify(skills), existing.id);
  res.json(rowToCv(db.prepare(`${SELECT_CV} WHERE c.id = ?`).get(existing.id)));
});

// Delete (its quizzes are deleted by ON DELETE CASCADE)
cvsRouter.delete("/:id", (req, res) => {
  const info = db.prepare(`DELETE FROM cvs WHERE id = ?`).run(req.params.id);
  if (!info.changes) throw notFound("CV");
  res.status(204).end();
});
