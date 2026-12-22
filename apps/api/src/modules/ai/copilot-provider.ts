import { z } from 'zod';

import type { Env } from '../../env';

/**
 * F24 — admin copilot provider seam.
 *
 * The provider only turns a short command into an intent. It never writes messages, never sees
 * school data and never carries anything out: the server answers questions itself, and every
 * action waits for an admin's approval.
 *
 * As with F16, no AI is connected. Fixed rules run inside this Worker and are refused in
 * production. A real provider receives `CopilotPayload` only, and its output must be treated as
 * untrusted: it is checked against `intentSchema` and class names are looked up again.
 */

/** Already checked by `checkCommand`: no names or contact details. Message text is not included. */
export type CopilotPayload = {
  command: string;
  today: string;
  classes: Array<{ name: string; divisions: string[] }>;
};

const target = { class_name: z.string().nullable(), division_name: z.string().nullable() };

export const QUESTION_TOPICS = ['attendance_today', 'pending_leave', 'overdue_fees', 'bus_requests'] as const;
export const UNCLEAR_REASONS = ['not_understood', 'need_audience', 'class_not_found', 'whole_school_only'] as const;

export const intentSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('question'), topic: z.enum(QUESTION_TOPICS), ...target }),
  z.object({ kind: z.literal('announce'), audience: z.enum(['parents', 'teachers']), ...target }),
  z.object({ kind: z.literal('fee_reminder'), min_days_overdue: z.number().int().min(1).max(3650), ...target }),
  z.object({
    kind: z.literal('event'),
    holiday: z.boolean(),
    start_date: z.string().nullable(),
    end_date: z.string().nullable(),
    ...target,
  }),
  z.object({ kind: z.literal('unclear'), reason: z.enum(UNCLEAR_REASONS) }),
]);
export type CopilotIntent = z.infer<typeof intentSchema>;
type UnclearReason = (typeof UNCLEAR_REASONS)[number];

export type CopilotProvider = { name: 'demo'; interpret(payload: CopilotPayload): Promise<unknown> };

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*';

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? date.toISOString().slice(0, 10) : null;
}

/** Dates left out or not understood come back as null; the admin picks them on the proposal. */
export function parseDates(command: string, today: string): { start: string | null; end: string | null } {
  const text = command.toLowerCase();
  const one = (date: string | null) => ({ start: date, end: date });

  const numeric = [
    ...[...text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)].map((m) => isoDate(+m[1]!, +m[2]!, +m[3]!)),
    ...[...text.matchAll(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g)].map((m) => isoDate(+m[3]!, +m[2]!, +m[1]!)),
  ];
  if (numeric.length === 1) return one(numeric[0]!);
  if (numeric.length === 2 && numeric[0] && numeric[1] && numeric[0] <= numeric[1]) {
    return { start: numeric[0], end: numeric[1] };
  }
  if (numeric.length > 0) return one(null);

  const dayFirst = text.match(
    new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?:\\s*(?:-|to)\\s*(\\d{1,2})(?:st|nd|rd|th)?)?\\s+${MONTH}(?:\\s+(\\d{4}))?`),
  );
  const monthFirst = text.match(new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?`));
  const found = dayFirst
    ? { from: +dayFirst[1]!, to: +(dayFirst[2] ?? dayFirst[1]!), month: dayFirst[3]!, year: dayFirst[4] }
    : monthFirst
      ? { from: +monthFirst[2]!, to: +monthFirst[2]!, month: monthFirst[1]!, year: monthFirst[3] }
      : null;
  if (found) {
    const month = MONTHS.indexOf(found.month) + 1;
    let year = found.year ? +found.year : +today.slice(0, 4);
    // "5 January" said in December means next January.
    if (!found.year && (isoDate(year, month, found.from) ?? today) < today) year += 1;
    const start = isoDate(year, month, found.from);
    const end = isoDate(year, month, found.to);
    return start && end && start <= end ? { start, end } : one(null);
  }

  if (/day after|മറ്റന്നാൾ/.test(text)) return one(null);
  if (/\btoday\b|ഇന്ന/.test(text)) return one(today);
  if (/\btomorrow\b|നാളെ/.test(text)) {
    return one(new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10));
  }
  return one(null);
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

type Target = { class_name: string | null; division_name: string | null };

