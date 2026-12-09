// Removes personal data from CV text BEFORE it is sent to the LLM.
// Project rule: "never send raw personal data to the LLM".

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
// International / local phone numbers: +216 22 123 456, (06) 12-34-56-78, 0612345678 ...
const PHONE = /(?:\+\s?)?(?:\(?\d{1,4}\)?[\s.-]?){2,7}\d{2,4}/g;
const URL = /\b(?:https?:\/\/|www\.)\S+|\b(?:linkedin|github|gitlab|facebook|instagram|twitter|x)\.com\/\S+/gi;
const DATE_OF_BIRTH = /\b(?:born|n[ée]e?\s+le|date of birth|date de naissance|dob)\b[^\n]*/gi;
const ADDRESS_LINE = /^.*\b(?:address|adresse|rue|street|avenue|av\.|cit[ée])\b.*$/gim;

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// A CV usually starts with the person's name: 2–4 capitalised words, no digits.
function looksLikeName(line) {
  const words = line.trim().split(/\s+/);
  return (
    words.length >= 2 &&
    words.length <= 4 &&
    !/\d/.test(line) &&
    words.every((w) => /^[A-ZÀ-ÖØ-Þ][\p{L}'-]*$/u.test(w))
  );
}

/**
 * @param {string} text  raw CV text
 * @param {string} [fullName] optional name typed by the student, removed everywhere
 * @returns {{ text: string, removed: number }}
 */
export function anonymize(text, fullName) {
  let removed = 0;
  const count = (label) => () => {
    removed++;
    return label;
  };

  let out = text.replace(/\r/g, "");

  // The first non-empty line of a CV is usually the person's name.
  const lines = out.split("\n");
  const first = lines.findIndex((l) => l.trim() !== "");
  if (first !== -1 && looksLikeName(lines[first])) {
    lines[first] = "[NAME]";
    removed++;
  }
  out = lines.join("\n");

  if (fullName && fullName.trim()) {
    for (const part of fullName.trim().split(/\s+/).filter((p) => p.length > 1)) {
      out = out.replace(new RegExp(`\\b${escapeRegex(part)}\\b`, "gi"), count("[NAME]"));
    }
  }

  out = out
    .replace(EMAIL, count("[EMAIL]"))
    .replace(URL, count("[LINK]"))
    .replace(DATE_OF_BIRTH, count("[BIRTH DATE]"))
    .replace(ADDRESS_LINE, count("[ADDRESS]"))
    .replace(PHONE, (m) => {
      // keep years (2019-2023) and short numbers; only strip phone-like digit runs
      const digits = m.replace(/\D/g, "");
      const groups = m.match(/\d+/g) || [];
      const onlyYears = groups.every((g) => /^(19|20)\d{2}$/.test(g));
      if (digits.length < 8 || digits.length > 15 || onlyYears) return m;
      removed++;
      return "[PHONE]";
    });

  out = out
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { text: out, removed };
}
