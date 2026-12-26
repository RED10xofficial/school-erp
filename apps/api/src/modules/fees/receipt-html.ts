/** F56 — the printed receipt. Phone and browser turn this page into a PDF, as for certificates. */
import { dateLabel, esc, PRINT_STYLE, type PrintLanguage } from '../exams/report-card-html';
import type { FeeStudent, PaymentMethod } from './fees-book';
import { isCorrected, methodOf, receivedOn, returnedPaise, type FeePaymentRecord } from './fees-store';

const LABELS = {
  en: {
    title: 'Fee receipt',
    number: 'Receipt number',
    date: 'Date',
    name: 'Student',
    admission: 'Admission number',
    class: 'Class',
    method: 'Paid by',
    methods: { cash: 'Cash', upi: 'UPI', cheque: 'Cheque', bank: 'Bank transfer', online: 'Online payment' },
    reference: 'Reference',
    fee: 'Fee',
    amount: 'Amount',
    received: 'Amount received',
    cheque: 'A cheque counts as paid only after the bank clears it.',
    cancelled: 'Cancelled',
    cancelledNote: (day: string) => `The school cancelled this receipt on ${day}. It does not count as a payment.`,
    reason: 'Reason',
    refunded: (day: string) => `Given back on ${day}`,
    kept: 'Amount kept by the school',
    test: 'Test payment, no money was received',
    valid: 'This receipt was made by a computer and needs no signature.',
  },
  ml: {
    title: 'ഫീസ് രസീത്',
    number: 'രസീത് നമ്പർ',
    date: 'തീയതി',
    name: 'വിദ്യാർത്ഥി',
    admission: 'അഡ്മിഷൻ നമ്പർ',
    class: 'ക്ലാസ്',
    method: 'അടച്ച രീതി',
    methods: { cash: 'പണം', upi: 'UPI', cheque: 'ചെക്ക്', bank: 'ബാങ്ക് ട്രാൻസ്ഫർ', online: 'ഓൺലൈൻ പേയ്‌മെന്റ്' },
    reference: 'റഫറൻസ്',
    fee: 'ഫീസ്',
    amount: 'തുക',
    received: 'ലഭിച്ച തുക',
    cheque: 'ബാങ്ക് ചെക്ക് പാസാക്കിയ ശേഷമേ ഫീസ് അടച്ചതായി കണക്കാക്കൂ.',
    cancelled: 'റദ്ദാക്കി',
    cancelledNote: (day: string) => `${day} ന് സ്കൂൾ ഈ രസീത് റദ്ദാക്കി. ഇത് പേയ്‌മെന്റായി കണക്കാക്കില്ല.`,
    reason: 'കാരണം',
    refunded: (day: string) => `${day} ന് തിരികെ നൽകിയത്`,
    kept: 'സ്കൂളിന്റെ പക്കലുള്ള തുക',
    test: 'ടെസ്റ്റ് പേയ്‌മെന്റ്, പണം ലഭിച്ചിട്ടില്ല',
    valid: 'ഇത് കമ്പ്യൂട്ടർ തയ്യാറാക്കിയ രസീതാണ്, ഒപ്പ് ആവശ്യമില്ല.',
  },
};

const STYLE = `${PRINT_STYLE}
.top { display: flex; justify-content: space-between; gap: 16pt; margin-bottom: 14pt; }
.valid { margin-top: 24pt; text-align: center; font-size: 9.5pt; color: #555; }
`;

const rupees = (paise: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 }).format(paise / 100);

export type PrintableReceipt = {
  payment: FeePaymentRecord;
  title: string;
  student: FeeStudent | null;
  school: { school_name: string; address: string };
};

export function receiptHtml({ payment, title, student, school }: PrintableReceipt, language: PrintLanguage): string {
  const t = LABELS[language];
  const day = (iso: string) => dateLabel(iso, language);
  const method: PaymentMethod = methodOf(payment);
  const corrected = isCorrected(payment);
  const returns = payment.returns ?? [];
  const field = (name: string, value: string) => (value ? `<div><dt>${name}</dt><dd>${esc(value)}</dd></div>` : '');
  const number = payment.receipt_no ?? '';
  // The browser offers the title as the file name.
  const pageTitle = [t.title, student?.name ?? '', number.replaceAll('/', '-')].join(' - ');
  const test = payment.external_ref?.startsWith('pay_dummy_');
  return `<!DOCTYPE html>
<html lang="${language}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(pageTitle)}</title><style>${STYLE}</style></head>
<body><article>
<header>
${school.school_name ? `<h1>${esc(school.school_name)}</h1>` : ''}
${school.address ? `<p>${esc(school.address)}</p>` : ''}
<h2>${t.title}</h2>
${corrected ? `<div class="draft">${t.cancelled}</div>` : ''}
${test ? `<div class="draft">${t.test}</div>` : ''}
</header>
<div class="top"><div>${t.number}: <strong>${esc(number)}</strong></div><div>${t.date}: <strong>${day(receivedOn(payment))}</strong></div></div>
<dl>
${field(t.name, student?.name ?? '')}
${field(t.admission, student?.admission_no ?? '')}
${field(t.class, payment.class_label ?? '')}
${field(t.method, t.methods[method])}
${test ? '' : field(t.reference, payment.external_ref ?? '')}
</dl>
<table>
<thead><tr><th>${t.fee}</th><th class="n">${t.amount}</th></tr></thead>
<tbody>
<tr><td>${esc(title)}</td><td class="n">${rupees(payment.amount_paise)}</td></tr>
<tr class="sum"><td>${t.received}</td><td class="n">${rupees(payment.amount_paise)}</td></tr>
${
  corrected
    ? ''
    : returns
        .map((r) => `<tr><td>${t.refunded(day(r.on))}<br>${t.reason}: ${esc(r.reason)}</td><td class="n">−${rupees(r.amount_paise)}</td></tr>`)
        .join('\n')
}
${corrected || returns.length === 0 ? '' : `<tr class="sum"><td>${t.kept}</td><td class="n">${rupees(payment.amount_paise - returnedPaise(payment))}</td></tr>`}
</tbody>
</table>
${corrected ? `<p>${t.cancelledNote(day(returns[0]!.on))} ${t.reason}: ${esc(returns[0]!.reason)}</p>` : ''}
${method === 'cheque' && !corrected ? `<p class="note">${t.cheque}</p>` : ''}
<p class="valid">${t.valid}</p>
</article></body>
</html>`;
}
