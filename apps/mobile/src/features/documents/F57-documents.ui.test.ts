import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import type { ChildToday } from '../../api/inbox';
import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';
import { todayRows } from '../dashboard/today-rows';
import { targetOf } from '../inbox/inbox-pages';

const src = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url).href), 'utf8');
const EN = en as Record<string, string>;
const ML = ml as Record<string, string>;

describe('F57 documents (phone)', () => {
  it('has every text in both languages, also those of the office', () => {
    const office = ['DocumentsPage', 'DocumentRequestsTab', 'DocumentAskPanel', 'DocumentRequestPanel', 'DocumentCheck', 'HandbookTab', 'StudentDocumentsSection']
      .map((n) => src(`../../../../admin/src/routes/${n}.tsx`));
    const all = [src('DocumentsScreen.tsx'), src('SendDocumentScreen.tsx'), ...office].join('\n');
    const keys = [...all.matchAll(/'((?:parent\.documents|admin\.documents|admin\.handbook|files)\.[a-zA-Z._]+)'/g)].map((m) => m[1]!);
    for (const s of ['missing', 'sent', 'accepted', 'returned']) {
      keys.push(`parent.documents.status.${s}`, `admin.documents.status.${s}`, `admin.documents.count.${s}`, `admin.documents.filter.${s}`);
    }
    for (const k of ['1', '6', '12', '36', 'leave']) keys.push(`parent.documents.keep.${k}`, `admin.documents.keep.${k}`);
    for (const type of ['birth', 'transfer', 'vaccination', 'marks', 'photo', 'address', 'other']) keys.push(`documents.type.${type}`);
    for (const k of ['all', 'class', 'division', 'student']) keys.push(`admin.documents.audience.${k}`);
    for (const k of ['NO_CHILDREN', 'NO_AADHAAR', 'BAD_DATE', 'CHANGED', 'CLOSED', 'TOO_MANY', 'save']) keys.push(`admin.documents.error.${k}`);
    for (const k of ['filter.all', 'tab.requests', 'tab.handbook', 'empty.open', 'empty.closed', 'confirm.remind', 'confirm.close', 'remind', 'close', 'field.class', 'field.division']) {
      keys.push(`admin.documents.${k}`);
    }
    keys.push('parent.inbox.alert.document_asked', 'parent.inbox.alert.document_returned');
    expect(keys.length).toBeGreaterThan(80);
    for (const key of keys) {
      expect(EN[key], key).toBeTruthy();
      expect(ML[key], key).toMatch(/[\u0D00-\u0D7F]{3}/);
    }
  });

  it('the home page says how many are still to send, and when the last day has passed', () => {
    const data: ChildToday = {
      today: '2026-07-01', homework: { count: 0, items: [] }, bus: null, events: [], meetings: [], fees: null, new_count: 0,
      documents: { count: 2, due_on: '2026-07-02' },
    };
    const t = (key: string, values: Record<string, unknown> = {}) =>
      (EN[key] ?? key).replace(/{{(\w+)}}/g, (_, name: string) => String(values[name]));
    expect(todayRows(data, t, 'en')).toMatchObject([{ target: 'Documents', title: 'Documents to send: 2', urgent: false }]);
    expect(todayRows({ ...data, documents: { count: 1, due_on: '2026-06-30' } }, t, 'en')).toMatchObject([
      { urgent: true, lines: ['The last day has passed'] },
    ]);
    // An older server does not send it.
    expect(todayRows({ ...data, documents: undefined }, t, 'en')).toEqual([]);
  });

  it('a tapped alert opens the documents', () => {
    expect(src('../notifications/usePush.ts')).toContain("  'documents',");
    expect(src('../../navigation/ParentNavigator.tsx')).toContain("documents: 'Documents',");
    expect(targetOf({ id: 'a', kind: 'messages', at: '', pinned: false, is_new: true, type: 'alert', alert: 'document_returned' })).toBe('Documents');
  });
});
