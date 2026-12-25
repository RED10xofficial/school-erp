/**
 * F37 — the printed report card. The phone and the office's browser both turn this page into a PDF,
 * so the two look the same and Malayalam letters are drawn by the device.
 */
import { MAX_MARK, type PrintableCard, type ReportSettings } from './report-card-store';

export type PrintLanguage = 'en' | 'ml';

const LABELS = {
  en: {
    title: 'Report card',
    draft: 'Draft, not approved',
    name: 'Name',
    admission: 'Admission number',
    class: 'Class',
    exam: 'Exam',
    year: 'School year',
    subject: 'Subject',
    marks: 'Marks',
    outOf: 'Out of',
    remark: "Teacher's remark",
    total: 'Total',
    percent: 'Percentage',
    attendance: 'Attendance',
    days: (present: number, marked: number) => `${present} of ${marked} days`,
    noMark: 'A dash means no mark was given. That subject is left out of the total.',
    other: 'Beyond exams',
    area: 'Area',
    grade: 'Grade',
    gradeNote: 'A is the highest grade. A dash means no grade was given.',
    approved: 'Approved by the principal',
    parent: "Parent's signature",
  },
  ml: {
    title: 'പ്രോഗ്രസ് റിപ്പോർട്ട്',
    draft: 'കരട്, അംഗീകരിച്ചിട്ടില്ല',
    name: 'പേര്',
    admission: 'അഡ്മിഷൻ നമ്പർ',
    class: 'ക്ലാസ്',
    exam: 'പരീക്ഷ',
    year: 'അധ്യയന വർഷം',
    subject: 'വിഷയം',
    marks: 'മാർക്ക്',
    outOf: 'ആകെ മാർക്ക്',
    remark: 'അധ്യാപകരുടെ അഭിപ്രായം',
    total: 'ആകെ',
    percent: 'ശതമാനം',
    attendance: 'ഹാജർ',
    days: (present: number, marked: number) => `${marked} ദിവസത്തിൽ ${present} ദിവസം`,
    noMark: 'വര (–) ഉള്ള വിഷയത്തിന് മാർക്ക് നൽകിയിട്ടില്ല. അത് ആകെ മാർക്കിൽ ചേർത്തിട്ടില്ല.',
    other: 'പരീക്ഷയ്ക്ക് പുറമേ',
    area: 'മേഖല',
    grade: 'ഗ്രേഡ്',
    gradeNote: 'A ആണ് ഏറ്റവും ഉയർന്ന ഗ്രേഡ്. വര (–) എന്നാൽ ഗ്രേഡ് നൽകിയിട്ടില്ല.',
    approved: 'പ്രിൻസിപ്പൽ അംഗീകരിച്ചത്',
    parent: 'രക്ഷിതാവിന്റെ ഒപ്പ്',
  },
};

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (text: string) => text.replace(/[&<>"']/g, (c) => ENTITIES[c]!);

export function dateLabel(iso: string, language: PrintLanguage): string {
  return new Date(iso).toLocaleDateString(language === 'ml' ? 'ml-IN' : 'en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  });
}

export const PRINT_STYLE = `
@page { size: A4; margin: 16mm; }
* { box-sizing: border-box; }
body { margin: 0; color: #111; font: 12pt/1.45 -apple-system, "Noto Sans", "Noto Sans Malayalam", "Malayalam Sangam MN", Roboto, "Segoe UI", sans-serif; }
article { break-after: page; }
article:last-child { break-after: auto; }
header { text-align: center; border-bottom: 2px solid #0d6b5c; padding-bottom: 10pt; margin-bottom: 14pt; }
h1 { font-size: 18pt; margin: 0; }
h2 { font-size: 14pt; margin: 8pt 0 0; color: #0d6b5c; }
h3 { font-size: 12pt; margin: 16pt 0 6pt; color: #0d6b5c; break-after: avoid; }
header p { margin: 2pt 0 0; }
.draft { display: inline-block; margin-top: 8pt; padding: 2pt 10pt; border: 1.5px solid #b42318; color: #b42318; font-weight: 600; }
dl { display: grid; grid-template-columns: 1fr 1fr; gap: 6pt 16pt; margin: 0 0 14pt; }
dt { font-size: 9.5pt; color: #555; }
dd { margin: 0; font-weight: 600; overflow-wrap: anywhere; }
table { width: 100%; border-collapse: collapse; }
th, td { border: 1px solid #999; padding: 6pt 8pt; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
th:first-child, td:first-child { width: 32%; overflow-wrap: break-word; }
th { background: #eef5f3; font-size: 10.5pt; }
tr { break-inside: avoid; }
.n { text-align: right; white-space: nowrap; }
.sum td { font-weight: 700; }
.note { font-size: 9.5pt; color: #555; margin: 6pt 0 0; }
footer { display: flex; justify-content: space-between; gap: 24pt; margin-top: 40pt; break-inside: avoid; }
footer div { flex: 1; border-top: 1px solid #111; padding-top: 4pt; font-size: 10.5pt; }
footer strong { display: block; }
`;

function gradesHtml({ grades }: PrintableCard, language: PrintLanguage): string {
  if (!grades?.length) return '';
  const t = LABELS[language];
  const rows = grades.map((g) => `<tr><td>${esc(g.name)}</td><td>${g.grade ?? '–'}</td></tr>`);
  return `<h3>${t.other}</h3>
<table>
<thead><tr><th>${t.area}</th><th>${t.grade}</th></tr></thead>
<tbody>
${rows.join('\n')}
</tbody>
</table>
<p class="note">${t.gradeNote}</p>`;
}

function cardHtml(card: PrintableCard, settings: ReportSettings, language: PrintLanguage): string {
  const t = LABELS[language];
  const remarks = card.subjects.some((s) => s.remark);
  const field = (name: string, value: string) => `<div><dt>${name}</dt><dd>${esc(value)}</dd></div>`;
  const rows = card.subjects.map(
    (s) =>
      `<tr><td>${esc(s.subject_name)}</td><td class="n">${s.score ?? '–'}</td><td class="n">${MAX_MARK}</td>` +
      `${remarks ? `<td>${esc(s.remark)}</td>` : ''}</tr>`,
  );
  const blank = remarks ? '<td></td>' : '';
  return `<article>
<header>
${settings.school_name ? `<h1>${esc(settings.school_name)}</h1>` : ''}
${settings.address ? `<p>${esc(settings.address)}</p>` : ''}
<h2>${t.title}</h2>
${card.approved_at ? '' : `<div class="draft">${t.draft}</div>`}
</header>
<dl>
${field(t.name, card.student_name)}
${field(t.admission, card.admission_no)}
${field(t.class, card.class_label)}
${field(t.exam, card.exam_name)}
${field(t.year, card.school_year)}
${card.attendance ? field(t.attendance, `${t.days(card.attendance.present, card.attendance.marked)} (${card.attendance.percent}%)`) : ''}
</dl>
<table>
<thead><tr><th>${t.subject}</th><th class="n">${t.marks}</th><th class="n">${t.outOf}</th>${remarks ? `<th>${t.remark}</th>` : ''}</tr></thead>
<tbody>
${rows.join('\n')}
${card.percent === null ? '' : `<tr class="sum"><td>${t.total}</td><td class="n">${card.total}</td><td class="n">${card.out_of}</td>${blank}</tr>
<tr class="sum"><td>${t.percent}</td><td class="n" colspan="2">${card.percent}%</td>${blank}</tr>`}
</tbody>
</table>
${card.subjects.some((s) => s.score === null) ? `<p class="note">${t.noMark}</p>` : ''}
${gradesHtml(card, language)}
<footer>
<div>${card.approved_at ? `<strong>${esc(card.approved_by_name)}</strong>${t.approved}, ${dateLabel(card.approved_at, language)}` : '&nbsp;'}</div>
<div>${t.parent}</div>
</footer>
</article>`;
}

export function reportCardsHtml(cards: PrintableCard[], settings: ReportSettings, language: PrintLanguage): string {
  const first = cards[0]!;
  // The browser offers the title as the file name.
  const title = [LABELS[language].title, cards.length === 1 ? first.student_name : first.class_label, first.exam_name].join(' - ');
  return `<!DOCTYPE html>
<html lang="${language}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>${PRINT_STYLE}</style></head>
<body>
${cards.map((card) => cardHtml(card, settings, language)).join('\n')}
</body>
</html>`;
}
