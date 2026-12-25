import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** Read, not imported: the screens pull in React Native. */
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F42 — Certificates (mobile)', () => {
  const list = read('CertificatesScreen.tsx');
  const form = read('CertificateFormScreen.tsx');

  it('open without a selected child, so a family that has left can still get a certificate', () => {
    const navigator = read('../../navigation/ParentNavigator.tsx');
    const afterStates = navigator.slice(navigator.indexOf('name="MyData"'));
    expect(afterStates.indexOf('</>')).toBeLessThan(afterStates.indexOf('name="Certificates"'));
    expect(list + form).not.toContain('useSelectedChild');
    expect(read('../children/ParentSwitchScreen.tsx')).toContain('onPress={onOpenCertificates}');
    expect(read('../settings/ParentMoreScreen.tsx')).toContain('onPress={onOpenCertificates}');
  });

  it('a tapped alert opens the list without selecting the child, who may have left', () => {
    const taps = read('../notifications/usePush.ts');
    expect(taps).toContain("const WITHOUT_CHILD: AlertScreen[] = ['requests', 'certificates']");
    expect(taps).toContain('!WITHOUT_CHILD.includes(target)');
  });

  it('never sends a certificate the chosen child cannot have', () => {
    expect(form).toContain('type && types.includes(type) ? type : types[0]');
    expect(form).toContain('type: chosenType');
  });

  it('every string exists in English and Malayalam', () => {
    const keys = [...(list + form).matchAll(/'((?:parent\.)?certificates\.[a-zA-Z_.]+)'/g)].map((m) => m[1]!);
    for (const type of ['bonafide', 'conduct', 'fee', 'transfer']) {
      keys.push(`certificates.type.${type}`, `parent.certificates.hint.${type}`);
    }
    for (const s of ['open', 'issued', 'refused', 'cancelled', 'withdrawn']) keys.push(`certificates.status.${s}`);
    for (const e of ['cancel', 'share', 'send', 'ALREADY_OPEN', 'TOO_MANY_OPEN']) {
      keys.push(`parent.certificates.error.${e}`);
    }
    expect(keys.length).toBeGreaterThan(30);
    for (const key of keys) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });
});
