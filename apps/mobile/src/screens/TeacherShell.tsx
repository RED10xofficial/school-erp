import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassShellFrame } from '../components/GlassShellFrame';
import { MobileAmbientBackground } from '../components/MobileAmbientBackground';
import { TeacherTabBar, type TeacherTabId } from '../components/TeacherTabBar';
import type { ChatThread, MeUser, TeacherMarksAssignmentSummary } from '../lib/api';
import { ChatListScreen } from './ChatListScreen';
import { ChatThreadScreen } from './ChatThreadScreen';
import { TeacherAnnounceComposeScreen } from './TeacherAnnounceComposeScreen';
import { TeacherAnnounceListScreen } from './TeacherAnnounceListScreen';
import { TeacherAttendanceScreen } from './TeacherAttendanceScreen';
import { TeacherMarksAssignmentsScreen } from './TeacherMarksAssignmentsScreen';
import { TeacherMarksClassOverviewScreen } from './TeacherMarksClassOverviewScreen';
import { TeacherMarksRosterScreen } from './TeacherMarksRosterScreen';
import { TeacherMoreScreen } from './TeacherMoreScreen';
import { colors, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type TeacherShellProps = {
  user: MeUser;
  onLogout: () => void;
};

type TeacherMoreView =
  | null
  | 'announce-list'
  | 'announce-compose'
  | 'marks-assignments'
  | 'marks-roster'
  | 'marks-overview';

export function TeacherShell({ user, onLogout }: TeacherShellProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<TeacherTabId>('attendance');
  const [activeThread, setActiveThread] = useState<ChatThread | null>(null);
  const [moreView, setMoreView] = useState<TeacherMoreView>(null);
  const [activeAssignment, setActiveAssignment] = useState<TeacherMarksAssignmentSummary | null>(
    null,
  );

  function handleTabChange(next: TeacherTabId) {
    setActiveThread(null);
    setMoreView(null);
    setActiveAssignment(null);
    setTab(next);
  }

  const inThread = tab === 'chat' && activeThread !== null;
  const hideTabs = inThread || moreView !== null;
  // Stack screens own their back control — hide floating chrome so it stays tappable
  const hideHeader = moreView !== null;

  let body = null;
  if (tab === 'attendance') {
    body = <TeacherAttendanceScreen />;
  } else if (tab === 'chat' && activeThread) {
    body = (
      <ChatThreadScreen
        thread={activeThread}
        currentUserId={user.id}
        onBack={() => setActiveThread(null)}
      />
    );
  } else if (tab === 'chat') {
    body = (
      <ChatListScreen
        titleKey="teacher.chat.title"
        onOpenThread={setActiveThread}
      />
    );
  } else if (moreView === 'announce-compose') {
    body = (
      <TeacherAnnounceComposeScreen
        onBack={() => setMoreView('announce-list')}
        onSent={() => setMoreView('announce-list')}
      />
    );
  } else if (moreView === 'announce-list') {
    body = (
      <TeacherAnnounceListScreen
        onBack={() => setMoreView(null)}
        onCompose={() => setMoreView('announce-compose')}
      />
    );
  } else if (moreView === 'marks-roster' && activeAssignment) {
    body = (
      <TeacherMarksRosterScreen
        assignment={activeAssignment}
        onBack={() => {
          setActiveAssignment(null);
          setMoreView('marks-assignments');
        }}
      />
    );
  } else if (moreView === 'marks-overview') {
    body = (
      <TeacherMarksClassOverviewScreen onBack={() => setMoreView('marks-assignments')} />
    );
  } else if (moreView === 'marks-assignments') {
    body = (
      <TeacherMarksAssignmentsScreen
        onBack={() => setMoreView(null)}
        onOpenOverview={() => setMoreView('marks-overview')}
        onOpenRoster={(assignment) => {
          setActiveAssignment(assignment);
          setMoreView('marks-roster');
        }}
      />
    );
  } else if (tab === 'more') {
    body = (
      <TeacherMoreScreen
        onOpenAnnouncements={() => setMoreView('announce-list')}
        onOpenMarks={() => setMoreView('marks-assignments')}
      />
    );
  }

  return (
    <MobileAmbientBackground>
      <GlassShellFrame
        header={
          hideHeader ? undefined : (
            <View style={styles.header}>
              <Text style={styles.appName}>{t('app.name')}</Text>
              <Text style={styles.teacherName}>{user.display_name}</Text>
            </View>
          )
        }
        footer={hideTabs ? undefined : <TeacherTabBar active={tab} onChange={handleTabChange} />}
        footerAccessory={
          hideHeader ? undefined : (
            <Text
              style={styles.logout}
              onPress={onLogout}
              accessibilityRole="button"
              accessibilityLabel={t('auth.logout')}
            >
              {t('auth.logout')}
            </Text>
          )
        }
      >
        {body}
      </GlassShellFrame>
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
  teacherName: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
  },
  logout: {
    textAlign: 'center',
    paddingVertical: spacing.sm,
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryOnDark,
  },
});
