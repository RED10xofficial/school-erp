/** F43 — the list for the day of the event, with a box to tick for each child who comes. */
import { dateLabel, esc, PRINT_STYLE, type PrintLanguage } from '../exams/report-card-html';
import type { EventQuestion } from './calendar-store';
import type { ReplyRow } from './event-replies';

const LABELS = {
  en: {
    title: { rsvp: 'Who is coming', permission: 'Permission list' },
    group: { yes: 'Yes', no: 'No', none: 'No answer yet' },
    student: 'Student',
    admission: 'Admission number',
    answeredBy: 'Answered by',
    here: 'Here',
    cancelled: 'Cancelled',
    outdated: 'Answered before the date changed',
    nobody: 'Nobody',
  },
  ml: {
    title: { rsvp: 'ആരൊക്കെ വരും', permission: 'അനുമതി പട്ടിക' },
    group: { yes: 'അതെ', no: 'ഇല്ല', none: 'ഇതുവരെ മറുപടിയില്ല' },
    student: 'വിദ്യാർത്ഥി',
    admission: 'അഡ്മിഷൻ നമ്പർ',
    answeredBy: 'മറുപടി നൽകിയത്',
    here: 'എത്തി',
    cancelled: 'റദ്ദാക്കി',
    outdated: 'തീയതി മാറുന്നതിന് മുമ്പ് മറുപടി നൽകി',
    nobody: 'ആരുമില്ല',
  },
};

const STYLE = `${PRINT_STYLE}
h3 { font-size: 12pt; margin: 14pt 0 6pt; break-after: avoid; }
th:first-child, td:first-child { width: 34%; }
.here { width: 11%; }
`;

type Event = {
  title: string;
  start_date: string;
  end_date: string;
  question: EventQuestion | null;
  cancelled: { note: string } | null;
};

export function eventRepliesHtml(
  event: Event,
  rows: ReplyRow[],
  school: { school_name: string; address: string },
  language: PrintLanguage,
): string {
  const t = LABELS[language];
  const day = (iso: string) => dateLabel(iso, language);
  const table = (group: 'yes' | 'no' | 'none') => {
    const own = rows.filter((r) => (r.answer ?? 'none') === group);
    if (own.length === 0) return `<h3>${t.group[group]}: 0</h3>`;
    const lines = own.map((r) => {
      const by = r.answered_at ? `${esc(r.answered_by ?? '')}, ${day(r.answered_at)}` : r.outdated ? t.outdated : '';
      return (
        `<tr><td>${esc(r.name)}<br>${esc(r.class_label)}</td><td>${esc(r.admission_no)}</td><td>${by}</td>` +
        `${group === 'yes' ? '<td class="here"></td>' : ''}</tr>`
      );
    });
    return `<h3>${t.group[group]}: ${own.length}</h3>
<table>
<thead><tr><th>${t.student}</th><th>${t.admission}</th><th>${t.answeredBy}</th>${group === 'yes' ? `<th class="here">${t.here}</th>` : ''}</tr></thead>
<tbody>
${lines.join('\n')}
</tbody>
</table>`;
  };
  const dates = event.start_date === event.end_date ? day(event.start_date) : `${day(event.start_date)} – ${day(event.end_date)}`;
  const title = t.title[event.question?.kind ?? 'rsvp'];
  return `<!doctype html>
<html lang="${language}">
<head><meta charset="utf-8"><title>${esc(`${title} - ${event.title}`)}</title><style>${STYLE}</style></head>
<body><article>
<header>
${school.school_name ? `<h1>${esc(school.school_name)}</h1>` : ''}
<h2>${title}</h2>
<p>${esc(event.title)}, ${dates}</p>
${event.cancelled ? `<div class="draft">${t.cancelled}</div>` : ''}
</header>
${table('yes')}
${table('no')}
${table('none')}
</article></body></html>`;
}
