import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import type { LinkedChildSummary, LinkedContactAttendancePage } from '../lib/api';
import { getLinkedContactAttendanceMobile } from '../lib/api';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, radius, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentAttendanceScreenProps = {
  child: LinkedChildSummary;
  onBack: () => void;
};

function statusLabel(status: string, t: (key: string) => string) {
  if (status === 'present') return t('teacher.attendance.status.present');
  if (status === 'absent') return t('teacher.attendance.status.absent');
  if (status === 'leave') return t('teacher.attendance.status.leave');
  return t('teacher.attendance.status.unmarked');
}

export function ParentAttendanceScreen({ child, onBack }: ParentAttendanceScreenProps) {
  const { t } = useTranslation();
  const [data, setData] = useState<LinkedContactAttendancePage | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frozen, setFrozen] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    setFrozen(false);
    const token = await getSessionToken();
    if (!token) {
      setError(t('parent.error.load'));
      return false;
    }
    const result = await getLinkedContactAttendanceMobile(token);
    if (result.status === 403) {
      setFrozen(true);
      setData(null);
      return true;
    }
    if (!result.ok) {
      setError(t('parent.error.load'));
      return false;
    }
    setData(result.body as LinkedContactAttendancePage);
    return true;
  }, [t]);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);

  async function handleRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          glassScrollInsets({ tabBar: false, logout: false }),
          styles.scrollContent,
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} />
        }
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topBar}>
          <Pressable onPress={onBack} accessibilityRole="button">
            <Text style={styles.back}>{t('parent.attendance.back')}</Text>
          </Pressable>
          <Text style={styles.title}>{t('parent.attendance.title')}</Text>
          <Text style={styles.subtitle}>
            {child.display_name} · {child.class_name}
          </Text>
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : frozen ? (
          <View style={styles.frozen}>
            <Text style={styles.frozenText}>{t('parent.attendance.frozen')}</Text>
          </View>
        ) : error || !data ? (
          <View style={styles.center}>
            <Text style={styles.error}>{error ?? t('parent.error.load')}</Text>
          </View>
        ) : (
          <>
            {data.items.map((row) => (
              <View key={row.date} style={styles.row}>
                <Text style={styles.rowDate}>
                  {row.date === todayIso ? t('parent.attendance.today') : row.date}
                </Text>
                <Text style={styles.rowStatus}>{statusLabel(row.status, t)}</Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { gap: spacing.md },
  topBar: { gap: spacing.sm },
  back: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.primaryOnDark },
  title: { fontSize: typeScale.input, fontFamily: fonts.semibold, color: colors.profileSheetText },
  subtitle: { fontSize: typeScale.link, color: colors.profileSheetMuted },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  error: { fontSize: typeScale.link, color: colors.errorOnDark, textAlign: 'center' },
  frozen: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.warningOnDarkBg,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.profileSheetInputBorder,
  },
  frozenText: { fontSize: typeScale.input, color: colors.warningOnDark, textAlign: 'center' },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.profileSheetGlass,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.profileSheetInputBorder,
    padding: spacing.md,
  },
  rowDate: { fontSize: typeScale.input, color: colors.profileSheetText },
  rowStatus: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.primaryOnDark },
});
