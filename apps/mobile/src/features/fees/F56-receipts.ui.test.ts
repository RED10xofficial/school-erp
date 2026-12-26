import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Read, not imported: the screens pull in React Native. */
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F56 — fee receipts (mobile)', () => {
  const row = read('FeePaymentRow.tsx');

  it('shares the receipt as a PDF and says so when that fails', () => {
    expect(row).toContain('sharePdf(html');
    expect(row).toContain("onError(t('parent.fees.receipt.error'))");
  });

  it('a cancelled payment stays in the list with its reason', () => {
    expect(row).toContain("r.kind === 'correction'");
    expect(row).toContain('reason: r.reason');
  });

  it('has the words for every method, reduction, return and inbox line in both languages', () => {
    const names = {
      'parent.fees.method': ['cash', 'upi', 'cheque', 'bank', 'online'],
      'parent.fees.concession': ['sibling', 'scholarship', 'staff_child', 'financial_help', 'waiver', 'other'],
      'parent.fees.return': ['refund', 'correction'],
      'parent.inbox.fee': ['added', 'overdue', 'paid', 'refund', 'correction'],
      'parent.fees.status': ['open', 'partial', 'paid', 'cancelled', 'nothingDue'],
    };
    const used = [...row.matchAll(/'(parent\.fees\.[a-zA-Z.]+)'/g)].map((m) => m[1]!);
    for (const key of [...used, ...Object.entries(names).flatMap(([group, all]) => all.map((name) => `${group}.${name}`))]) {
      for (const words of [en, ml] as Record<string, string>[]) expect(words[key], key).toBeTruthy();
    }
  });
});
