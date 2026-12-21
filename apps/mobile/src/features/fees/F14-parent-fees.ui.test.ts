import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { formatInr } from '../../lib/money';
import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F14 — Parent fees (mobile)', () => {
  const screen = read('ParentFeesScreen.tsx');
  const sheet = read('DummyCheckoutSheet.tsx');

  it('formats paise as rupees with Indian grouping', () => {
    expect(formatInr(0)).toBe('₹0');
    expect(formatInr(250000)).toBe('₹2,500');
    expect(formatInr(12345678950)).toBe('₹12,34,56,789.50');
    expect(formatInr(5)).toBe('₹0.05');
  });

  it('[AC 2] Pay starts a checkout and the dummy popup reports success or failure', () => {
    expect(screen).toContain('startFeeCheckoutMobile');
    expect(screen).toContain("finish('success')");
    expect(screen).toContain("finish('failure')");
    expect(sheet).toContain('parent.fees.checkout.testBody');
    expect(sheet).toContain('parent.fees.checkout.simulateFailure');
  });

  it('[AC 5] frozen access shows a notice instead of dues', () => {
    expect(screen).toContain('frozenMessage={t(\'parent.fees.frozen\')}');
  });

  it('[AC 7/9] refund and failure outcomes are explained to the parent', () => {
    expect(screen).toContain('parent.fees.refundNotice');
    expect(screen).toContain('parent.fees.error.failed');
  });

  it('Pay button only shows while online payment is available', () => {
    expect(screen).toContain('owes && onlineAvailable');
    expect(screen).toContain('parent.fees.payAtOffice');
  });

  it('Fees is a real tab now, and the home quick link opens it', () => {
    const tabs = read('../../navigation/tabs.ts');
    const nav = read('../../navigation/ParentTabsNavigator.tsx');
    expect(tabs).not.toMatch(/route: 'Fees'.*comingSoon/);
    expect(nav).toContain("navigation.navigate('Fees')");
  });

  it('every fees string exists in English and Malayalam', () => {
    const keys = [...(screen + sheet).matchAll(/'(parent\.fees\.[a-zA-Z.]+)'/g)].map((m) => m[1]!);
    expect(keys.length).toBeGreaterThan(10);
    for (const key of keys) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });
});
