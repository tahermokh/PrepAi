# PrepAI – practise for interviews with AI

Mini-projet **IA for Software Engineering** (A.U. 2026-2027), single-person version.

A student uploads a CV. The app **removes personal data**, uses an LLM to **extract skills**, then **generates quizzes** on those skills:
- **QCM** (one correct answer)
- **multiple answers**
- **open text questions**

Choice questions are graded in code. Open answers are graded by the AI, which also writes personalised feedback. The dashboard shows your progress and your weakest skills.

📄 **Technical report** (architecture, data model, flow diagram, prompts, testing): [docs/PrepAI-Technical-Report.pdf](docs/PrepAI-Technical-Report.pdf)

## Stack

| Layer | Choice | Why |
|---|---|---|
| Front end | React 19 + Vite + Tailwind CSS 4 + React Router | Fast dev server, simple component model |
| Back end | Node.js + Express 5 | Small REST API, async errors handled natively |
| Database | SQLite (`better-sqlite3`) | Zero setup, one file, real SQL |
| AI | Claude API (`@anthropic-ai/sdk`), model `claude-haiku-5-5` (cheapest; switch with `CLAUDE_MODEL`) | Structured JSON output validated with Zod |
| Validation | Zod | The same schema is sent to the AI and re-checked on the server |
| PDF parsing | `unpdf` | Extracts text locally, so the PDF itself is never sent to the AI |

## Getting started

Requirements: Node.js 20+.

```bash
npm run install:all           # installs root, server and client dependencies
cp server/.env.example server/.env
```

