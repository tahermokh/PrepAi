// Zod schemas: the exact JSON shape we require from the LLM.
// They are used twice: (1) sent to the API as structured-output format,
// (2) re-checked on our side before anything is saved or shown.
import { z } from "zod";

export const CvAnalysisSchema = z.object({
  summary: z.string().describe("3-sentence professional summary, no personal data"),
  level: z.enum(["junior", "intermediate", "senior"]),
  skills: z.array(z.string()).describe("5 to 15 concrete technical skills found in the CV"),
});

export const QuestionSchema = z.object({
  type: z.enum(["single", "multiple", "text"]),
  skill: z.string().describe("The CV skill this question tests"),
  prompt: z.string(),
  options: z.array(z.string()).describe("Exactly 4 options for single/multiple, empty for text"),
  correct: z.array(z.number().int()).describe("0-based indices of correct options; empty for text"),
  expectedAnswer: z.string().describe("Key points of a good answer for text; empty otherwise"),
  explanation: z.string().describe("Short explanation shown after the quiz"),
});

export const QuizSchema = z.object({
  title: z.string(),
  questions: z.array(QuestionSchema),
});

export const GradingSchema = z.object({
  grades: z.array(
    z.object({
      questionId: z.string(),
      score: z.number().describe("0 to 10"),
      feedback: z.string(),
    }),
  ),
  overallFeedback: z.string().describe("Strengths, weaknesses and what to study next"),
});
