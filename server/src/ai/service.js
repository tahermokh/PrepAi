// The 3 AI features of the app. Each one: build prompt -> call Claude -> validate -> return.
import { callStructured, isMockMode } from "./client.js";
import { CvAnalysisSchema, QuizSchema, GradingSchema } from "./schemas.js";
import * as P from "./prompts.js";
import * as mock from "./mock.js";
import { AppError } from "../errors.js";

const MAX_CV_CHARS = 30_000;

/** 1) CV analysis: anonymized text -> { summary, level, skills } */
export async function analyzeCv(anonymizedText) {
  if (isMockMode()) return mock.analyzeCv(anonymizedText);
  const text = anonymizedText.slice(0, MAX_CV_CHARS);
  const result = await callStructured({
    system: P.CV_ANALYSIS_SYSTEM,
    user: P.cvAnalysisUser(text),
    schema: CvAnalysisSchema,
    effort: "low",
  });
  const skills = [...new Set(result.skills.map((s) => s.trim()).filter(Boolean))].slice(0, 15);
  if (skills.length === 0) {
    throw new AppError(422, "NO_SKILLS", "No technical skills were found in this CV.");
  }
  return { ...result, skills };
}

/** 2) Quiz generation: profile + settings -> { title, questions[] } */
export async function generateQuiz({ cv, difficulty, count, types }) {
  const raw = isMockMode()
    ? mock.generateQuiz({ cv, difficulty, count, types })
    : await callStructured({
        system: P.QUIZ_GENERATION_SYSTEM,
        user: P.quizGenerationUser({ ...cv, difficulty, count, types }),
        schema: QuizSchema,
        // Low effort keeps the demo cheap; raise to "medium" for better questions.
        effort: "low",
      });

  // Business validation: keep only well-formed questions of an allowed type.
  const questions = raw.questions
    .filter((q) => types.includes(q.type) && isValidQuestion(q))
    .slice(0, count)
    .map((q, i) => ({ id: `q${i + 1}`, ...normalize(q) }));

  if (questions.length < Math.ceil(count / 2)) {
    throw new AppError(502, "AI_INVALID_OUTPUT", "The AI generated invalid questions. Please try again.");
  }
  return { title: raw.title.trim() || "Practice quiz", questions };
}

function isValidQuestion(q) {
  if (!q.prompt.trim()) return false;
  if (q.type === "text") return q.expectedAnswer.trim().length > 0;
  const n = q.options.length;
  const inRange = q.correct.every((i) => i >= 0 && i < n);
  const unique = new Set(q.correct).size === q.correct.length;
  if (n < 3 || n > 6 || !inRange || !unique) return false;
  if (q.type === "single") return q.correct.length === 1;
  return q.correct.length >= 1 && q.correct.length < n; // multiple
}

function normalize(q) {
  if (q.type === "text") return { ...q, options: [], correct: [] };
  return { ...q, expectedAnswer: "", correct: [...q.correct].sort((a, b) => a - b) };
}

/** 3) Grading of open answers + overall feedback */
export async function gradeOpenAnswers({ textItems, choiceSummary }) {
  if (isMockMode()) return mock.gradeOpenAnswers({ textItems });
  const result = await callStructured({
    system: P.GRADING_SYSTEM,
    user: P.gradingUser({ textItems, choiceSummary }),
    schema: GradingSchema,
    effort: "low",
  });
  // Clamp scores and make sure every open question got a grade.
  const byId = new Map(result.grades.map((g) => [g.questionId, g]));
  const grades = textItems.map((q) => {
    const g = byId.get(q.id);
    return g
      ? { questionId: q.id, score: Math.max(0, Math.min(10, g.score)), feedback: g.feedback }
      : { questionId: q.id, score: 0, feedback: "Not graded." };
  });
  return { grades, overallFeedback: result.overallFeedback };
}
