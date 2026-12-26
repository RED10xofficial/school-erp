import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import en from '../../../../../packages/i18n/src/locales/en/common.json';
import ml from '../../../../../packages/i18n/src/locales/ml/common.json';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const read = (relativePath: string) => readFileSync(path.join(__dirname, relativePath), 'utf8');

describe('F15 — Parent bus (mobile)', () => {
  const screen = read('ParentBusScreen.tsx');
  const sheet = read('BusRequestSheet.tsx');

  it('[AC 1/5] a child not on the bus only gets the join request; route options load for bus children only', () => {
    expect(screen).toContain("setSheet('join')");
    expect(screen).toMatch(/enrolment \? \(\s*<View style=\{styles\.actions\}>/);
    expect(sheet).toContain("type !== 'change_stop' && type !== 'change_route'");
  });

  it('[AC 2] shows route, stop, times and the office-set status', () => {
    expect(screen).toContain('route.service_status');
    expect(screen).toContain('route.status_note');
    expect(screen).toContain('stopTimeLine(enrolment.stop, t)');
  });

  it('[AC 3] offers join, change stop, change route, new stop and leave requests', () => {
    for (const type of ['join', 'change_stop', 'change_route', 'new_stop', 'leave']) {
      expect(screen).toContain(`setSheet('${type}')`);
    }
  });

  it('[AC 4, F60] the phone is never asked where it is: a place is typed, and shown on a map only by choice', () => {
    for (const source of [screen, sheet]) {
      expect(source).not.toMatch(/latitude|longitude|expo-location|MapView/);
    }
    expect(sheet).toContain('place_text');
    expect(sheet).toContain('mapOpen && spot ? { place: spot }');
  });

  it('[AC 6] frozen access shows a notice', () => {
    expect(screen).toContain("frozenMessage={t('parent.bus.frozen')}");
  });

  it('[AC 7] a request another guardian already sent is explained', () => {
    expect(screen).toContain('parent.bus.sentToast.joined');
  });

  it('Bus is a parent tab', () => {
    const tabs = read('../../navigation/tabs.ts');
    const nav = read('../../navigation/ParentTabsNavigator.tsx');
    expect(tabs).toContain("route: 'Bus'");
    expect(nav).toContain('<Tab.Screen name="Bus"');
  });

  it('every bus string exists in English and Malayalam', () => {
    const source = screen + sheet;
    const keys = [...source.matchAll(/'(parent\.bus\.[a-zA-Z_.]+)'/g)].map((m) => m[1]!);
    for (const type of ['join', 'change_stop', 'change_route', 'new_stop', 'leave']) {
      keys.push(`parent.bus.request.title.${type}`, `parent.bus.request.intro.${type}`, `parent.bus.request.type.${type}`);
    }
    for (const s of ['open', 'approved', 'rejected', 'superseded']) keys.push(`parent.bus.request.status.${s}`);
    for (const s of ['normal', 'delayed', 'breakdown', 'route_changed', 'not_running']) keys.push(`parent.bus.service.${s}`);
    expect(keys.length).toBeGreaterThan(30);
    for (const key of keys) {
      expect((en as Record<string, string>)[key], `en ${key}`).toBeTruthy();
      expect((ml as Record<string, string>)[key], `ml ${key}`).toBeTruthy();
    }
  });
});
