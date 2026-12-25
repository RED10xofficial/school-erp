import { renderSVG } from 'uqr';

import { dateLabel, esc, PRINT_STYLE } from '../exams/report-card-html';

/** F50 — one slip per guardian, eight on a page, to cut apart. In both languages: it is read at home. */
const STYLE = `${PRINT_STYLE}
@page { size: A4; margin: 10mm; }
body { font-size: 9pt; line-height: 1.35; }
main { display: grid; grid-template-columns: 1fr 1fr; }
section { height: 68mm; padding: 4mm; border: 1px dashed #999; margin: 0 -1px -1px 0; break-inside: avoid; overflow: hidden; }
section h1 { font-size: 10.5pt; color: #0d6b5c; }
section h1, section h2, .who { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
section h2 { font-size: 11pt; margin: 1mm 0 0; color: #111; }
.who { color: #444; }
.body { display: grid; grid-template-columns: 30mm 1fr; gap: 3mm; margin-top: 2mm; }
.body svg { display: block; width: 30mm; height: 30mm; }
.code { margin: 1mm 0 0; text-align: center; font: 700 10pt/1.2 ui-monospace, Menlo, Consolas, monospace; white-space: nowrap; }
.body p { margin: 0 0 1.5mm; font-size: 8pt; }
.until { margin: 1mm 0 0; font-size: 8pt; }
`;

export type JoinSlip = { name: string; children: string[]; class_label: string; code: string; until: string };

/** Opens the app when it is installed. The app's scanner reads the same text. */
export const joinLink = (code: string) => `classsync://join?code=${code}`;

function slip(row: JoinSlip, school: string): string {
  const [en, ml] = [dateLabel(row.until, 'en'), dateLabel(row.until, 'ml')];
  return `<section><h1>${esc(school || 'ClassSync')}</h1><h2>${esc(row.name)}</h2>
<div class="who">${esc(row.children.join(', '))}, ${esc(row.class_label)}</div>
<div class="body"><div>${renderSVG(joinLink(row.code), { ecc: 'M', border: 2 })}<div class="code">${row.code.slice(0, 5)}-${row.code.slice(5)}</div></div>
<div><p lang="ml">ClassSync ആപ്പ് തുറന്ന് “സ്കൂൾ തന്ന കോഡ് ഉപയോഗിക്കുക” അമർത്തി ഈ QR സ്കാൻ ചെയ്യുക. ഈ കടലാസ് നിങ്ങൾക്ക് മാത്രമുള്ളതാണ്, മറ്റാർക്കും നൽകരുത്.</p>
<p>Open the ClassSync app, tap “Use a code from school” and scan this QR code. This slip is only for you, please do not pass it on.</p></div></div>
<p class="until"><span lang="ml">${esc(ml)} വരെ ഒരു തവണ ഉപയോഗിക്കാം.</span> Works once, until ${esc(en)}.</p></section>`;
}

export function joinSlipsHtml(rows: JoinSlip[], school: string, title: string): string {
  return `<!doctype html><html lang="ml"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLE}</style></head><body><main>${rows
    .map((row) => slip(row, school))
    .join('')}</main></body></html>`;
}
