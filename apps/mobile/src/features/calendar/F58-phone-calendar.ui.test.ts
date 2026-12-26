import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';
import { alertTextKey, targetOf } from '../inbox/inbox-pages';
import { daysEntry, timeEntry } from './phone-calendar';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F58 — Reminders and the phone calendar (mobile)', () => {
  const trip = { title: 'Trip', notes: '', from: '2027-01-12', to: '2027-01-13' };

  it('fills in whole days as each phone counts them', () => {
    const ios = daysEntry(trip, 'ios');
    expect([ios.startDate.getDate(), ios.endDate.getDate(), ios.endDate.getHours(), ios.allDay]).toEqual([12, 13, 0, true]);
    const android = daysEntry(trip, 'android');
    expect([android.startDate.toISOString(), android.endDate.toISOString()]).toEqual([
      '2027-01-12T00:00:00.000Z',
      '2027-01-14T00:00:00.000Z',
    ]);
  });

  it('fills in a booked time in Indian time', () => {
    const entry = timeEntry({ title: 'Meeting', notes: '', date: '2027-01-12', time: '10:15', minutes: 15 });
    expect([entry.startDate.toISOString(), entry.endDate.toISOString(), entry.allDay]).toEqual([
      '2027-01-12T04:45:00.000Z',
      '2027-01-12T05:00:00.000Z',
      false,
    ]);
  });

  it('opens the right page for each reminder', () => {
    const pages = { event_soon: 'Calendar', answer_soon: 'Calendar', meeting_soon: 'Meetings', document_soon: 'Documents' };
    for (const [alert, page] of Object.entries(pages)) {
      expect(targetOf({ type: 'alert', id: '1', at: '', is_new: false, alert } as never), alert).toBe(page);
      const key = alertTextKey(alert) as keyof typeof en;
      expect(en[key], key).toBeTruthy();
      expect(ml[key as keyof typeof ml], key).toBeTruthy();
    }
    expect(read('../notifications/usePush.ts')).toContain("'meetings'");
    expect(read('../../navigation/ParentNavigator.tsx')).toContain("meetings: 'Meetings'");
  });
});
