import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parentInboxPath } from '../../api/inbox-query';
import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

const INBOX_KEYS = [
  'parent.announce.search.label',
  'parent.announce.search.placeholder',
  'parent.announce.filter.all',
  'parent.announce.filter.general',
  'parent.announce.filter.marks',
  'parent.announce.resultCount',
  'parent.announce.noMatch',
  'parent.announce.clearFilters',
  'parent.announce.loadMore',
];

describe('F21 — Parent announce inbox (mobile)', () => {
  const screen = read('ParentAnnouncementsScreen.tsx');

  it('[AC 1] pages with Load more', () => {
    expect(screen).toContain('inbox.hasMore');
    expect(screen).toContain('parent.announce.loadMore');
  });

  it('[AC 2] debounced keyword search box', () => {
    expect(screen).toContain('useDebouncedValue');
    expect(screen).toContain('parent.announce.search.label');
  });

  it('[AC 3] All / General / Marks filter and a way back from an empty result', () => {
    expect(screen).toContain('SegmentedControl');
    for (const key of ['filter.all', 'filter.general', 'filter.marks', 'clearFilters']) {
      expect(screen).toContain(`parent.announce.${key}`);
    }
  });

  it('[AC 4] home teaser opens the inbox', () => {
    const home = read('../dashboard/ParentHomeScreen.tsx');
    expect(home).toContain('onOpenAnnouncements');
  });

  it('every new string exists in English and Malayalam', () => {
    for (const key of INBOX_KEYS) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });

  it('builds the request query from search, type and cursor', () => {
    expect(parentInboxPath({ q: '  onam ', type: 'marks', cursor: 'abc', limit: 20 })).toBe(
      '/v1/linked-contact/announcements?q=onam&type=marks&cursor=abc&limit=20',
    );
    expect(parentInboxPath({ q: '', type: 'all' })).toBe('/v1/linked-contact/announcements');
  });
});
