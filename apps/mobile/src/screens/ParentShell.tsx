import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassShellFrame } from '../components/GlassShellFrame';
import { MobileAmbientBackground } from '../components/MobileAmbientBackground';
import { ParentTabBar, type ParentTabId } from '../components/ParentTabBar';
import type { ChatThread, LinkedChildSummary, MeUser, LeaveApplication } from '../lib/api';
import {
  getMeMobile,
  listChildrenMobile,
  setActiveChildMobile,
} from '../lib/api';
import { getSessionToken } from '../lib/session';
import { ChatListScreen } from './ChatListScreen';
import { ChatThreadScreen } from './ChatThreadScreen';
import { ParentHomeScreen } from './ParentHomeScreen';
import { ParentAttendanceScreen } from './ParentAttendanceScreen';
import { ParentAnnouncementsScreen } from './ParentAnnouncementsScreen';
import { ParentMarksScreen } from './ParentMarksScreen';
import { ParentLeaveApplyScreen } from './ParentLeaveApplyScreen';
import { ParentLeaveListScreen } from './ParentLeaveListScreen';
import { ParentMoreScreen } from './ParentMoreScreen';
import { ChildPickerSheet } from './ChildPickerSheet';
import { ParentSwitchScreen } from './ParentSwitchScreen';
import { colors, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentShellProps = {
  user: MeUser;
  onLogout: () => void;
  onSessionRefresh: () => void;
};

type Gate = 'loading' | 'switch' | 'tabs';
type ParentScreen =
  | 'home'
  | 'attendance'
  | 'announcements'
  | 'marks'
  | 'leave'
  | 'leave-apply'
  | 'chat'
  | 'chat-thread'
  | 'more';

export function ParentShell({ user, onLogout, onSessionRefresh }: ParentShellProps) {
  const { t } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();
  const [gate, setGate] = useState<Gate>('loading');
  const [activeChild, setActiveChild] = useState<LinkedChildSummary | null>(null);
  const [multiChild, setMultiChild] = useState(false);
  const [searchEnabled, setSearchEnabled] = useState(false);
  const [tab, setTab] = useState<ParentTabId>('home');
  const [screen, setScreen] = useState<ParentScreen>('home');
  const [leaveEdit, setLeaveEdit] = useState<LeaveApplication | null>(null);
  const [leaveListKey, setLeaveListKey] = useState(0);
  const [activeThread, setActiveThread] = useState<ChatThread | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [homeKey, setHomeKey] = useState(0);

  const applyChild = useCallback(
    (child: LinkedChildSummary) => {
      setActiveChild(child);
      setGate('tabs');
      setHomeKey((k) => k + 1);
      setActiveThread(null);
      setScreen((prev) =>
        prev === 'chat' || prev === 'chat-thread' ? 'chat' : 'home',
      );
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
    if (next === 'fees') {
      Alert.alert(t('shell.page.comingSoon'));
      return;
    }
    setTab(next);
    setActiveThread(null);
    if (next === 'chat') setScreen('chat');
    else if (next === 'more') setScreen('more');
    else setScreen('home');
  }

  function handleCenterPress() {
    Alert.alert(t('parent.dock.compose'), undefined, [
      {
        text: t('parent.dashboard.quick.chat'),
        onPress: () => {
          setTab('chat');
          setScreen('chat');
        },
      },
      {
        text: t('parent.dashboard.quick.announcements'),
        onPress: () => setScreen('announcements'),
      },
      {
        text: t('parent.attendance.title'),
        onPress: () => setScreen('attendance'),
      },
      {
        text: t('parent.marks.title'),
        onPress: () => setScreen('marks'),
      },
      {
        text: t('parent.dashboard.quick.leave'),
        onPress: () => setScreen('leave'),
      },
      { text: t('common.close'), style: 'cancel' },
    ]);
  }

  let body = null;
  if (gate === 'loading') {
    body = <View style={styles.fill} />;
  } else if (gate === 'switch') {
    body = <ParentSwitchScreen searchEnabled={searchEnabled} onSelected={applyChild} />;
  } else if (screen === 'announcements') {
    body = <ParentAnnouncementsScreen onBack={() => setScreen('home')} />;
  } else if (screen === 'marks') {
    body = <ParentMarksScreen onBack={() => setScreen('home')} />;
  } else if (screen === 'leave') {
    body = (
      <ParentLeaveListScreen
        key={leaveListKey}
        onBack={() => setScreen('home')}
        onApply={() => {
          setLeaveEdit(null);
          setScreen('leave-apply');
        }}
        onEdit={(application) => {
          setLeaveEdit(application);
          setScreen('leave-apply');
        }}
      />
    );
  } else if (screen === 'leave-apply') {
    body = (
      <ParentLeaveApplyScreen
        editApplication={leaveEdit}
        onBack={() => {
          setLeaveEdit(null);
          setScreen('leave');
        }}
        onSaved={() => {
          setLeaveEdit(null);
          setLeaveListKey((k) => k + 1);
          setScreen('leave');
        }}
      />
    );
  } else if (screen === 'attendance' && activeChild) {
    body = <ParentAttendanceScreen child={activeChild} onBack={() => setScreen('home')} />;
  } else if (screen === 'chat-thread' && activeThread) {
    body = (
      <ChatThreadScreen
        thread={activeThread}
        currentUserId={user.id}
        onBack={() => {
          setActiveThread(null);
          setScreen('chat');
        }}
      />
    );
  } else if (screen === 'chat') {
    body = (
      <ChatListScreen
        titleKey="parent.chat.title"
        onOpenThread={(thread) => {
          setActiveThread(thread);
          setScreen('chat-thread');
        }}
      />
    );
  } else if (screen === 'more') {
    body = <ParentMoreScreen onLogout={onLogout} onOpenAnnouncements={() => setScreen('announcements')} onOpenLeave={() => setScreen('leave')} />;
  } else if (tab === 'home') {
    body = (
      <ParentHomeScreen
        key={homeKey}
        guardianName={user.display_name}
        multiChild={multiChild}
        onOpenAttendance={() => setScreen('attendance')}
        onOpenAnnouncements={() => setScreen('announcements')}
        onOpenMarks={() => setScreen('marks')}
        onSwitchChild={() => setPickerOpen(true)}
      />
    );
  }

  const showTabs =
    gate === 'tabs' &&
    (screen === 'home' || screen === 'chat' || screen === 'more');
  const showHeader =
    gate === 'tabs' &&
    screen !== 'home' &&
    screen !== 'attendance' &&
    screen !== 'announcements' &&
    screen !== 'marks' &&
    screen !== 'leave' &&
    screen !== 'leave-apply';

  if (gate === 'switch') {
    return (
      <View style={styles.fill}>
        <ParentSwitchScreen searchEnabled={searchEnabled} onSelected={applyChild} />
        <ChildPickerSheet
          visible={pickerOpen}
          searchEnabled={searchEnabled}
          onClose={() => setPickerOpen(false)}
          onSelected={applyChild}
        />
      </View>
    );
  }

  return (
    <MobileAmbientBackground>
      <GlassShellFrame
        footerFloating
        header={
          showHeader ? (
            <View style={styles.header}>
              <Text style={styles.appName}>
                {screen === 'chat' || screen === 'chat-thread'
                  ? t('parent.chat.title')
                  : t('parent.tab.more')}
              </Text>
            </View>
          ) : undefined
        }
        footer={
          showTabs ? (
            <ParentTabBar
              width={windowWidth}
              active={tab}
              onChange={handleTabChange}
              onCenterPress={handleCenterPress}
            />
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
    color: colors.profileSheetText,
  },
  fill: { flex: 1 },
});
