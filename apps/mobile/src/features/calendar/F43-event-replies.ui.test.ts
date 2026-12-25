import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';
import type { CalendarEvent, EventQuestion } from '../../api/calendar';
import { currentAnswer, eventNews } from './event-news';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Read, not imported: the screens pull in React Native. */
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

const event = (id: string, day: string, extra: Partial<CalendarEvent> = {}) =>
  ({ id, title: id, start_date: day, end_date: day, question: null, ...extra }) as CalendarEvent;
const question = (answer_by: string, reply: EventQuestion['reply'] = null, open = true): EventQuestion => ({
  kind: 'permission',
  answer_by,
  open,
  reply,
});
const yes = (outdated: boolean) => ({ answer: 'yes' as const, at: '', mine: true, outdated });

describe('F43 — Event replies (mobile)', () => {
  it('lists what waits for an answer first, then coming events that changed', () => {
    const cancelled = { note: '' };
    const rows = eventNews(
      [
        event('plain', '2026-12-20'),
        event('cancelled', '2026-12-19', { cancelled, question: question('2026-12-10', yes(false), false) }),
        event('past', '2026-11-01', { cancelled }),
        event('later', '2026-12-22', { question: question('2026-12-15') }),
        event('moved', '2026-12-30', { moved_from: { start_date: '2026-12-12', end_date: '2026-12-12' }, question: question('2026-12-09', yes(true)) }),
        event('answered', '2026-12-21', { question: question('2026-12-08', yes(false)) }),
        event('closed', '2026-12-21', { question: question('2026-11-30', null, false) }),
      ],
      '2026-12-01',
    );
    expect(rows.map((e) => e.id)).toEqual(['moved', 'later', 'cancelled']);
  });

  it('does not count an answer for the old dates, and works with an older server', () => {
    expect(currentAnswer(event('a', '2026-12-20', { question: question('2026-12-10', yes(true)) }))).toBeNull();
    expect(currentAnswer(event('a', '2026-12-20', { question: question('2026-12-10', yes(false)) }))?.answer).toBe('yes');
    const { question: _none, ...old } = event('a', '2026-12-20');
    void _none;
    expect(eventNews([old], '2026-12-01')).toEqual([]);
  });

  it('every string exists in English and Malayalam', () => {
    const source = [
      ...readdirSync(__dirname).filter((f) => /\.tsx?$/.test(f) && !f.includes('.test.')).map(read),
      ...readdirSync(path.join(__dirname, '../../../../admin/src/routes'))
        .filter((f) => f.startsWith('Calendar'))
        .map((f) => read(`../../../../admin/src/routes/${f}`)),
    ].join('\n');
    const keys = [
      ...source.matchAll(/'((?:parent|teacher|common|calendar|admin|roster)\.[a-zA-Z._]+)'/g),
    ].map((m) => m[1]!);
    for (const kind of ['rsvp', 'permission'])
      keys.push(`calendar.question.kind.${kind}`, `parent.events.choice.${kind}.yes`, `parent.events.choice.${kind}.no`);
    for (const a of ['yes', 'no', 'none']) keys.push(`calendar.answer.${a}`);
    for (const c of ['BAD_ANSWER_BY', 'BAD_CLASSES', 'BAD_DATES', 'HAS_REPLIES', 'CANCELLED', 'OVER', 'create', 'delete', 'save'])
      keys.push(`admin.calendar.error.${c}`);
    keys.push('parent.notifications.kind.events', 'parent.notifications.hint.events');
    const missing = [...new Set(keys)].filter((k) => !(k in en) || !(k in ml));
    expect(keys.length).toBeGreaterThan(60);
    expect(missing).toEqual([]);
  });
});
