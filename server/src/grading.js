// Automatic grading of choice questions (no AI needed) + final score.
// Every question is worth 10 points; the final score is a percentage.

export function gradeChoice(question, answer) {
  const selected = Array.isArray(answer) ? answer.map(Number) : [];
  const correct = new Set(question.correct);

  if (question.type === "single") {
    const ok = selected.length === 1 && correct.has(selected[0]);
    return { score: ok ? 10 : 0, correct: ok };
  }

  // multiple: partial credit = (good picks - wrong picks) / number of correct options
  const good = selected.filter((i) => correct.has(i)).length;
  const wrong = selected.filter((i) => !correct.has(i)).length;
  const score = Math.max(0, ((good - wrong) / correct.size) * 10);
  return { score: Math.round(score * 10) / 10, correct: good === correct.size && wrong === 0 };
}

export function computeFinalScore(results) {
  if (!results.length) return 0;
  const total = results.reduce((sum, r) => sum + r.score, 0);
  return Math.round((total / (results.length * 10)) * 1000) / 10; // one decimal, 0..100
}
