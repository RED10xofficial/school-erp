/** F42 — the printed certificate. The office's browser and the phone turn this page into paper or a PDF. */
import { dateLabel, esc, PRINT_STYLE, type PrintLanguage } from '../exams/report-card-html';
import { DATE_FIELDS, type CertificateType, type FieldName, type PrintableCertificate } from './certificate-store';

type Labels = {
  title: Record<CertificateType, string>;
  statement: Record<CertificateType, string>;
  field: Record<FieldName, string>;
  number: string;
  admission: string;
  issued: string;
  year: string;
  years: (from: string, to: string) => string;
  fee: string;
  paid: string;
  total: string;
  principal: string;
  seal: string;
  valid: string;
};

const LABELS: Record<PrintLanguage, Labels> = {
  en: {
    title: {
      bonafide: 'Bonafide certificate',
      conduct: 'Conduct certificate',
      fee: 'Fee certificate',
      transfer: 'Transfer certificate',
    },
    statement: {
      bonafide: 'This is to certify that the student named below studies at this school.',
      conduct: 'This is to certify the conduct of the student named below at this school.',
      fee: 'This is to certify that the fees below were paid to this school for the student named below.',
      transfer: 'This certificate is given to the student named below on leaving this school.',
    },
    field: {
      student_name: 'Name of the student',
      guardian_name: 'Parent or guardian',
      date_of_birth: 'Date of birth',
      admitted_on: 'Date of admission',
      class_label: 'Class',
      school_year: 'School year',
      left_on: 'Last day at school',
      reason: 'Reason for leaving',
      conduct: 'Conduct',
      purpose: 'Purpose',
      remarks: 'Remarks',
    },
    number: 'Number',
    admission: 'Admission number',
    issued: 'Date of issue',
    year: 'Financial year',
    years: (from, to) => `${from} to ${to}`,
    fee: 'Fee',
    paid: 'Paid',
    total: 'Total',
    principal: 'Principal',
    seal: 'School seal',
    valid: 'Valid only with the signature of the principal and the school seal.',
  },
  ml: {
    title: {
      bonafide: 'ബോണഫൈഡ് സർട്ടിഫിക്കറ്റ്',
      conduct: 'സ്വഭാവ സർട്ടിഫിക്കറ്റ്',
      fee: 'ഫീസ് സർട്ടിഫിക്കറ്റ്',
      transfer: 'വിടുതൽ സർട്ടിഫിക്കറ്റ്',
    },
    statement: {
      bonafide: 'താഴെ പേരുള്ള വിദ്യാർത്ഥി ഈ സ്കൂളിൽ പഠിക്കുന്നു എന്ന് സാക്ഷ്യപ്പെടുത്തുന്നു.',
      conduct: 'താഴെ പേരുള്ള വിദ്യാർത്ഥിയുടെ ഈ സ്കൂളിലെ സ്വഭാവം സാക്ഷ്യപ്പെടുത്തുന്നു.',
      fee: 'താഴെ പേരുള്ള വിദ്യാർത്ഥിക്കായി താഴെ കാണിച്ച ഫീസ് ഈ സ്കൂളിൽ അടച്ചു എന്ന് സാക്ഷ്യപ്പെടുത്തുന്നു.',
      transfer: 'താഴെ പേരുള്ള വിദ്യാർത്ഥി സ്കൂൾ വിടുമ്പോൾ നൽകുന്ന സർട്ടിഫിക്കറ്റ്.',
    },
    field: {
      student_name: 'വിദ്യാർത്ഥിയുടെ പേര്',
      guardian_name: 'രക്ഷിതാവ്',
      date_of_birth: 'ജനനത്തീയതി',
      admitted_on: 'പ്രവേശന തീയതി',
      class_label: 'ക്ലാസ്',
      school_year: 'അധ്യയന വർഷം',
      left_on: 'സ്കൂളിലെ അവസാന ദിവസം',
      reason: 'സ്കൂൾ വിടാനുള്ള കാരണം',
      conduct: 'സ്വഭാവം',
      purpose: 'ആവശ്യം',
      remarks: 'കുറിപ്പ്',
    },
    number: 'നമ്പർ',
    admission: 'അഡ്മിഷൻ നമ്പർ',
    issued: 'നൽകിയ തീയതി',
    year: 'സാമ്പത്തിക വർഷം',
    years: (from, to) => `${from} മുതൽ ${to} വരെ`,
    fee: 'ഫീസ്',
    paid: 'അടച്ച തുക',
    total: 'ആകെ',
    principal: 'പ്രിൻസിപ്പൽ',
    seal: 'സ്കൂൾ മുദ്ര',
    valid: 'പ്രിൻസിപ്പലിന്റെ ഒപ്പും സ്കൂൾ മുദ്രയും ഉണ്ടെങ്കിൽ മാത്രം സാധുവാണ്.',
  },
};

