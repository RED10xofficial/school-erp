import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import type { LeaveApplication } from '../lib/api';
import {
  decideTeacherLeaveApplicationMobile,
  listTeacherLeaveApplicationsMobile,
} from '../lib/api';
import { getSessionToken } from '../lib/session';
import { formatDateLabel } from '../lib/dates';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, glass, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type TeacherLeaveScreenProps = {
  onBack?: () => void;
};

export function TeacherLeaveScreen({ onBack }: TeacherLeaveScreenProps) {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<LeaveApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('teacher.leave.error.load'));
      return;
    }
    const result = await listTeacherLeaveApplicationsMobile(token);
    if (result.status === 403) {
      setError(t('teacher.leave.notClassTeacher'));
      setItems([]);
      return;
    }
    if (!result.ok) {
      setError(t('teacher.leave.error.load'));
      return;
    }
    const page = result.body as { data: LeaveApplication[] };
    setItems(page.data ?? []);
  }, [t]);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);

  async function decide(row: LeaveApplication, decision: 'approve' | 'reject') {
    const token = await getSessionToken();
    if (!token) return;
    setBusyId(row.id);
    const result = await decideTeacherLeaveApplicationMobile(token, row.id, decision);
    setBusyId(null);
    if (!result.ok) {
      setError(t('teacher.leave.error.decide'));
      return;
    }
    setItems((prev) => prev.filter((item) => item.id !== row.id));
  }

  async function handleRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <View style={styles.root}>
      {onBack ? (
        <GlassPressable
          haptic="light"
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('teacher.leave.back')}
          style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
        >
          <Text style={styles.backLabel}>‹ {t('teacher.leave.back')}</Text>
        </GlassPressable>
      ) : null}
      <ScrollView
        contentContainerStyle={glassScrollInsets({ tabBar: true, logout: false })}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} />}
      >
        <Text style={styles.title}>{t('teacher.leave.title')}</Text>
        {error ? (
          <View style={styles.errorBox} accessibilityLiveRegion="polite">
            <Text style={styles.error}>{error}</Text>
          </View>
        ) : null}
        {loading ? (
          <ActivityIndicator color={colors.primaryBrand} style={styles.loader} />
        ) : items.length === 0 ? (
          <Text style={styles.empty}>{t('teacher.leave.empty')}</Text>
        ) : (
          <View style={styles.list}>
            {items.map((row) => (
              <GlassPanel key={row.id} style={styles.card}>
                <Text style={styles.student}>{row.student_display_name}</Text>
                <Text style={styles.meta}>
                  {row.class_name} · {row.division_name}
                </Text>
                <Text style={styles.dates}>
                  {formatDateLabel(row.start_date, i18n.language)} →{' '}
                  {formatDateLabel(row.end_date, i18n.language)}
                </Text>
                <Text style={styles.reason}>{row.reason}</Text>
                <View style={styles.actions}>
                  <GlassPressable
                    haptic="light"
                    onPress={() => void decide(row, 'reject')}
                    disabled={busyId === row.id}
                    accessibilityRole="button"
                    accessibilityLabel={t('teacher.leave.reject')}
                    style={styles.actionWrap}
                  >
                    <View style={styles.rejectBtn}>
                      <Text style={styles.rejectLabel}>{t('teacher.leave.reject')}</Text>
                    </View>
                  </GlassPressable>
                  <GlassPressable
                    haptic="medium"
                    onPress={() => void decide(row, 'approve')}
                    disabled={busyId === row.id}
                    accessibilityRole="button"
                    accessibilityLabel={t('teacher.leave.approve')}
                    style={styles.actionWrap}
                  >
                    <View style={styles.approveBtn}>
                      <Text style={styles.approveLabel}>{t('teacher.leave.approve')}</Text>
                    </View>
                  </GlassPressable>
                </View>
              </GlassPanel>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: touch.min,
    justifyContent: 'center',
  },
  backLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
  },
  title: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
    marginBottom: spacing.lg,
  },
  errorBox: {
    backgroundColor: colors.errorMuted,
    borderColor: colors.error,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  error: {
    color: colors.error,
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
  },
  loader: { marginTop: spacing.lg },
  empty: {
    color: colors.textMuted,
    fontSize: typeScale.input,
    textAlign: 'center',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  list: { gap: spacing.md },
  card: { padding: spacing.lg, gap: spacing.sm },
  student: {
    fontFamily: fonts.semibold,
    color: colors.text,
    fontSize: typeScale.input,
  },
  meta: {
    fontFamily: fonts.regular,
    color: colors.textMuted,
    fontSize: typeScale.link,
  },
  dates: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.input,
    color: colors.text,
    marginTop: spacing.sm,
  },
  reason: {
    fontFamily: fonts.regular,
    fontSize: typeScale.input,
    color: colors.textMuted,
    lineHeight: 22,
    marginTop: spacing.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  actionWrap: { flex: 1 },
  rejectBtn: {
    minHeight: touch.comfort,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  rejectLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.button,
    color: colors.text,
  },
  approveBtn: {
    minHeight: touch.comfort,
    borderRadius: radius.lg,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  approveLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.button,
    color: colors.primaryForeground,
  },
});
