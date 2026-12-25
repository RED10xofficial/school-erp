import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROUTES = path.join(__dirname, '../../../../admin/src/routes');

describe('F41 — New school year (texts and marks list)', () => {
  it('shows the school year of older exams, which have the same names', () => {
    const source = readFileSync(path.join(__dirname, 'ParentMarksExamSection.tsx'), 'utf8');
    expect(source).toContain('`${exam.name} (${exam.school_year})`');
    expect(source).not.toContain('{exam.name}</Text>');
  });

  it('has every text of the office page in both languages', () => {
    const files = readdirSync(ROUTES).filter((f) => f.startsWith('SchoolYear'));
    expect(files.length).toBeGreaterThan(4);
    const used = files.flatMap((f) =>
      [...readFileSync(path.join(ROUTES, f), 'utf8').matchAll(/'(admin\.schoolYear\.[\w.]+)'/g)].map((m) => m[1]!),
    );
    expect(used.length).toBeGreaterThan(30);
    for (const texts of [en, ml] as Record<string, string>[]) {
      const missing = used.filter((key) => !(key in texts) && !(`${key}_other` in texts));
      expect(missing).toEqual([]);
    }
  });
});
