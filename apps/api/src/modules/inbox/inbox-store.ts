/** F48 — one list with everything the school told a family about one child, newest first. */
import { listParentInbox, type ParentInboxItem } from '../announcements/parent-inbox';
import { withReceipts } from '../announcements/receipt-store';
import { emergenciesOfChild, type EmergencyMessage, type EmergencyText } from '../emergency/emergency-store';
import { isCorrected, listDuePayments, listStudentDues, remainingPaise, schoolNow } from '../fees/fees-store';
import { childHomework } from '../homework/homework-store';
import { alertKind } from '../push/notify';
import type { AlertKind } from '../push/device-store';
import { findLinkedContactByUserId } from '../roster/roster-store';
import { KEPT_DAYS, loggedAlerts, newSince } from './alert-log';

export const INBOX_KINDS = ['news', 'marks', 'homework', 'attendance', 'bus', 'fees', 'events', 'messages'] as const;
export type InboxKind = (typeof INBOX_KINDS)[number];

type Content =
  | { type: 'notice'; notice: ParentInboxItem }
  | { type: 'emergency'; state: EmergencyMessage['updates'][number]['state']; text: EmergencyText }
  /** The app has the words for each alert, in the language it is used in. */
  | { type: 'alert'; alert: string }
  | { type: 'homework'; title: string; subject_name: string; due_on: string }
  | { type: 'fee'; event: 'added' | 'overdue' | 'paid' | 'refund' | 'correction'; title: string; amount_paise: number; due_on: string | null };
export type InboxItem = { id: string; kind: InboxKind; at: string; pinned: boolean; is_new: boolean } & Content;
type Row = Omit<InboxItem, 'is_new' | 'pinned'> & Content;

const KIND_OF_ALERT: Record<AlertKind, InboxKind> = {
  attendance: 'attendance',
  bus: 'bus',
  events: 'events',
  chat: 'messages',
  homework: 'homework',
  health: 'messages',
  requests: 'messages',
};

async function feeRows(kv: KVNamespace, studentId: string, now: string): Promise<Row[]> {
  const rows = await Promise.all(
    (await listStudentDues(kv, studentId)).map(async (due) => {
      const base = { kind: 'fees' as const, type: 'fee' as const, title: due.title, due_on: due.due_date };
      const out: Row[] = [];
      if (due.status !== 'cancelled') {
        out.push({ ...base, id: `added:${due.id}`, at: due.created_at, event: 'added', amount_paise: due.amount_paise });
      }
      // Overdue from midnight in India at the end of the last day.
      const overdueAt = due.due_date && `${due.due_date}T18:30:00.000Z`;
      const left = remainingPaise(due);
      if (overdueAt && overdueAt <= now && left > 0) {
        // A due entered after its own last day was overdue from the start.
        const at = overdueAt > due.created_at ? overdueAt : due.created_at;
        out.push({ ...base, id: `overdue:${due.id}`, at, event: 'overdue', amount_paise: left });
      }
      // `updated_at` is empty until something happens to the fee, so most fees need no more reads.
      for (const p of due.updated_at ? await listDuePayments(kv, due.id) : []) {
        // After a correction there never was a payment.
        if (!isCorrected(p)) out.push({ ...base, id: `paid:${p.id}`, at: p.recorded_at, event: 'paid', amount_paise: p.amount_paise });
        for (const r of p.returns ?? []) out.push({ ...base, id: `${r.kind}:${r.id}`, at: r.at, event: r.kind, amount_paise: r.amount_paise });
      }
      return out;
    }),
  );
  return rows.flat();
}

/** The caller's link to the child is checked by the notice list, which every family has. */
export async function childInbox(kv: KVNamespace, userId: string, studentId: string) {
  const notices = await listParentInbox(kv, userId, studentId);
  if (!notices.ok) return notices;
  const contact = await findLinkedContactByUserId(kv, userId);
  const now = schoolNow();
  const [since, alerts, homework, fees, emergencies] = await Promise.all([
    newSince(kv, studentId, userId),
    contact ? loggedAlerts(kv, studentId, contact.id) : [],
    childHomework(kv, userId, studentId),
    feeRows(kv, studentId, now.toISOString()),
    emergenciesOfChild(kv, userId, studentId),
  ]);

  // Every chat message is an alert: one line for all of them is enough.
  const lastChat = alerts.filter((a) => a.alert === 'chat').at(-1);
  const recent: Row[] = [
    ...alerts.flatMap((a): Row[] => {
      const kind = alertKind(a.alert);
      if (!kind || (a.alert === 'chat' && a !== lastChat)) return [];
      return [{ id: `alert:${a.id}`, kind: KIND_OF_ALERT[kind], at: a.at, type: 'alert', alert: a.alert }];
    }),
    ...(homework.ok ? homework.data : []).map(
      ({ id, title, subject_name, due_on, created_at }): Row => ({
        id: `homework:${id}`,
        kind: 'homework',
        at: created_at,
        type: 'homework',
        title,
        subject_name,
        due_on,
      }),
    ),
    ...fees,
    ...emergencies.map(
      (e): Row => ({ id: `emergency:${e.id}`, kind: 'news', at: e.at, type: 'emergency', state: e.state, text: e.text }),
    ),
  ];
  const oldest = new Date(now.getTime() - KEPT_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const items: InboxItem[] = [
    ...notices.items.map((notice) => ({
      id: `notice:${notice.id}`,
      kind: notice.announcement_type === 'marks' ? ('marks' as const) : ('news' as const),
      at: notice.published_at,
      pinned: notice.pinned,
      is_new: notice.published_at > since,
      type: 'notice' as const,
      notice,
    })),
    ...recent.filter((r) => r.at >= oldest).map((r) => ({ ...r, pinned: false, is_new: r.at > since })),
  ].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
  return { ok: true as const, student: notices.student, as_of: now.toISOString(), items };
}

/** Alerts have no text here, so a search finds only what the school wrote. */
function wordsOf(item: InboxItem): string {
  switch (item.type) {
    case 'notice':
      return `${item.notice.title}\n${item.notice.body}\n${item.notice.author_display_name}`;
    case 'homework':
      return `${item.title}\n${item.subject_name}`;
    case 'fee':
      return item.title;
    case 'emergency':
      return `${item.text.en}\n${item.text.ml}`;
    case 'alert':
      return '';
  }
}

export function filterItems(items: InboxItem[], kind: InboxKind | 'all', q: string): InboxItem[] {
  const words = q.toLocaleLowerCase();
  return items.filter(
    (item) =>
      (kind === 'all' || item.kind === kind) && (!words || wordsOf(item).toLocaleLowerCase().includes(words)),
  );
}

/** Adds whether this parent opened or confirmed each office notice (F38). */
export async function addReceipts(kv: KVNamespace, userId: string, items: InboxItem[]) {
  const withReceipt = await withReceipts(kv, userId, items.flatMap((i) => (i.type === 'notice' ? [i.notice] : [])));
  const byId = new Map(withReceipt.map((n) => [n.id, n]));
  return items.map((i) => (i.type === 'notice' ? { ...i, notice: byId.get(i.notice.id)! } : i));
}
