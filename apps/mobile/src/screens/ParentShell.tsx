import type { ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassShellFrame } from '../components/GlassShellFrame';
import { MobileAmbientBackground } from '../components/MobileAmbientBackground';
import { ParentTabBar } from '../components/ParentTabBar';
import { invalidateParentCache, parentCacheKey } from '../lib/screen-cache';
import { splitParentNav, type ParentNavId } from '../navigation/parentNav';
import type { ChatThread, LinkedChildSummary, MeUser, LeaveApplication } from '../lib/api';
import {
  getMeMobile,
  listChildrenMobile,
  setActiveChildMobile,
} from '../lib/api';
import { getSessionToken } from '../lib/session';
import { ParentChatListScreen } from './ParentChatListScreen';
import { ChatThreadScreen } from './ChatThreadScreen';
import { ParentHomeScreen } from './ParentHomeScreen';
import { ParentAttendanceScreen } from './ParentAttendanceScreen';
import { ParentAnnouncementsScreen } from './ParentAnnouncementsScreen';
import { ParentMarksScreen } from './ParentMarksScreen';
import { ParentLeaveApplyScreen } from './ParentLeaveApplyScreen';
import { ParentLeaveListScreen } from './ParentLeaveListScreen';
import { ParentCalendarScreen } from './ParentCalendarScreen';
import { ParentMoreScreen } from './ParentMoreScreen';
import { ParentServicesScreen } from './ParentServicesScreen';
import { ParentOverflowSheet } from './ParentOverflowSheet';
import { ChildPickerSheet } from './ChildPickerSheet';
import { ParentSwitchScreen } from './ParentSwitchScreen';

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
  | 'calendar'
  | 'chat'
  | 'chat-thread'
  | 'services'
  | 'more';

type ParentTabRoot = Exclude<ParentScreen, 'leave-apply' | 'chat-thread'>;

const TAB_ROOT_SCREENS = new Set<ParentScreen>([
  'home',
  'chat',
  'calendar',
  'attendance',
  'announcements',
  'marks',
  'leave',
  'services',
  'more',
]);

const NAV_TO_SCREEN: Record<ParentNavId, ParentScreen> = {
  home: 'home',
  chat: 'chat',
  calendar: 'calendar',
  services: 'services',
  attendance: 'attendance',
  announcements: 'announcements',
  marks: 'marks',
  leave: 'leave',
  fees: 'home',
  settings: 'more',
};

function TabPane({ visible, children }: { visible: boolean; children: ReactNode }) {
  return (
    <View
      style={[StyleSheet.absoluteFill, !visible && styles.tabHidden]}
      pointerEvents={visible ? 'auto' : 'none'}
      accessibilityElementsHidden={!visible}
      importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'}
    >
      {children}
    </View>
  );
}

