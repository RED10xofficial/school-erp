import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

/** Read, not imported: the screens pull in React Native. */
const read = (file: string) => readFileSync(fileURLToPath(new URL(file, import.meta.url).href), 'utf8');
const texts = { en: en as Record<string, string>, ml: ml as Record<string, string> };

describe('F46 — Concerns and reports (mobile)', () => {
  it('a message of the other person can be reported, one’s own cannot', () => {
    const chat = read('../chat/ChatThreadScreen.tsx');
    expect(chat.indexOf('if (mine) {')).toBeLessThan(chat.indexOf('onPress={() => offerReport(item)}'));
  });

  it('both sides see when the principal read the chat, and "My data" lists it', () => {
    expect(read('../chat/ChatThreadScreen.tsx')).toContain("t('chat.opened'");
    expect(read('../privacy/MyDataScreen.tsx')).toContain('view.chat_openings.map');
  });

  it('a family whose access is paused can still send a concern', () => {
    const nav = read('../../navigation/ParentNavigator.tsx');
    const outside = nav.slice(nav.indexOf('Open without a selected child'));
    expect(outside).toContain('name="Cases"');
    expect(outside).toContain('name="ConcernNew"');
    expect(read('../children/ParentSwitchScreen.tsx')).toContain('onOpenCases');
  });

  it('says who to call when a child is in danger, on both forms', () => {
    for (const form of ['ConcernFormScreen.tsx', 'ReportMessageScreen.tsx']) expect(read(form)).toContain("t('cases.danger')");
    for (const text of [texts.en, texts.ml]) expect(text['cases.danger']).toMatch(/112.*1098/);
  });

  it('every string exists in English and Malayalam, with the same values filled in', () => {
    const keys = Object.keys(texts.en).filter((k) => /^(cases|admin\.safety)\.|^chat\.opened$|^parent\.myData\.openings/.test(k));
    expect(keys.length).toBeGreaterThan(100);
    const values = (text: string) => (text.match(/{{\w+}}/g) ?? []).sort();
    for (const key of keys) {
      expect(texts.ml[key], `ml ${key}`).toBeTruthy();
      expect(values(texts.ml[key]!), key).toEqual(values(texts.en[key]!));
    }
    const api = read('../../api/cases.ts');
    for (const [name, kind, total] of [['CONCERN_TOPICS', 'concern', 7], ['REPORT_REASONS', 'report', 4]] as const) {
      const values = [...api.match(new RegExp(`${name} = \\[(.*)\\]`))![1]!.matchAll(/'(\w+)'/g)].map((m) => m[1]);
      expect(values).toHaveLength(total);
      for (const value of values) expect(texts.en[`cases.topic.${kind}.${value}`], value).toBeTruthy();
    }
    const admin = ['SafetyPage', 'CasesTab', 'CasePanel', 'ChatAccessTab', 'OpenedChatPanel', 'ChatMessages'];
    const sources = [
      ...['CasesScreen.tsx', 'ConcernFormScreen.tsx', 'ReportMessageScreen.tsx'],
      ...admin.map((name) => `../../../../admin/src/routes/${name}.tsx`),
    ].map(read);
    for (const [, key] of sources.join('').matchAll(/'((?:cases|admin\.safety)\.[\w.]+)'/g)) expect(texts.en[key!], key).toBeTruthy();
  });
});
