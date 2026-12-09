import "dotenv/config";
import express from "express";
import cors from "cors";
import multer from "multer";
import { cvsRouter } from "./routes/cvs.js";
import { quizzesRouter, statsHandler } from "./routes/quizzes.js";
import { AppError } from "./errors.js";
import { MODEL, isMockMode } from "./ai/client.js";

const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5180" }));
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) =>
  res.json({ ok: true, model: MODEL, mock: isMockMode(), aiConfigured: Boolean(process.env.ANTHROPIC_API_KEY) }),
);
app.use("/api/cvs", cvsRouter);
app.use("/api/quizzes", quizzesRouter);
app.get("/api/stats", statsHandler);

app.use("/api", (_req, _res, next) => next(new AppError(404, "NOT_FOUND", "Route not found")));

// Central error handler: every error becomes { error: { code, message } }
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    const message = err.code === "LIMIT_FILE_SIZE" ? "File too large (max 5 MB)" : err.message;
    return res.status(400).json({ error: { code: "UPLOAD_ERROR", message } });
  }
  if (err instanceof AppError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message } });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ error: { code: "BAD_JSON", message: "Invalid JSON body" } });
  }
  console.error(err);
  res.status(500).json({ error: { code: "INTERNAL", message: "Internal server error" } });
});

const port = Number(process.env.API_PORT || 3101);
app.listen(port, () => {
  console.log(`PrepAI API on http://localhost:${port}  (model: ${MODEL}${isMockMode() ? ", MOCK MODE" : ""})`);
});
