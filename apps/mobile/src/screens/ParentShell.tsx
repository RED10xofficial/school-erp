import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ChildSwitcherChip } from '../components/ChildSwitcherChip';
import { GlassShellFrame } from '../components/GlassShellFrame';
import { MobileAmbientBackground } from '../components/MobileAmbientBackground';
import { ParentTabBar, type ParentTabId } from '../components/ParentTabBar';
import type { LinkedChildSummary, MeUser } from '../lib/api';
import {
  getMeMobile,
  listChildrenMobile,
  setActiveChildMobile,
} from '../lib/api';
import { getSessionToken } from '../lib/session';
import { ParentHomeScreen } from './ParentHomeScreen';
import { ParentAttendanceScreen } from './ParentAttendanceScreen';
import { ChildPickerSheet, ParentSwitchScreen } from './ParentSwitchScreen';
import { colors, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentShellProps = {
  user: MeUser;
  onLogout: () => void;
  onSessionRefresh: () => void;
};

type Gate = 'loading' | 'switch' | 'tabs';
type ParentScreen = 'home' | 'attendance';

export function ParentShell({ user, onLogout, onSessionRefresh }: ParentShellProps) {
  const { t } = useTranslation();
  const [gate, setGate] = useState<Gate>('loading');
  const [activeChild, setActiveChild] = useState<LinkedChildSummary | null>(null);
  const [multiChild, setMultiChild] = useState(false);
  const [searchEnabled, setSearchEnabled] = useState(false);
  const [tab, setTab] = useState<ParentTabId>('home');
  const [screen, setScreen] = useState<ParentScreen>('home');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [homeKey, setHomeKey] = useState(0);

  const applyChild = useCallback(
    (child: LinkedChildSummary) => {
      setActiveChild(child);
      setGate('tabs');
      setHomeKey((k) => k + 1);
      onSessionRefresh();
    },
    [onSessionRefresh],
  );

  useEffect(() => {
    let cancelled = false;

    async function bootstrap() {
      const token = await getSessionToken();
      if (!token) return;

      const me = await getMeMobile(token);
      const list = await listChildrenMobile(token);
      if (cancelled || !list.ok) {
        setGate('switch');
        return;
      }

      const page = list.body as {
        items: LinkedChildSummary[];
        total_active: number;
        search_enabled: boolean;
      };
      setMultiChild(page.total_active > 1);
      setSearchEnabled(page.search_enabled);

      const activeId =
        me.ok && me.body.user?.active_student_id
          ? me.body.user.active_student_id
          : null;

      if (activeId) {
        const match = page.items.find((i) => i.student_id === activeId);
        if (match) {
          applyChild(match);
          return;
        }
      }

      if (page.total_active === 1 && page.items[0]) {
        // AC 1: single active link — auto-select and skip switcher
        const pick = await setActiveChildMobile(token, page.items[0].student_id);
        if (!cancelled && pick.ok) {
          applyChild(page.items[0]);
          return;
        }
      }

      if (!cancelled) setGate('switch');
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
  }, [applyChild, user.id]);

  function handleTabChange(next: ParentTabId) {
    if (next !== 'home') {
      Alert.alert(t('shell.page.comingSoon'));
      return;
    }
    setTab(next);
  }

  let body = null;
  if (gate === 'loading') {
    body = <View style={styles.fill} />;
  } else if (gate === 'switch') {
    body = <ParentSwitchScreen searchEnabled={searchEnabled} onSelected={applyChild} />;
  } else {
    body =
      screen === 'attendance' && activeChild ? (
        <ParentAttendanceScreen child={activeChild} onBack={() => setScreen('home')} />
      ) : tab === 'home' ? (
        <ParentHomeScreen key={homeKey} onOpenAttendance={() => setScreen('attendance')} />
      ) : (
        <View style={styles.center}>
          <Text style={styles.placeholderText}>{t('shell.page.comingSoon')}</Text>
        </View>
      );
  }

  return (
    <MobileAmbientBackground>
      <GlassShellFrame
        header={
          <View style={styles.header}>
            <Text style={styles.appName}>{t('app.name')}</Text>
            {gate === 'tabs' && activeChild ? (
              <ChildSwitcherChip
                child={activeChild}
                multiChild={multiChild}
                onPress={() => setPickerOpen(true)}
              />
            ) : null}
          </View>
        }
        footer={
          gate === 'tabs' && screen === 'home' ? (
            <ParentTabBar active={tab} onChange={handleTabChange} />
          ) : undefined
        }
        footerAccessory={
          gate === 'tabs' ? (
            <Text
              style={styles.logout}
              onPress={onLogout}
              accessibilityRole="button"
              accessibilityLabel={t('auth.logout')}
            >
              {t('auth.logout')}
            </Text>
          ) : undefined
        }
      >
        {body}
      </GlassShellFrame>

      <ChildPickerSheet
        visible={pickerOpen}
        searchEnabled={searchEnabled}
        onClose={() => setPickerOpen(false)}
        onSelected={applyChild}
      />
    </MobileAmbientBackground>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    gap: spacing.sm,
  },
  appName: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  body: { flex: 1 },
  fill: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  placeholderText: { fontSize: typeScale.link, color: colors.textMuted },
  logout: {
    textAlign: 'center',
    paddingVertical: spacing.sm,
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
});
