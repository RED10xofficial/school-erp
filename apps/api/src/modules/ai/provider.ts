import type { Env } from '../../env';

/**
 * F16 — AI provider seam.
 *
 * No AI provider is connected yet: the school has not chosen one, and the contract, data-retention
 * and consent wording need review first (NFR). Until then a demo provider writes a fixed-rule
 * reply inside this Worker, so no data leaves it. The demo is refused in production.
 *
 * To connect a provider: add it here, call it in `complete` with a timeout under the mobile app's
 * 12 s limit, and return it from `aiProvider()` when its key is set. It receives only `AiPayload`,
 * already scrubbed. Bump AI_NOTICE_VERSION and its wording too, so guardians are asked again.
 * Never log the payload, or a provider error body, which may echo it.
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

export type AiProvider = { name: 'demo'; complete(payload: AiPayload): Promise<string> };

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

/** The provider for this environment, or null when AI is unavailable. */
export function aiProvider(env: Pick<Env, 'ENVIRONMENT'>): AiProvider | null {
  if ((env.ENVIRONMENT ?? 'dev') === 'production') return null;
  return demoProvider;
}
