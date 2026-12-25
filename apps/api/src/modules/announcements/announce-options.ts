import { nowIst, schoolNow, todayIst } from '../fees/fees-store';

/** F38 — how an office announcement goes out. The client sends school (India) dates and times. */
export type AnnounceOptionsInput = {
  /** YYYY-MM-DDTHH:MM; missing or null = now. */
  publish_at?: unknown;
  needs_ack?: unknown;
  /** YYYY-MM-DD, the last day it stays on top; missing or null = not pinned. */
  pinned_until?: unknown;
  /** F47 — ids of added files. */
  file_ids?: unknown;
};

export type AnnounceOptions = {
  published_at: string;
  scheduled: boolean;
  needs_ack: boolean;
  pinned_until: string | null;
};

export type OptionsFailure = 'UNPROCESSABLE' | 'BAD_FILES' | 'BAD_PUBLISH_AT' | 'BAD_PINNED_UNTIL';

const DAY_MS = 24 * 60 * 60 * 1000;
const SCHEDULE_MAX_DAYS = 365;

/** A real calendar day: 2026-02-30 is refused. */
function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = Date.parse(value);
  return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(value);
}

export function parsePinnedUntil(
  value: unknown,
  firstDay = todayIst(),
): { ok: true; pinned_until: string | null } | { ok: false; code: 'BAD_PINNED_UNTIL' } {
  if (value === undefined || value === null) return { ok: true, pinned_until: null };
  if (typeof value !== 'string' || !isDay(value) || value < firstDay) return { ok: false, code: 'BAD_PINNED_UNTIL' };
  return { ok: true, pinned_until: value };
}

export function parseAnnounceOptions(
  input: AnnounceOptionsInput,
): { ok: true; options: AnnounceOptions } | { ok: false; code: OptionsFailure } {
  const needsAck = input.needs_ack ?? false;
  if (typeof needsAck !== 'boolean') return { ok: false, code: 'UNPROCESSABLE' };

  const now = schoolNow();
  const at = input.publish_at ?? null;
  let publishedAt = now.toISOString();
  if (at !== null) {
    if (typeof at !== 'string' || !/^.{10}T([01]\d|2[0-3]):[0-5]\d$/.test(at) || !isDay(at.slice(0, 10))) {
      return { ok: false, code: 'BAD_PUBLISH_AT' };
    }
    const ms = Date.parse(`${at}:00+05:30`);
    if (at <= nowIst() || ms > now.getTime() + SCHEDULE_MAX_DAYS * DAY_MS) return { ok: false, code: 'BAD_PUBLISH_AT' };
    publishedAt = new Date(ms).toISOString();
  }

  const pinned = parsePinnedUntil(input.pinned_until, at === null ? todayIst() : (at as string).slice(0, 10));
  if (!pinned.ok) return pinned;
  return {
    ok: true,
    options: {
      published_at: publishedAt,
      scheduled: at !== null,
      needs_ack: needsAck,
      pinned_until: pinned.pinned_until,
    },
  };
}
