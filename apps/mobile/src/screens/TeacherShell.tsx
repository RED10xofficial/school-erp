import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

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
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.appName}>{t('app.name')}</Text>
        <Text style={styles.teacherName}>{user.display_name}</Text>
      </View>

      <View style={styles.body}>
        {tab === 'attendance' ? <TeacherAttendanceScreen /> : null}
      </View>

      <TeacherTabBar active={tab} onChange={handleTabChange} />

      <Text
        style={styles.logout}
        onPress={onLogout}
        accessibilityRole="button"
        accessibilityLabel={t('auth.logout')}
      >
        {t('auth.logout')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surfaceElevated,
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
  body: { flex: 1, padding: spacing.md },
  logout: {
    textAlign: 'center',
    paddingVertical: spacing.sm,
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
});
