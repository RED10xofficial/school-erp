import type { Env } from '../../env';
import { connectionKey, type AiConnection } from './connection';

/**
 * F16 — AI provider seam.
 *
 * F61: an Admin can connect the school's own AI service (see `connection.ts`). Until then a demo
 * provider writes a fixed-rule reply inside this Worker, so no data leaves it. The demo is refused
 * in production.
 *
 * A connected service receives only payloads that are already scrubbed (`AiPayload`, and the draft
 * requests in `drafts.ts`). Never log a payload, or a provider error body, which may echo it.
 */

export const AI_TOPICS = ['overview', 'subjects', 'attendance', 'home_support'] as const;
export type AiTopic = (typeof AI_TOPICS)[number];
export const AI_LANGUAGES = ['en', 'ml'] as const;
export type AiLanguage = (typeof AI_LANGUAGES)[number];
export type Band = 'high' | 'good' | 'fair' | 'low';

/** Everything a provider may ever see. No ids, names, class, exact marks or dates. */
export type AiPayload = {
  topic: AiTopic;
  language: AiLanguage;
  attendance: { days_marked: number; present: Band; absent_days: number; leave_days: number } | null;
  subjects: Array<{ subject: string; band: Band | null; feedback: string | null }>;
};

export type AiProvider = {
  /** `demo`, or the model name of the connected service. */
  name: string;
  complete(payload: AiPayload): Promise<string>;
  /** Free-form writing for teachers. Missing on the demo, which has its own templates. */
  write?(system: string, request: string, timeoutMs?: number): Promise<string>;
};

const COPY = {
  en: {
    strong: (s: string) => `Recent published marks are strongest in ${s}.`,
    focus: (s: string) => `${s} could use some extra practice.`,
    steady: 'Recent published marks are steady across subjects.',
    noMarks: 'No marks have been published yet.',
    feedback: (s: string, f: string) => `The ${s} teacher wrote: "${f}"`,
    attendance: (d: number, a: number, l: number) =>
      `Over the last ${d} marked school days: ${a} absent, ${l} on leave.`,
    noAttendance: 'No attendance has been marked recently.',
    attendanceTip: 'Missed days add up. Ask the class teacher what was covered.',
    homeTips: 'At home, try 20 minutes of practice at the same time each day, and ask your child to explain one thing they learned.',
    close: 'For more detail, message the subject teacher.',
  },
  ml: {
    strong: (s: string) => `അടുത്തിടെ പ്രസിദ്ധീകരിച്ച മാർക്കിൽ ഏറ്റവും മികച്ചത്: ${s}.`,
    focus: (s: string) => `കൂടുതൽ പരിശീലനം സഹായകമാകുന്ന വിഷയങ്ങൾ: ${s}.`,
    steady: 'അടുത്തിടെ പ്രസിദ്ധീകരിച്ച മാർക്കുകൾ എല്ലാ വിഷയങ്ങളിലും സ്ഥിരതയുള്ളതാണ്.',
    noMarks: 'മാർക്കുകൾ ഇതുവരെ പ്രസിദ്ധീകരിച്ചിട്ടില്ല.',
    feedback: (s: string, f: string) => `${s} അധ്യാപകരുടെ കുറിപ്പ്: "${f}"`,
    attendance: (d: number, a: number, l: number) =>
      `ഹാജർ രേഖപ്പെടുത്തിയ കഴിഞ്ഞ ${d} സ്കൂൾ ദിവസങ്ങളിൽ: ${a} ദിവസം ഹാജരില്ല, ${l} ദിവസം അവധി.`,
    noAttendance: 'അടുത്തിടെ ഹാജർ രേഖപ്പെടുത്തിയിട്ടില്ല.',
    attendanceTip: 'നഷ്ടമായ ദിവസങ്ങളിൽ പഠിപ്പിച്ചത് എന്താണെന്ന് ക്ലാസ് ടീച്ചറോട് ചോദിക്കുക.',
    homeTips: 'വീട്ടിൽ ദിവസവും ഒരേ സമയത്ത് 20 മിനിറ്റ് പരിശീലനം നൽകുക. പഠിച്ച ഒരു കാര്യം വിശദീകരിക്കാൻ കുട്ടിയോട് പറയുക.',
    close: 'കൂടുതൽ അറിയാൻ വിഷയ അധ്യാപകർക്ക് സന്ദേശം അയയ്ക്കുക.',
  },
};

