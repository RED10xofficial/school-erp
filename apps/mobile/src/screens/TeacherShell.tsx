import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassShellFrame } from '../components/GlassShellFrame';
import { MobileAmbientBackground } from '../components/MobileAmbientBackground';
import { TeacherTabBar, type TeacherTabId } from '../components/TeacherTabBar';
import type { MeUser } from '../lib/api';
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

  function handleTabChange(next: TeacherTabId) {
    if (next !== 'attendance') {
      Alert.alert(t('shell.page.comingSoon'));
      return;
    }
    setTab(next);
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
        footer={<TeacherTabBar active={tab} onChange={handleTabChange} />}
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
        {tab === 'attendance' ? <TeacherAttendanceScreen /> : null}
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
    color: colors.text,
  },
  teacherName: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  logout: {
    textAlign: 'center',
    paddingVertical: spacing.sm,
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
});
