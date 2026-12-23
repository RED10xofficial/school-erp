import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Read, not imported: the API client pulls in React Native. */
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F16 — Parent AI helper (mobile)', () => {
  const screen = read('ParentAiScreen.tsx');

  it('[AC 1] asks only when a topic is pressed', () => {
    expect(screen).not.toContain('useEffect');
    expect(screen.match(/askAiMobile\(/g)).toHaveLength(1);
    expect(screen).toContain('onPress={() => void ask(topic)}');
  });

  it('[AC 2/3] only the primary guardian gets the agree button; others are told to wait', () => {
    expect(screen).toContain('!agreed && view.is_primary_guardian');
    expect(screen).toContain('!agreed && !view.is_primary_guardian');
  });

  it('[AC 4] has no free-text box', () => {
    expect(screen).not.toMatch(/TextField|TextInput/);
  });

  it('[AC 6] the primary guardian can withdraw, and frozen access shows a notice', () => {
    expect(screen).toContain('withdrawAiConsentMobile');
    expect(screen).toContain("frozenMessage={t('parent.ai.frozen')}");
  });

  it('[AC 9] logs nothing', () => {
    expect(screen + read('../../api/ai.ts')).not.toContain('console.');
  });

  it('a new child gets a fresh screen, so a reply never shows for the wrong child', () => {
    expect(read('../../navigation/ParentTabsNavigator.tsx')).toContain('<ParentAiScreen key={child.student_id}');
    expect(read('../../navigation/tabs.ts')).toContain("route: 'Ai'");
  });

  it('the floating robot can be closed and brought back', () => {
    const launcher = read('AiRobotLauncher.tsx');
    expect(launcher).toContain('setRobotClosed(true)');
    expect(launcher).toContain('setRobotClosed(false)');
    // SecureStore rejects keys with characters such as a colon.
    expect(read('robot-visibility.ts')).toMatch(/STORAGE_KEY = '[\w.-]+'/);
  });

  it('every string exists in English and Malayalam', () => {
    const keys = [...(screen + read('AiRobotLauncher.tsx')).matchAll(/'(parent\.ai\.[a-zA-Z_.]+)'/g)].map((m) => m[1]!);
    const topics = [...read('../../api/ai.ts').match(/AI_TOPICS = \[(.*?)\]/)![1]!.matchAll(/'(\w+)'/g)].map((m) => m[1]!);
    expect(topics).toHaveLength(4);
    keys.push('parent.tab.ai', ...topics.map((topic) => `parent.ai.topic.${topic}`));
    expect(keys.length).toBeGreaterThan(20);
    for (const key of keys) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });
});