const demoProvider: AiProvider = {
  name: 'demo',
  async complete({ topic, language, attendance, subjects }) {
    const copy = COPY[language];
    const names = (bands: Band[]) =>
      subjects.filter((s) => s.band && bands.includes(s.band)).map((s) => s.subject).join(', ');
    const strong = names(['high']);
    const focus = names(['fair', 'low']);

    const marks = subjects.some((s) => s.band)
      ? [strong && copy.strong(strong), focus && copy.focus(focus), !strong && !focus && copy.steady]
      : [copy.noMarks];
    const notes = subjects.filter((s) => s.feedback).map((s) => copy.feedback(s.subject, s.feedback!));
    const days = attendance
      ? [copy.attendance(attendance.days_marked, attendance.absent_days, attendance.leave_days)]
      : [copy.noAttendance];
    const daysTip = attendance && attendance.absent_days + attendance.leave_days > 0 ? [copy.attendanceTip] : [];

    const parts = {
      overview: [...marks, ...days],
      subjects: [...marks, ...notes],
      attendance: [...days, ...daysTip],
      home_support: [focus && copy.focus(focus), copy.homeTips],
    }[topic];
    return [...parts, copy.close].filter(Boolean).join('\n\n');
  },
};

/** The mobile app gives up after 12 s. */
const REPLY_TIMEOUT_MS = 11_000;
const MAX_OUTPUT_TOKENS = 4000;

const PARENT_SYSTEM = [
  'You help a parent understand their child\'s progress at a school in Kerala.',
  'Use only the facts in the JSON. Marks and attendance are given as bands: high, good, fair, low.',
  'Never guess a name, a number or a cause, and never label or diagnose the child.',
  'Do not compare the child with others. Write at most 120 words of plain, kind text, no headings.',
  'End by suggesting the parent message the subject teacher.',
].join(' ');

const LANGUAGE_NAME = { en: 'English', ml: 'Malayalam' } as const;

/** Throws on any failure; the body of a failed reply is never read, as it may echo the request. */
export async function callService(
  connection: Pick<AiConnection, 'kind' | 'base_url' | 'model'>,
  key: string,
  system: string,
  request: string,
  timeoutMs = REPLY_TIMEOUT_MS,
): Promise<string> {
  const claude = connection.kind === 'anthropic';
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (claude) {
    headers['anthropic-version'] = '2026-10-21';
    headers['x-api-key'] = key;
  } else if (key) {
    headers.Authorization = `Bearer ${key}`;
  }
  const user = { role: 'user', content: request };
  const res = await fetch(`${connection.base_url}${claude ? '/v1/messages' : '/chat/completions'}`, {
    method: 'POST',
    headers,
    // A redirect could carry the request and the key to a host the school did not agree to.
    redirect: 'manual',
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      model: connection.model,
      max_tokens: MAX_OUTPUT_TOKENS,
      ...(claude ? { system, messages: [user] } : { messages: [{ role: 'system', content: system }, user] }),
    }),
  });
  if (!res.ok) throw new Error(`AI service answered ${res.status}`);
  const body = (await res.json()) as {
    stop_reason?: string;
    content?: Array<{ type: string; text?: string }>;
    choices?: Array<{ message?: { content?: string | null } }>;
  };
  if (body.stop_reason === 'refusal') throw new Error('AI service declined');
  const text = claude
    ? (body.content ?? []).map((block) => (block.type === 'text' ? (block.text ?? '') : '')).join('')
    : (body.choices?.[0]?.message?.content ?? '');
  if (!text.trim()) throw new Error('AI service sent no text');
  return text.trim();
}

function connectedProvider(env: SecretEnv, connection: AiConnection): AiProvider {
  const write = async (system: string, request: string, timeoutMs?: number) => {
    const key = await connectionKey(env, connection);
    if (key == null) throw new Error('AI key cannot be opened');
    return callService(connection, key, system, request, timeoutMs);
  };
  return {
    name: connection.model,
    write,
    complete: ({ language, ...facts }) =>
      write(`${PARENT_SYSTEM} Answer in ${LANGUAGE_NAME[language]}.`, JSON.stringify(facts)),
  };
}

type SecretEnv = Pick<Env, 'ENVIRONMENT' | 'AI_KEY_SECRET'>;

/** The connected service, else the demo; null when AI is unavailable. */
export function aiProvider(env: SecretEnv, connection: AiConnection | null = null): AiProvider | null {
  if (connection) return connectedProvider(env, connection);
  return (env.ENVIRONMENT ?? 'dev') === 'production' ? null : demoProvider;
}
