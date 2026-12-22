/**
 * F16 — redaction before anything goes to an AI provider (AC 4, 5, 7).
 *
 * Two independent passes: `scrubText` replaces known names and contact details, then
 * `hasIdentifier` re-checks the result a different way (punctuation and spacing removed) and the
 * caller aborts the request if anything is left.
 * ponytail: matches names on record only. Nicknames and descriptions ("the twins") are not
 * caught; that remaining risk is why bands are sent instead of scores.
 */

export type Identifiers = {
  studentName: string;
  admissionNo: string;
  /** Guardians, classmates, teachers: anyone teacher feedback might mention. */
  otherNames: string[];
};

const STUDENT = 'the student';
const OTHER = 'someone';
const REMOVED = '[removed]';

export function fold(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Name parts worth matching; single-letter initials would hit ordinary text. */
export function nameTokens(name: string): string[] {
  return fold(name)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length > 1);
}

/** Longer names also match inside a word ("Anjalikutty"); short ones must be the whole word. */
function wordHasToken(word: string, tokens: string[]): boolean {
  return tokens.some((token) => word === token || (token.length > 3 && word.includes(token)));
}

/** True when every letter is Latin. Names cannot be matched across scripts (Anjali / അഞ്ജലി). */
export function isLatinOnly(text: string): boolean {
  return (text.match(/\p{L}/gu) ?? []).every((letter) => /\p{Script=Latin}/u.test(letter));
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function scrubText(text: string, ids: Identifiers): string {
  const student = nameTokens(ids.studentName);
  const others = new Set(ids.otherNames.flatMap(nameTokens));
  const admissionNo = ids.admissionNo.trim();

  let out = text
    .replace(/\S+@\S+/g, REMOVED)
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, REMOVED);
  if (admissionNo) {
    out = out.replace(
      new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(admissionNo)}(?![\\p{L}\\p{N}])`, 'giu'),
      REMOVED,
    );
  }
  return out
    .replace(/\+?\d(?:[\s().-]?\d){4,}/g, REMOVED)
    .replace(/[\p{L}\p{M}\p{N}]+/gu, (word) => {
      if (word === 'removed') return word;
      const folded = fold(word);
      if (wordHasToken(folded, student)) return STUDENT;
      return others.has(folded) ? OTHER : word;
    })
    .replace(/the student(?:\s+the student)+/g, STUDENT)
    .replace(/someone(?:\s+someone)+/g, OTHER);
}

/** Second check on scrubbed text. True means it must not be sent. */
export function hasIdentifier(scrubbed: string, ids: Identifiers): boolean {
  const text = fold(scrubbed).replaceAll(STUDENT, ' ').replaceAll(REMOVED, ' ');
  if (text.includes('@') || /\d(?:[\s().-]?\d){4,}/.test(text)) return true;

  // "An-jali" and "A.n.j.a.l.i" become one word, then "A n j a l i" does too.
  const words = text
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/(?<![\p{L}\p{N}])\p{L}(?:\s+\p{L}(?![\p{L}\p{N}]))+/gu, (run) => run.replace(/\s+/g, ''))
    .split(/\s+/)
    .filter(Boolean);
  const admissionNo = fold(ids.admissionNo).replace(/[^\p{L}\p{N}]/gu, '');
  const student = nameTokens(ids.studentName);
  return words.some((word) => (admissionNo && word === admissionNo) || wordHasToken(word, student));
}
