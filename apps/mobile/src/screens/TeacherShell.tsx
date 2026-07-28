import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassShellFrame } from '../components/GlassShellFrame';
import { MobileAmbientBackground } from '../components/MobileAmbientBackground';
import { TeacherTabBar, type TeacherTabId } from '../components/TeacherTabBar';
import type { ChatThread, MeUser } from '../lib/api';
import { ChatListScreen } from './ChatListScreen';
import { ChatThreadScreen } from './ChatThreadScreen';
import { TeacherAttendanceScreen } from './TeacherAttendanceScreen';
import { colors, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type TeacherShellProps = {
  user: MeUser;
  onLogout: () => void;
};

export function TeacherShell({ user, onLogout }: TeacherShellProps) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<TeacherTabId>('attendance');
  const [activeThread, setActiveThread] = useState<ChatThread | null>(null);

  function handleTabChange(next: TeacherTabId) {
    if (next === 'more') {
      Alert.alert(t('shell.page.comingSoon'));
      return;
    }
    setActiveThread(null);
    setTab(next);
  }

  const inThread = tab === 'chat' && activeThread !== null;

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
  }

  return (
    <MobileAmbientBackground>
      <GlassShellFrame
        header={
          <View style={styles.header}>
            <Text style={styles.appName}>{t('app.name')}</Text>
            <Text style={styles.teacherName}>{user.display_name}</Text>
          </View>
        }
        footer={inThread ? undefined : <TeacherTabBar active={tab} onChange={handleTabChange} />}
        footerAccessory={
          <Text
            style={styles.logout}
            onPress={onLogout}
            accessibilityRole="button"
            accessibilityLabel={t('auth.logout')}
          >
            {t('auth.logout')}
          </Text>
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
