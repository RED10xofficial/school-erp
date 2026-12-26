/**
 * F56 — receipt numbers and the day book: one row for every amount that came in or went back.
 *
 * A row is kept in the key's metadata, so a month is read with a list call for each day and no
 * read for each payment. Rows are only added, never changed: a correction is a new row.
 */
import { withKeyLock } from '../../lib/key-lock';

export const OFFICE_METHODS = ['cash', 'upi', 'cheque', 'bank'] as const;
export type OfficeMethod = (typeof OFFICE_METHODS)[number];
export type PaymentMethod = OfficeMethod | 'online';

/** The child as printed in the day book on that day. */
export type FeeStudent = { name: string; admission_no: string; class_label: string };

export type BookEntry = {
  kind: 'payment' | 'refund' | 'correction';
  /** The day in India when the money came in or went back. */
  day: string;
  /** When the office entered it. */
  at: string;
  payment_id: string;
  receipt_no: string;
  student_name: string;
  admission_no: string;
  title: string;
  method: PaymentMethod;
  amount_paise: number;
  /** Payment: the reference. Refund and correction: the reason. */
  note: string;
};

const BOOK = 'fees:book:';
/** KV allows 1024 bytes of metadata, and a Malayalam letter takes 3. */
const TEXT_MAX = 60;
const clip = (text: string, max = TEXT_MAX) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

export async function addToBook(kv: KVNamespace, id: string, entry: BookEntry): Promise<void> {
  const metadata: BookEntry = {
    ...entry,
    student_name: clip(entry.student_name),
    admission_no: clip(entry.admission_no, 30),
    title: clip(entry.title),
    note: clip(entry.note),
  };
  await kv.put(`${BOOK}${entry.day}:${entry.at}:${id}`, '1', { metadata });
}

async function bookOfDay(kv: KVNamespace, day: string): Promise<BookEntry[]> {
  const rows: BookEntry[] = [];
  let cursor: string | undefined;
  do {
    const page: KVNamespaceListResult<BookEntry> = await kv.list<BookEntry>({ prefix: `${BOOK}${day}:`, cursor });
    rows.push(...page.keys.flatMap((k) => (k.metadata ? [k.metadata] : [])));
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return rows;
}

/** Every day from `from` to `to`, both included, with its rows in the order they were entered. */
export async function readBook(kv: KVNamespace, from: string, to: string): Promise<{ day: string; entries: BookEntry[] }[]> {
  const days: string[] = [];
  for (let at = Date.parse(from); at <= Date.parse(to); at += 86_400_000) days.push(new Date(at).toISOString().slice(0, 10));
  return Promise.all(days.map(async (day) => ({ day, entries: await bookOfDay(kv, day) })));
}

/** The financial year of a day, 1 April to 31 March: `2026-27`. */
function financialYear(day: string): string {
  const start = Number(day.slice(0, 4)) - (day.slice(5) < '04-01' ? 1 : 0);
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/**
 * The next number of the year, `REC/2026-27/0001`. A number is never used twice, also after a correction.
 * ponytail: as with certificates, two Worker isolates at the same moment can still race (KV has no
 * transactions); the ledger's move to a Durable Object covers this too.
 */
export function takeReceiptNo(kv: KVNamespace, today: string, paymentId: string): Promise<string> {
  return withKeyLock('fees:receipt-no', async () => {
    const series = `REC/${financialYear(today)}`;
    const counter = `fees:receipt-counter:${series}`;
    let next = Number((await kv.get(counter, { type: 'text' })) ?? 0) + 1;
    const number = () => `${series}/${String(next).padStart(4, '0')}`;
    while (await kv.get(`fees:receipt-no:${number()}`, { type: 'text' })) next += 1;
    await kv.put(`fees:receipt-no:${number()}`, paymentId);
    await kv.put(counter, String(next));
    return number();
  });
}
