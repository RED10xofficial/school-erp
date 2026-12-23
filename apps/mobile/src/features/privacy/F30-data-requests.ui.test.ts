import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Read, not imported: the screens pull in React Native. */
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F30 — Data requests (mobile)', () => {
  const list = read('DataRequestsScreen.tsx');
  const form = read('DataRequestFormScreen.tsx');
  const myData = read('MyDataScreen.tsx');
  const navigator = read('../../navigation/ParentNavigator.tsx');
  const picker = read('../children/ParentSwitchScreen.tsx');

  it('requests open without a selected child, so a paused family can still ask', () => {
    const afterStates = navigator.slice(navigator.indexOf('name="MyData"'));
    expect(afterStates.indexOf('</>')).toBeLessThan(afterStates.indexOf('name="DataRequests"'));
    expect(list + form).not.toContain('useSelectedChild');
    expect(picker).toContain('onPress={onOpenDataRequests}');
    expect(read('ParentPrivacyScreen.tsx')).toContain('onPress={onOpenRequests}');
  });

  it('offers erasure only where it is allowed', () => {
    expect(form).toContain("value !== 'erasure' || child?.can_erase");
    expect(form).toContain('type: chosenType');
  });

  it('F31 — a planned erasure shows its date and can be cancelled only before it starts', () => {
    expect(list).toContain("t('parent.dataRequests.eraseOn', { date: date(row.erase_on) })");
    expect(list).toContain("row.status === 'open' && !row.erasing");
  });

  it('F31 — an account closed while the app is open leaves no family data on screen', () => {
    const session = read('../../providers/SessionProvider.tsx');
    const ended = session.slice(session.indexOf('getQueryCache().subscribe'));
    expect(ended).toContain('error.status !== 401');
    expect(ended.indexOf('queryClient.clear()')).toBeLessThan(ended.indexOf('setState(next)'));
  });

  it('every string exists in English and Malayalam', () => {
    const source = list + form + myData;
    const keys = [...source.matchAll(/'(parent\.[a-zA-Z_.]+)'/g)].map((m) => m[1]!);
    for (const type of ['correction', 'erasure', 'complaint']) {
      for (const group of ['type', 'typeHint', 'details']) keys.push(`parent.dataRequests.${group}.${type}`);
    }
    for (const s of ['open', 'done', 'refused', 'cancelled']) keys.push(`parent.dataRequests.status.${s}`);
    for (const e of ['ALREADY_OPEN', 'TOO_MANY_OPEN', 'send']) keys.push(`parent.dataRequests.error.${e}`);
    for (const r of myData.match(/const RECORDS = \[(.*?)\]/s)![1]!.matchAll(/'(\w+)'/g)) {
      keys.push(`parent.myData.record.${r[1]}`);
    }
    expect(keys.length).toBeGreaterThan(50);
    for (const key of keys) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });
});
