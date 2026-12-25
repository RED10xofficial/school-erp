/**
 * F29 — how long each type of data is kept (KV). Until the office sets a period, nothing changes:
 * chat, announcements, leave applications, homework, meetings and cases are kept, activity records expire after 90 days.
 */
export const RETENTION_TYPES = ['chat', 'announcements', 'leave', 'homework', 'meetings', 'cases', 'audit'] as const;
export type RetentionType = (typeof RETENTION_TYPES)[number];
/** Types removed by the nightly clean-up. Activity records expire on their own instead. */
export type SweptType = Exclude<RetentionType, 'audit'>;

/** Allowed periods in months; null keeps the data until the office chooses a period. */
export const RETENTION_OPTIONS: Record<RetentionType, readonly (number | null)[]> = {
  chat: [12, 24, 36, 60, null],
  announcements: [12, 24, 36, 60, null],
  leave: [12, 24, 36, 60, null],
  homework: [12, 24, 36, 60, null],
  meetings: [12, 24, 36, 60, null],
  cases: [12, 24, 36, 60, null],
  audit: [3, 12, 24, 36],
};

const DEFAULT_MONTHS: Record<RetentionType, number | null> = {
  chat: null,
  announcements: null,
  leave: null,
  homework: null,
  meetings: null,
  cases: null,
  audit: 3,
};

/** Deleting cannot be undone, so the office has a week to correct a mistake. */
const GRACE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

type Setting = { months: number | null; changed_at: string };
type Settings = Partial<Record<RetentionType, Setting>>;

/** Progress of the clean-up. `done` and `deleted` are for the night of `date`. */
export type SweepState = {
  date: string;
  last_run_at: string;
  /** Next chat thread to look at; continues on the next run or night. */
  chat_offset: number;
  done: SweptType[];
  deleted: Record<SweptType, number>;
};

/** Also fills in a type added after the last clean-up was recorded. */
export const NOTHING_DELETED: Record<SweptType, number> = {
  chat: 0,
  announcements: 0,
  leave: 0,
  homework: 0,
  meetings: 0,
  cases: 0,
};

const SETTINGS_KEY = 'retention:settings';
const STATE_KEY = 'retention:sweep';

/** Typed reads skip the per-request cache. */
async function getJson<T>(kv: KVNamespace, key: string): Promise<T | null> {
  const raw = await kv.get(key, { type: 'text' });
  return raw ? (JSON.parse(raw) as T) : null;
}

const readSettings = async (kv: KVNamespace) => (await getJson<Settings>(kv, SETTINGS_KEY)) ?? {};

const startsAt = (setting: Setting) => new Date(Date.parse(setting.changed_at) + GRACE_DAYS * DAY_MS);

export async function retentionView(kv: KVNamespace) {
  const [settings, state] = await Promise.all([readSettings(kv), getSweepState(kv)]);
  return {
    types: RETENTION_TYPES.map((type) => {
      const setting = settings[type];
      const months = setting ? setting.months : DEFAULT_MONTHS[type];
      return {
        type,
        months,
        options: RETENTION_OPTIONS[type],
        cleanup_starts_at:
          setting && type !== 'audit' && months !== null ? startsAt(setting).toISOString() : null,
      };
    }),
    last_cleanup: state ? { at: state.last_run_at, deleted: { ...NOTHING_DELETED, ...state.deleted } } : null,
  };
}

/** Saves the periods given and returns what really changed, for the audit record. */
export async function updateRetention(
  kv: KVNamespace,
  input: Partial<Record<RetentionType, number | null>>,
): Promise<Record<string, string>> {
  const settings = await readSettings(kv);
  const now = new Date().toISOString();
  const changes: Record<string, string> = {};
  const label = (months: number | null) => (months === null ? 'keep' : `${months}m`);
  for (const type of RETENTION_TYPES) {
    const months = input[type];
    const current = settings[type]?.months ?? DEFAULT_MONTHS[type];
    if (months === undefined || months === current) continue;
    settings[type] = { months, changed_at: now };
    changes[type] = `${label(current)} -> ${label(months)}`;
  }
  if (Object.keys(changes).length > 0) await kv.put(SETTINGS_KEY, JSON.stringify(settings));
  return changes;
}

/** Data dated before this may be deleted now; null when the type is kept or still in its first week. */
export async function cleanupCutoffs(kv: KVNamespace, now: Date): Promise<Record<SweptType, string | null>> {
  const settings = await readSettings(kv);
  const cutoff = (type: SweptType) => {
    const setting = settings[type];
    if (!setting || setting.months === null || now < startsAt(setting)) return null;
    const date = new Date(now);
    date.setUTCMonth(date.getUTCMonth() - setting.months);
    return date.toISOString();
  };
  return {
    chat: cutoff('chat'),
    announcements: cutoff('announcements'),
    leave: cutoff('leave'),
    homework: cutoff('homework'),
    meetings: cutoff('meetings'),
    cases: cutoff('cases'),
  };
}

/** Lifetime given to a new activity record. */
export async function auditTtlSeconds(kv: KVNamespace): Promise<number> {
  const months = (await readSettings(kv)).audit?.months ?? 3;
  const days = months * 30 + Math.floor(months / 12) * 5; // 3 -> 90, 12 -> 365
  return days * 24 * 60 * 60;
}

export const getSweepState = (kv: KVNamespace) => getJson<SweepState>(kv, STATE_KEY);

export async function putSweepState(kv: KVNamespace, state: SweepState): Promise<void> {
  await kv.put(STATE_KEY, JSON.stringify(state));
}
