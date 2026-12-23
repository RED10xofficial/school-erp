import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Read, not imported: the screens pull in React Native. */
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F28 — Privacy notice and consents (mobile)', () => {
  const gate = read('PrivacyNoticeGate.tsx');
  const screen = read('ParentPrivacyScreen.tsx');
  const notice = read('PrivacyNotice.tsx');
  const hook = read('useParentPrivacy.ts');
  const navigator = read('../../navigation/ParentNavigator.tsx');

  it('shows the notice instead of the tabs until the primary guardian decides', () => {
    expect(navigator.indexOf('noticeDue ?')).toBeGreaterThan(0);
    expect(navigator.indexOf('noticeDue ?')).toBeLessThan(navigator.indexOf('name="Tabs"'));
    expect(hook).toContain("view.is_primary_guardian && core != null && core.status !== 'accepted'");
  });

  it('the notice can be read in both languages, and can be refused or left', () => {
    expect(notice).toContain('<LanguageSwitcher />');
    expect(gate).toContain('onPress={confirmRefuse}');
    expect(gate).toContain('signOut()');
  });

  it('agreeing in the notice covers core only', () => {
    expect(gate.match(/decide\((\w+), true\)/g)).toEqual(['decide(core, true)']);
  });

  it('optional consents are withdrawn in one press; only core asks first', () => {
    expect(screen).toContain("if (state.purpose !== 'core') return void decide(state, false);");
  });

  it('every string exists in English and Malayalam', () => {
    const source = gate + screen + notice + hook;
    const keys = [...source.matchAll(/'(parent\.[a-zA-Z_.]+)'/g)].map((m) => m[1]!);
    for (const purpose of ['core', 'photos', 'ai', 'marketing']) {
      keys.push(`parent.privacy.purpose.${purpose}.title`, `parent.privacy.purpose.${purpose}.body`);
    }
    for (const status of ['accepted', 'withdrawn', 'none']) keys.push(`parent.privacy.status.${status}`);
    expect(keys.length).toBeGreaterThan(35);
    for (const key of keys) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });
});