export function ParentShell({ user, onLogout, onSessionRefresh }: ParentShellProps) {
  const { t } = useTranslation();
  const { width: windowWidth } = useWindowDimensions();
  const [gate, setGate] = useState<Gate>('loading');
  const [activeChild, setActiveChild] = useState<LinkedChildSummary | null>(null);
  const [multiChild, setMultiChild] = useState(false);
  const [searchEnabled, setSearchEnabled] = useState(false);
  const [nav, setNav] = useState<ParentNavId>('home');
  const [screen, setScreen] = useState<ParentScreen>('home');
  const [mountedTabs, setMountedTabs] = useState<Set<ParentTabRoot>>(() => new Set(['home']));
  const [leaveEdit, setLeaveEdit] = useState<LeaveApplication | null>(null);
  const [leavePrefill, setLeavePrefill] = useState<{ start: string; end: string } | null>(null);
  const [leaveListKey, setLeaveListKey] = useState(0);
  const [activeThread, setActiveThread] = useState<ChatThread | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);

  const studentId = activeChild?.student_id;
  const navSplit = useMemo(() => splitParentNav(windowWidth), [windowWidth]);

  const mountTab = useCallback((tab: ParentTabRoot) => {
    setMountedTabs((prev) => {
      if (prev.has(tab)) return prev;
      const next = new Set(prev);
      next.add(tab);
      return next;
    });
  }, []);

  const goToNav = useCallback(
    (next: ParentNavId) => {
      if (next === 'fees') {
        Alert.alert(t('shell.page.comingSoon'));
        return;
      }
      const target = NAV_TO_SCREEN[next];
      if (TAB_ROOT_SCREENS.has(target)) mountTab(target as ParentTabRoot);
      setNav(next);
      setActiveThread(null);
      setScreen(target);
    },
    [mountTab, t],
  );

  const applyChild = useCallback(
    (child: LinkedChildSummary) => {
      invalidateParentCache();
      setActiveChild(child);
      setGate('tabs');
      setMountedTabs(new Set(['home']));
      setActiveThread(null);
      setScreen((prev) =>
        prev === 'chat' || prev === 'chat-thread' ? 'chat' : 'home',
      );
      setNav((prev) => (prev === 'chat' ? 'chat' : 'home'));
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

  function handleOverflowPress() {
    setOverflowOpen(true);
  }

  const showTabs = gate === 'tabs' && TAB_ROOT_SCREENS.has(screen);
  const stackScreen = screen === 'leave-apply' || screen === 'chat-thread';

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
        footer={
          showTabs ? (
            <ParentTabBar
              width={windowWidth}
              active={nav}
              onChange={goToNav}
              onOverflowPress={handleOverflowPress}
            />
          ) : undefined
        }
      >
        {gate === 'loading' ? (
          <View style={styles.fill} />
        ) : (
          <View style={styles.fill}>
            {mountedTabs.has('home') ? (
              <TabPane visible={screen === 'home'}>
                <ParentHomeScreen
                  studentId={studentId}
                  active={screen === 'home'}
                  multiChild={multiChild}
                  onOpenAttendance={() => goToNav('attendance')}
                  onOpenAnnouncements={() => goToNav('announcements')}
                  onOpenMarks={() => goToNav('marks')}
                  onOpenCalendar={() => goToNav('calendar')}
                  onOpenFees={() => goToNav('fees')}
                  onSwitchChild={() => setPickerOpen(true)}
                />
              </TabPane>
            ) : null}

            {mountedTabs.has('chat') ? (
              <TabPane visible={screen === 'chat'}>
                <ParentChatListScreen
                  cacheKey={parentCacheKey('chat', studentId)}
                  active={screen === 'chat'}
                  onOpenThread={(thread) => {
                    setActiveThread(thread);
                    setScreen('chat-thread');
                  }}
                />
              </TabPane>
            ) : null}

            {mountedTabs.has('calendar') ? (
              <TabPane visible={screen === 'calendar'}>
                <ParentCalendarScreen
                  studentId={studentId}
                  active={screen === 'calendar'}
                />
              </TabPane>
            ) : null}

            {mountedTabs.has('attendance') && activeChild ? (
              <TabPane visible={screen === 'attendance'}>
                <ParentAttendanceScreen
                  child={activeChild}
                  studentId={studentId}
                  active={screen === 'attendance'}
                  onApplyLeave={(start, end) => {
                    // F19 AC 3: future calendar day → leave apply with prefilled dates
                    setLeaveEdit(null);
                    setLeavePrefill({ start, end });
                    setScreen('leave-apply');
                  }}
                />
              </TabPane>
            ) : null}

            {mountedTabs.has('announcements') ? (
              <TabPane visible={screen === 'announcements'}>
                <ParentAnnouncementsScreen
                  studentId={studentId}
                  active={screen === 'announcements'}
                />
              </TabPane>
            ) : null}

            {mountedTabs.has('marks') ? (
              <TabPane visible={screen === 'marks'}>
                <ParentMarksScreen studentId={studentId} active={screen === 'marks'} />
              </TabPane>
            ) : null}

            {mountedTabs.has('leave') ? (
              <TabPane visible={screen === 'leave'}>
                <ParentLeaveListScreen
                  key={leaveListKey}
                  studentId={studentId}
                  active={screen === 'leave'}
                  onApply={() => {
                    setLeaveEdit(null);
                    setScreen('leave-apply');
                  }}
                  onEdit={(application) => {
                    setLeaveEdit(application);
                    setScreen('leave-apply');
                  }}
                />
              </TabPane>
            ) : null}

            {mountedTabs.has('services') ? (
              <TabPane visible={screen === 'services'}>
                <ParentServicesScreen
                  studentId={studentId}
                  active={screen === 'services'}
                />
              </TabPane>
            ) : null}

            {mountedTabs.has('more') ? (
              <TabPane visible={screen === 'more'}>
                <ParentMoreScreen
                  onLogout={onLogout}
                  onOpenAnnouncements={() => goToNav('announcements')}
                  onOpenLeave={() => goToNav('leave')}
                  onOpenCalendar={() => goToNav('calendar')}
                  onOpenServices={() => goToNav('services')}
                />
              </TabPane>
            ) : null}

            {stackScreen ? (
              <View style={styles.stackLayer}>
                {screen === 'leave-apply' ? (
                  <ParentLeaveApplyScreen
                    editApplication={leaveEdit}
                    initialStartDate={leavePrefill?.start}
                    initialEndDate={leavePrefill?.end}
                    onBack={() => {
                      const returnTo = leavePrefill ? 'attendance' : 'leave';
                      setLeaveEdit(null);
                      setLeavePrefill(null);
                      setScreen(returnTo);
                    }}
                    onSaved={() => {
                      setLeaveEdit(null);
                      setLeavePrefill(null);
                      setLeaveListKey((k) => k + 1);
                      invalidateParentCache(studentId);
                      setScreen('leave');
                    }}
                  />
                ) : null}
                {screen === 'chat-thread' && activeThread ? (
                  <ChatThreadScreen
                    thread={activeThread}
                    currentUserId={user.id}
                    onBack={() => {
                      setActiveThread(null);
                      setScreen('chat');
                    }}
                  />
                ) : null}
              </View>
            ) : null}
          </View>
        )}
      </GlassShellFrame>

      <ChildPickerSheet
        visible={pickerOpen}
        searchEnabled={searchEnabled}
        onClose={() => setPickerOpen(false)}
        onSelected={applyChild}
      />

      <ParentOverflowSheet
        visible={overflowOpen}
        items={navSplit.overflow}
        active={nav}
        onClose={() => setOverflowOpen(false)}
        onSelect={goToNav}
      />
    </MobileAmbientBackground>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  tabHidden: {
    opacity: 0,
  },
  stackLayer: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10,
  },
});