/** Never widens: a class or division that cannot be matched is an error, not "everyone". */
function findTarget(command: string, classes: CopilotPayload['classes']): Target | { reason: UnclearReason } {
  const hits: Array<Target & { rest: string }> = [];
  for (const klass of classes) {
    const number = klass.name.match(/\d+$/)?.[0];
    const forms = [escape(klass.name)];
    if (number) forms.push(`(?:class|grade|std|standard|ക്ലാസ[\\p{L}\\p{M}]*)\\s*${number}`, `${number}(?=-?[A-Z](?![\\p{L}\\p{N}]))`);
    const match = command.match(new RegExp(`(?<![\\p{L}\\p{N}/-])(?:${forms.join('|')})(?![\\p{N}/])`, 'iu'));
    if (!match) continue;
    // "5b" and "class 5 b" mean division B; only "class 5 a message" keeps its small "a".
    const rest = command
      .slice(match.index! + match[0].length)
      .replace(/^(\s*-?\s*)([a-z])(?![\p{L}\p{N}])(.*)$/su, (all, gap: string, letter: string, tail: string) =>
        letter === 'a' && gap && /[\p{L}\p{N}]/u.test(tail) ? all : `${gap}${letter.toUpperCase()}${tail}`,
      );
    const division = [...klass.divisions]
      .sort((a, b) => b.length - a.length)
      .find((name) =>
        new RegExp(`^\\s*-?\\s*(?:(?:division|div)\\s*)?${escape(name)}(?![\\p{L}\\p{N}])`, 'u').test(rest),
      );
    if (!division && /^\s*-?\s*(?:division|div\b|[A-Z](?![\p{L}\p{N}]))/u.test(rest)) return { reason: 'class_not_found' };
    hits.push({ class_name: klass.name, division_name: division ?? null, rest });
  }
  if (hits.length > 1) return { reason: 'need_audience' };
  const hit = hits[0];
  if (hit) {
    // "class 5 and 6", "5 A and B": one group per proposal.
    if (/^\s*-?\s*[A-Z]?\s*(?:,|&|and|to)\s*(?:\d|[A-Z](?![\p{L}\p{N}]))/u.test(hit.rest)) return { reason: 'need_audience' };
    return { class_name: hit.class_name, division_name: hit.division_name };
  }
  const mentionsClass = /\b(?:class|grade|std|standard|division)\b|ക്ലാസ|(?<![\p{N}/-])\d{1,2}-?[A-Za-z]\b/u.test(command);
  return mentionsClass ? { reason: 'class_not_found' } : { class_name: null, division_name: null };
}

function questionTopic(text: string): (typeof QUESTION_TOPICS)[number] | null {
  if (/\bbus\b|ബസ/.test(text)) return /request|pending|waiting|അപേക്ഷ/.test(text) ? 'bus_requests' : null;
  if (/\bfees?\b|ഫീ/.test(text)) return 'overdue_fees';
  if (/\bleaves?\b|അവധി.*അപേക്ഷ/.test(text)) return /\babsent|attendance/.test(text) ? 'attendance_today' : 'pending_leave';
  if (/attendance|absent|absentees|\bpresent\b|ഹാജ/.test(text)) return 'attendance_today';
  return null;
}

const demoProvider: CopilotProvider = {
  name: 'demo',
  async interpret({ command, today, classes }): Promise<CopilotIntent> {
    const text = command.toLowerCase();
    const unclear = (reason: UnclearReason): CopilotIntent => ({ kind: 'unclear', reason });
    const found = findTarget(command, classes);

    const announces = /\b(?:announce|announcement|notice|notify|tell|inform|message|send)\b|അറിയിപ്പ/.test(text);
    const reminds = /\bremind|\breminder|ഓർമ/.test(text);
    const adds = /\b(?:add|create|schedule|mark|put|declare)\b|ചേർ/.test(text);
    const holiday = /\bholiday\b/.test(text) || (/അവധി/.test(text) && !/അപേക്ഷ/.test(text));
    const event = holiday || /\bevent\b|calendar|പരിപാടി|കലണ്ട/.test(text);
    const asks = /\b(?:how many|who|what|which|show|count|list|any)\b|എത്ര|കാണി/.test(text);

    const topic = questionTopic(text);
    if (topic && (asks || !(announces || reminds || adds))) {
      if (/yesterday|\bweek|\bmonth|\blast\b/.test(text)) return unclear('not_understood');
      if (topic === 'attendance_today' && ![null, today].includes(parseDates(command, today).start)) {
        return unclear('not_understood');
      }
      if ('reason' in found) return unclear(found.reason);
      if (found.class_name && (topic === 'pending_leave' || topic === 'bus_requests')) return unclear('whole_school_only');
      return { kind: 'question', topic, ...found };
    }

    // Undoing or excluding is not supported, and must never turn into the opposite action.
    if (/\b(?:except|excluding|not|don't|dont|never|without|cancel|delete|remove|undo|stop)\b/.test(text)) {
      return unclear('not_understood');
    }
    const action = announces || reminds || adds;
    if (!action) return unclear('not_understood');
    if ('reason' in found) return unclear(found.reason);
    const teachers = /\b(?:teachers?|staff)\b|അധ്യാപക/.test(text);

    if (/\bfees?\b|ഫീ/.test(text) && (reminds || /overdue|unpaid|കുടിശ്ശിക/.test(text))) {
      if (teachers) return unclear('need_audience');
      const days = text.match(/(more than|over)?\s*(\d{1,3})\s*\+?\s*(day|week|ദിവസ)/);
      const minimum = days ? +days[2]! * (days[3] === 'week' ? 7 : 1) + (days[1] ? 1 : 0) : 1;
      return { kind: 'fee_reminder', min_days_overdue: Math.max(1, minimum), ...found };
    }
    if (event && !announces) {
      if (teachers) return unclear('need_audience');
      const { start, end } = parseDates(command, today);
      return { kind: 'event', holiday, start_date: start, end_date: end, ...found };
    }
    if (announces) {
      const parents = /\b(?:parents?|famil(?:y|ies)|guardians?|everyone|everybody|school)\b|രക്ഷിതാ|സ്കൂ/.test(text);
      if (teachers && (parents || found.class_name)) return unclear('need_audience');
      if (!teachers && !parents && !found.class_name) return unclear('need_audience');
      return { kind: 'announce', audience: teachers ? 'teachers' : 'parents', ...found };
    }
    return unclear('not_understood');
  },
};

export function copilotProvider(env: Pick<Env, 'ENVIRONMENT'>): CopilotProvider | null {
  return (env.ENVIRONMENT ?? 'dev') === 'production' ? null : demoProvider;
}
