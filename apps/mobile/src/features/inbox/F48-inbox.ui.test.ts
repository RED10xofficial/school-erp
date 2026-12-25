import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import type { ChildToday, InboxItem } from '../../api/inbox';
import { INBOX_KINDS } from '../../api/inbox-query';
import { todayRows } from '../dashboard/today-rows';
import { alertTextKey, KNOWN_ALERTS, targetOf } from './inbox-pages';
import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (file: string) => readFileSync(path.join(here, file), 'utf8');
const texts = { en, ml } as unknown as Record<string, Record<string, string>>;

/** Fails on a missing text or value, which the app would show as a raw key. */
const translate = (lang: string) => (key: string, values: Record<string, unknown> = {}) => {
  const text = texts[lang]![key] ?? texts[lang]![`${key}_${values.count === 1 ? 'one' : 'other'}`];
  expect(text, `${lang} ${key}`).toBeTruthy();
  return text!.replace(/{{(\w+)}}/g, (_, name: string) => {
    expect(values[name], `${key} ${name}`).toBeDefined();
    return String(values[name]);
  });
};

const nothing: ChildToday = {
  today: '2026-07-01',
  homework: { count: 0, items: [] },
  bus: null,
  events: [],
  meetings: [],
  fees: null,
  new_count: 0,
};
const bus = {
  route_name: 'Route 1',
  service_status: 'normal' as const,
  stop_name: 'Church',
  pickup_time: '08:05',
  drop_time: '16:10',
  ride: null,
  trip: null,
};

describe('F48 — inbox and today', () => {
  it('has a text and a page for every alert the server keeps', () => {
    const source = read('../../../../api/src/modules/push/notify.ts');
    const table = source.slice(source.indexOf('const TEXTS = {'), source.indexOf('} satisfies Record<'));
    const sent = [...table.matchAll(/^ {2}(\w+): \{$/gm)].map((m) => m[1]!).filter((a) => !a.startsWith('bus_near_'));
    expect(sent.length).toBeGreaterThan(15);
    expect([...sent].sort()).toEqual([...KNOWN_ALERTS].sort());
    for (const lang of ['en', 'ml']) for (const a of [...sent, 'unheard_of']) translate(lang)(alertTextKey(a));
    expect(targetOf({ type: 'alert', alert: 'unheard_of' } as InboxItem)).toBeNull();
    expect(targetOf({ type: 'alert', alert: 'case_answered' } as InboxItem)).toBe('Cases');
  });

  it('names every filter in both languages', () => {
    for (const lang of ['en', 'ml']) for (const kind of ['all', ...INBOX_KINDS]) translate(lang)(`parent.inbox.kind.${kind}`);
  });

  it('shows only the parts of today with something to say', () => {
    expect(todayRows(nothing, translate('en'), 'en')).toEqual([]);
    const full: ChildToday = {
      ...nothing,
      homework: { count: 5, items: [{ id: '1', title: 'Page 12', subject_name: 'Maths', due_on: '2026-07-02' }] },
      bus,
      events: [{ id: '1', title: 'Sports day', date: '2026-07-04' }],
      meetings: [{ id: '1', teacher_name: 'Anitha', date: '2026-07-01', time: '10:20' }],
      fees: { amount_paise: 6000000, overdue_paise: 12500, due_on: '2026-06-30' },
      new_count: 3,
    };
    const rows = todayRows(full, translate('en'), 'en');
    expect(rows.map((r) => r.target)).toEqual(['Inbox', 'Bus', 'Homework', 'Meetings', 'Calendar', 'Fees']);
    expect(rows[2]!.lines).toEqual(['Maths: Page 12 · tomorrow', 'And 4 more']);
    expect(rows[3]!.lines).toEqual(['Anitha · today, 10:20']);
    expect(rows[5]).toMatchObject({ title: 'Fees to pay: ₹60,000', lines: ['Overdue: ₹125'], urgent: true });
    expect(todayRows(full, translate('ml'), 'ml')).toHaveLength(6);
  });

  it('says where the bus is, and shows a problem first', () => {
    const row = (more: object) => todayRows({ ...nothing, bus: { ...bus, ...more } }, translate('en'), 'en')[0]!;
    const trip = { direction: 'morning' as const, skipped: false, stops_away: 3, expected: '08:12' };
    expect(row({ trip }).lines).toEqual(['3 stops before yours', 'Expected at about 08:12']);
    expect(row({ trip: { ...trip, stops_away: null } }).lines).toEqual(['The bus has been at your stop']);
    expect(row({ trip: { ...trip, skipped: true } })).toMatchObject({ urgent: true });
    expect(row({ service_status: 'delayed' })).toMatchObject({ title: 'School bus: Delayed', urgent: true });
    expect(row({}).lines).toHaveLength(2);
  });

  it('F51 — says first what the driver marked for the child', () => {
    const row = (more: object) => todayRows({ ...nothing, bus: { ...bus, ...more } }, translate('en'), 'en')[0]!;
    // 02:01 UTC is 07:31 at school, wherever the parent is.
    const at = '2026-07-01T02:01:00.000Z';
    const none = { on_at: null, off_at: null, missed_at: null };
    const trip = { direction: 'morning' as const, skipped: false, stops_away: null, expected: null };
    const on = { ...none, direction: 'morning' as const, state: 'on' as const, on_at: at };
    expect(row({ trip, ride: on }).lines).toEqual([
      'Your child got on the bus this morning at 07:31',
      'Back at 16:10 at Church',
    ]);
    expect(row({ trip, ride: { ...none, direction: 'morning', state: 'missed', missed_at: at } })).toMatchObject({ urgent: true });
    // Going home, the place of the bus still counts until the child is off it.
    const home = { ...trip, direction: 'afternoon' as const, stops_away: 2 };
    expect(row({ trip: home, ride: { ...on, direction: 'afternoon' } }).lines).toEqual([
      'Your child got on the bus home at 07:31',
      '2 stops before yours',
    ]);
    expect(row({ trip: home, ride: { ...on, state: 'off', off_at: at } }).lines).toContain('2 stops before yours');
    for (const lang of ['en', 'ml']) {
      for (const direction of ['morning', 'afternoon']) {
        for (const state of ['on', 'off', 'missed']) translate(lang)(`parent.bus.ride.${direction}.${state}`, { time: '07:31' });
      }
    }
  });

  it('puts the inbox next to Home, so it is in the dock on a narrow phone too', () => {
    expect(read('../../navigation/tabs.ts')).toMatch(/route: 'Home'[^\n]*\n\s*{ route: 'Inbox'/);
  });

  it('marks the inbox as read only when the whole list is shown', () => {
    expect(read('ParentInboxScreen.tsx')).toContain('const shownAt = filtering ? null : inbox.asOf;');
    expect(read('../dashboard/ParentHomeScreen.tsx')).toContain('<TodayCard');
  });
});