const STYLE = `${PRINT_STYLE}
.top { display: flex; justify-content: space-between; gap: 16pt; margin-bottom: 14pt; }
.lead { margin: 0 0 14pt; }
table { margin-bottom: 14pt; }
tbody th { background: none; font-weight: 400; color: #555; }
tbody th, tbody td { border: 0; border-bottom: 1px solid #ccc; }
td.n { width: 30%; }
footer { margin-top: 70pt; }
.valid { margin-top: 18pt; text-align: center; font-size: 9.5pt; color: #555; }
`;

const rupees = (paise: number) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 }).format(paise / 100);

export function certificateHtml(cert: PrintableCertificate, language: PrintLanguage): string {
  const t = LABELS[language];
  const day = (iso: string) => dateLabel(iso, language);
  const line = (name: string, value: string) => `<tr><th scope="row">${name}</th><td>${esc(value)}</td></tr>`;
  const lines = (Object.entries(cert.fields) as [FieldName, string][])
    .filter(([, value]) => value)
    .map(([name, value]) => line(t.field[name], DATE_FIELDS.includes(name) ? day(value) : value));
  // The admission number belongs right below the name.
  lines.splice(1, 0, line(t.admission, cert.admission_no));
  if (cert.fee_year) {
    const start = Number(cert.fee_year.slice(0, 4));
    lines.push(line(t.year, t.years(day(`${start}-04-01`), day(`${start + 1}-03-31`))));
  }
  const total = cert.fees.reduce((sum, item) => sum + item.paise, 0);
  const fees = cert.fees.length
    ? `<table class="fees"><thead><tr><th>${t.fee}</th><th class="n">${t.paid}</th></tr></thead><tbody>
${cert.fees.map((i) => `<tr><td>${esc(i.title)}</td><td class="n">${rupees(i.paise)}</td></tr>`).join('\n')}
<tr class="sum"><td>${t.total}</td><td class="n">${rupees(total)}</td></tr></tbody></table>`
    : '';
  // The browser offers the title as the file name.
  const title = [t.title[cert.type], cert.fields.student_name ?? '', cert.number.replaceAll('/', '-')].join(' - ');
  return `<!DOCTYPE html>
<html lang="${language}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>${STYLE}</style></head>
<body><article>
<header>
${cert.school_name ? `<h1>${esc(cert.school_name)}</h1>` : ''}
${cert.address ? `<p>${esc(cert.address)}</p>` : ''}
<h2>${t.title[cert.type]}</h2>
</header>
<div class="top"><div>${t.number}: <strong>${esc(cert.number)}</strong></div><div>${t.issued}: <strong>${day(cert.on)}</strong></div></div>
<p class="lead">${t.statement[cert.type]}</p>
<table><tbody>
${lines.join('\n')}
</tbody></table>
${fees}
<footer><div>${t.seal}</div><div>${t.principal}</div></footer>
<p class="valid">${t.valid}</p>
</article></body>
</html>`;
}