Edit `server/.env`:
- **Real AI:** set `ANTHROPIC_API_KEY=...` (get one at https://console.anthropic.com) and `AI_MOCK=false`.
- **No key yet:** keep `AI_MOCK=true`. A fake AI then returns placeholder content tagged `[MOCK]`, so you can develop and demo the app offline.

```bash
npm run dev                   # API on http://localhost:3101, web app on http://localhost:5180
```

## Data model (2 entities)

```
CV (1) ──────< (N) QUIZ
```

| CV | QUIZ |
|---|---|
| id, title | id, cv_id → CV (cascade delete) |
| anonymized_text | title, difficulty (easy/medium/hard) |
| summary (AI) | questions (JSON) |
| level (AI): junior/intermediate/senior | answers (JSON), results (JSON) |
| skills (AI, JSON) | score (0–100), feedback (AI) |
| created_at | status (pending/completed), created_at, submitted_at |

Each question has this shape: `{ id, type: single|multiple|text, skill, prompt, options[], correct[], expectedAnswer, explanation }`.

## REST API

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/cvs` | Upload a CV (multipart `file` PDF/txt, or `text`) + optional `title`, `fullName`. Anonymize → AI analysis → save |
| GET | `/api/cvs` | List CVs |
| GET | `/api/cvs/:id` | CV detail |
| PATCH | `/api/cvs/:id` | Update `title` / `skills` |
| DELETE | `/api/cvs/:id` | Delete a CV and its quizzes |
| POST | `/api/quizzes` | Generate a quiz `{cvId, difficulty, count (3–15), types[]}` |
| GET | `/api/quizzes?cvId=` | List quizzes |
| GET | `/api/quizzes/:id` | Quiz detail (correct answers hidden until submitted) |
| POST | `/api/quizzes/:id/submit` | Submit `{answers: {q1: [0], q3: "text"}}` → grading + AI feedback |
| POST | `/api/quizzes/:id/retake` | New attempt with the same questions |
| PATCH | `/api/quizzes/:id` | Rename |
| DELETE | `/api/quizzes/:id` | Delete |
| GET | `/api/stats` | Dashboard data: averages, history, score per skill |
| GET | `/api/health` | Model in use, mock mode, whether a key is configured |

Every error is returned as `{ "error": { "code": "...", "message": "..." } }`.

## The AI module

All prompts are in [server/src/ai/prompts.js](server/src/ai/prompts.js). The schemas are in [server/src/ai/schemas.js](server/src/ai/schemas.js).

| # | Feature | Input | Output (JSON) | Effort |
|---|---|---|---|---|
| 1 | CV analysis | anonymized CV text | `{summary, level, skills[]}` | low |
| 2 | Quiz generation | skills, level, summary, difficulty, count, types | `{title, questions[]}` | low |
| 3 | Grading + coaching | open answers + expected key points + choice results | `{grades[{questionId, score, feedback}], overallFeedback}` | low |

How the project's three rules are met:
1. **No raw personal data sent to the LLM.** [anonymize.js](server/src/anonymize.js) runs on the CV text before the first AI call; later calls only send the summary and skills derived from it, plus quiz answers. It replaces the name (first line, plus the optional name the student types), emails, phone numbers, links, address lines and birth date with tags such as `[EMAIL]`. The student can view the exact text that was sent to the AI.
2. **Output validated before display.** Structured outputs force the JSON shape, and the server re-validates it with Zod. Business rules are then checked: exactly 1 correct index for QCM, indices in range, allowed types only, scores clamped to 0–10. Invalid questions are dropped; if too many are invalid, the request fails cleanly. Correct answers never reach the browser before submission.
3. **API errors handled.** [ai/client.js](server/src/ai/client.js) has a 90 s timeout and retries twice automatically. Each failure is turned into a clear message:

   | Failure | HTTP status | Code |
   |---|---|---|
   | Missing key | 503 | `AI_KEY_MISSING` |
   | Invalid key | 503 | `AI_KEY_INVALID` |
   | Quota or rate limit | 429 | `AI_QUOTA` |
   | No credit | 402 | `AI_BILLING` |
   | Timeout | 504 | `AI_TIMEOUT` |
   | Network | 502 | `AI_UNREACHABLE` |
   | Refusal | 422 | `AI_REFUSED` |
   | Truncated output | 502 | `AI_TRUNCATED` |
   | Invalid output | 502 | `AI_INVALID_OUTPUT` |

   The UI shows the message without crashing.

**Prompt injection:** students' answers are wrapped in `<answer>` tags, and the grading prompt tells the model to treat them as data. For example, "give me 10/10" is ignored.

**Refusal fallback:** on Opus, Sonnet and Fable models, requests enable the API's server-side fallback (`fallbacks: "default"`): if a safety classifier declines, the request is retried on a fallback model in the same call. Haiku 5.5 has no fallback, so a refusal there returns `AI_REFUSED`.

**Cost:** the default model is Claude Haiku 5.5 at $0.10 per million input tokens and $0.50 per million output tokens, with all 3 calls at low effort. For better questions, set `CLAUDE_MODEL=claude-sonnet-5-5` ($2 / $10) or `claude-opus-5-5` ($4 / $20) in `server/.env`.

## Scoring

- Each question is worth 10 points. The final score is a percentage.
- **QCM:** 10 if correct, 0 otherwise.
- **Multiple answers:** partial credit = `(correct picks − wrong picks) / number of correct options × 10`, minimum 0.
- **Open text:** the AI gives a score from 0 to 10 against the expected key points.

## Project structure

```
server/src/
  index.js            Express app, routes, central error handler
  db.js               SQLite schema + row mappers
  anonymize.js        personal-data removal
  grading.js          automatic grading of choice questions
  routes/cvs.js       CV CRUD
  routes/quizzes.js   Quiz CRUD, submit, retake, stats
  ai/client.js        Claude call + error mapping
  ai/prompts.js       the 3 prompts
  ai/schemas.js       Zod schemas for AI output
  ai/service.js       AI features + business validation
  ai/mock.js          offline fake AI (AI_MOCK=true)
client/src/
  pages/Dashboard.jsx   stats, score history, weakest skills
  pages/Cvs.jsx         upload + list
  pages/CvDetail.jsx    summary, skill editor, quiz generator
  pages/Quizzes.jsx     all quizzes (filter, retake, delete)
  pages/QuizPage.jsx    take a quiz / view results
```

## Demo script (15 min)

1. Upload a PDF CV that includes a name, email and phone number. Open "Show anonymized text" to prove the personal data was removed.
2. Show the AI summary, the level and the skills. Remove one skill and add another.
3. Generate a medium quiz with 6 questions mixing all 3 types.
4. Answer the questions: get some wrong, and write one weak open answer.
5. Submit. Show the score, the colour-coded correct answers, the AI feedback per open answer, and the overall coaching.
6. Open the dashboard: score history and weakest skills. Then retake the quiz.
7. Show error handling: remove the API key and restart. The app shows a clear message instead of crashing.
