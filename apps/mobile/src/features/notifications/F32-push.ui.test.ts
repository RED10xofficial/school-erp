import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Read, not imported: the screens pull in React Native. */
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F32 — Phone notifications (mobile)', () => {
  const screen = read('NotificationsScreen.tsx');
  const hooks = read('usePush.ts');

  it('asks only after the privacy notice, and once', () => {
    const navigator = read('../../navigation/ParentNavigator.tsx');
    expect(navigator.match(/usePushRegistration\(\)/g)).toHaveLength(1);
    expect(navigator).toContain('name="Tabs" component={TabsRoute}');
    expect(hooks.indexOf('if (asked) return')).toBeGreaterThan(0);
    expect(hooks.indexOf('if (asked) return')).toBeLessThan(hooks.indexOf('Alert.alert('));
  });

  it('a stand-in phone id is never used outside development', () => {
    expect(read('../../lib/push.ts')).toContain('__DEV__ ? standInToken() : null');
  });

  it('every string exists in English and Malayalam', () => {
    const keys = [...(screen + hooks).matchAll(/'(parent\.notifications\.[a-zA-Z.]+)'/g)].map((m) => m[1]!);
    for (const kind of ['attendance', 'bus', 'requests', 'health', 'events', 'chat', 'homework']) {
      keys.push(`parent.notifications.kind.${kind}`, `parent.notifications.hint.${kind}`);
    }
    expect(keys.length).toBeGreaterThan(15);
    for (const key of keys) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });
});
