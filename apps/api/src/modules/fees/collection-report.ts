/** F56 — what came in each day, on the page and as an Excel file. */
import { writeWorkbook, type XlsxCell } from '../../lib/xlsx';
import { readBook, type BookEntry, type PaymentMethod } from './fees-book';

/** One request reads one list for each day. */
export const REPORT_MAX_DAYS = 92;
const METHODS: PaymentMethod[] = ['cash', 'upi', 'cheque', 'bank', 'online'];

export type CollectionTotals = {
  /** What came in, less what was corrected, by the way it was paid. */
  by_method: Record<PaymentMethod, number>;
  received_paise: number;
  corrected_paise: number;
  refunded_paise: number;
  /** Received, less corrections and refunds. */
  net_paise: number;
};

function totalsOf(entries: BookEntry[]): CollectionTotals {
  const by_method: CollectionTotals['by_method'] = { cash: 0, upi: 0, cheque: 0, bank: 0, online: 0 };
  const sum = { payment: 0, refund: 0, correction: 0 };
  for (const e of entries) {
    sum[e.kind] += e.amount_paise;
    // What is left in the cash box or the account at the end of the day.
    by_method[e.method] += e.kind === 'payment' ? e.amount_paise : -e.amount_paise;
  }
  return {
    by_method,
    received_paise: sum.payment,
    corrected_paise: sum.correction,
    refunded_paise: sum.refund,
    net_paise: sum.payment - sum.correction - sum.refund,
  };
}

export async function collectionReport(kv: KVNamespace, from: string, to: string) {
  const days = await readBook(kv, from, to);
  return {
    from,
    to,
    totals: totalsOf(days.flatMap((d) => d.entries)),
    days: days
      .filter((d) => d.entries.length > 0)
      .map((d) => ({ day: d.day, totals: totalsOf(d.entries), entries: d.entries })),
  };
}

export type Collection = Awaited<ReturnType<typeof collectionReport>>;

const LABELS = {
  en: {
    entries: 'Entries',
    days: 'Days',
    head: ['Date', 'Receipt number', 'Type', 'Student', 'Admission number', 'Fee', 'Paid by', 'Reference or reason', 'Money in', 'Money out'],
    kind: { payment: 'Receipt', refund: 'Refund', correction: 'Correction' },
    method: { cash: 'Cash', upi: 'UPI', cheque: 'Cheque', bank: 'Bank transfer', online: 'Online' },
    received: 'Received',
    corrected: 'Corrections',
    refunded: 'Refunds',
    net: 'Net',
    total: 'Total',
  },
  ml: {
    entries: 'രേഖകൾ',
    days: 'ദിവസങ്ങൾ',
    head: ['തീയതി', 'രസീത് നമ്പർ', 'തരം', 'വിദ്യാർത്ഥി', 'അഡ്മിഷൻ നമ്പർ', 'ഫീസ്', 'അടച്ച രീതി', 'റഫറൻസ് അല്ലെങ്കിൽ കാരണം', 'ലഭിച്ചത്', 'തിരികെ പോയത്'],
    kind: { payment: 'രസീത്', refund: 'തിരികെ നൽകിയത്', correction: 'തിരുത്തൽ' },
    method: { cash: 'പണം', upi: 'UPI', cheque: 'ചെക്ക്', bank: 'ബാങ്ക് ട്രാൻസ്ഫർ', online: 'ഓൺലൈൻ' },
    received: 'ലഭിച്ചത്',
    corrected: 'തിരുത്തലുകൾ',
    refunded: 'തിരികെ നൽകിയത്',
    net: 'ബാക്കി',
    total: 'ആകെ',
  },
};

/**
 * Sheet 1 has headings in row 1 and nothing but entries below, which is what accounting programs
 * read. The totals are on sheet 2.
 */
export function collectionFile(report: Collection, language: 'en' | 'ml'): Uint8Array {
  const t = LABELS[language];
  const rupees = (paise: number) => paise / 100;
  const entries = report.days.flatMap((d) =>
    d.entries.map((e): XlsxCell[] => [
      { date: e.day },
      e.receipt_no,
      t.kind[e.kind],
      e.student_name,
      e.admission_no,
      e.title,
      t.method[e.method],
      e.note,
      e.kind === 'payment' ? rupees(e.amount_paise) : null,
      e.kind === 'payment' ? null : rupees(e.amount_paise),
    ]),
  );
  const totalsRow = (first: XlsxCell, x: CollectionTotals): XlsxCell[] => [
    first,
    ...[x.received_paise, x.corrected_paise, x.refunded_paise, x.net_paise, ...METHODS.map((m) => x.by_method[m])].map(rupees),
  ];
  const days = report.days.map((d) => totalsRow({ date: d.day }, d.totals));
  return writeWorkbook([
    { name: t.entries, rows: [t.head, ...entries], widths: [12, 20, 12, 26, 18, 28, 16, 32, 12, 12], boldRows: [1] },
    {
      name: t.days,
      rows: [
        [t.head[0]!, t.received, t.corrected, t.refunded, t.net, ...METHODS.map((m) => t.method[m])],
        ...days,
        totalsRow(t.total, report.totals),
      ],
      widths: [12, 14, 14, 14, 14, 14, 14, 14, 16, 14],
      boldRows: [1, days.length + 2],
    },
  ]);
}
