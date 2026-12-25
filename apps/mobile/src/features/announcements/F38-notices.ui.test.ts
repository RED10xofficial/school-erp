import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F38 — school notices (mobile)', () => {
  const card = read('OfficeNoticeCard.tsx');

  it('records opening only when the notice is opened and not yet recorded', () => {
    expect(card).toContain('if (!open && !receipt?.read_at) save(false)');
  });

  it('asks for confirmation after opening, and shows when it fails', () => {
    expect(card).toContain('{open && waiting ? (');
    expect(card).toContain("announce.error.confirm");
  });

  it('is used for office notices by parents and teachers', () => {
    expect(read('../inbox/ParentInboxScreen.tsx')).toContain('notice.from_office ? (');
    expect(read('TeacherAnnounceListScreen.tsx')).toContain('<OfficeNoticeCard');
  });

  it('every new string exists in English and Malayalam', () => {
    const keys = [...card.matchAll(/'(announce\.[a-zA-Z.]+)'/g)].map((m) => m[1]!);
    expect(keys.length).toBeGreaterThan(7);
    for (const key of keys) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });
});
