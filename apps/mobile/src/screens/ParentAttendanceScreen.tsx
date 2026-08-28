import { useCallback } from 'react';
import {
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
import { SkeletonList } from '../components/SkeletonBlock';
import { useCachedFetch } from '../hooks/useCachedFetch';
import type { LinkedChildSummary, LinkedContactAttendancePage } from '../lib/api';
import { getLinkedContactAttendanceMobile } from '../lib/api';
import { parentCacheKey } from '../lib/screen-cache';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type AttendanceCache = {
  frozen: boolean;
  data: LinkedContactAttendancePage | null;
};

type ParentAttendanceScreenProps = {
  child: LinkedChildSummary;
  studentId?: string;
  active?: boolean;
  onBack?: () => void;
};

function statusStyle(status: string) {
  if (status === 'present') {
    return { badge: styles.badgePresent, text: colors.success };
  }
  if (status === 'absent') {
    return { badge: styles.badgeAbsent, text: colors.error };
  }
  if (status === 'leave') {
    return { badge: styles.badgeLeave, text: colors.warning };
  }
  return { badge: styles.badgeUnmarked, text: colors.textMuted };
}

function statusLabel(status: string, t: (key: string) => string) {
  if (status === 'present') return t('teacher.attendance.status.present');
  if (status === 'absent') return t('teacher.attendance.status.absent');
  if (status === 'leave') return t('teacher.attendance.status.leave');
  return t('teacher.attendance.status.unmarked');
}

export function ParentAttendanceScreen({
  child,
  studentId,
  active = true,
  onBack,
}: ParentAttendanceScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const fetcher = useCallback(async (): Promise<AttendanceCache> => {
    const token = await getSessionToken();
    if (!token) throw new Error('auth');
    const result = await getLinkedContactAttendanceMobile(token);
    if (result.status === 403) return { frozen: true, data: null };
    if (!result.ok) throw new Error('load');
    return { frozen: false, data: result.body as LinkedContactAttendancePage };
  }, []);

  const { data: cache, loading, refreshing, error, refresh } = useCachedFetch({
    cacheKey: parentCacheKey('attendance', studentId),
    fetcher,
    active,
    enabled: Boolean(studentId),
  });

  const frozen = cache?.frozen ?? false;
  const data = cache?.data ?? null;
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <View style={styles.root}>
      {onBack ? (
        <GlassPressable
          haptic="light"
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('parent.attendance.back')}
          style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
        >
          <Text style={styles.backLabel}>‹ {t('parent.attendance.back')}</Text>
        </GlassPressable>
      ) : null}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={glassScrollInsets({ tabBar: true, logout: false })}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.primaryAccent}
            colors={[colors.primaryAccent]}
          />
        }
      >
        <View style={styles.stack}>
          <Text style={styles.title}>{t('parent.attendance.title')}</Text>
          <Text style={styles.subtitle}>
            {child.display_name} · {child.class_name}
          </Text>

          {error ? (
            <GlassPanel style={styles.banner} accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{t('parent.error.load')}</Text>
            </GlassPanel>
          ) : null}

          {loading ? (
            <SkeletonList count={4} />
          ) : frozen ? (
            <GlassPanel style={styles.banner}>
              <Text style={styles.warningText}>{t('parent.attendance.frozen')}</Text>
            </GlassPanel>
          ) : !data ? (
            <Text style={styles.empty}>{t('parent.error.load')}</Text>
          ) : data.items.length === 0 ? (
            <Text style={styles.empty}>{t('parent.attendance.empty')}</Text>
          ) : (
            data.items.map((row) => {
              const tone = statusStyle(row.status);
              return (
                <GlassPanel key={row.date} style={styles.card}>
                  <Text style={styles.rowDate}>
                    {row.date === todayIso ? t('parent.attendance.today') : row.date}
                  </Text>
                  <View style={[styles.badge, tone.badge]}>
                    <Text style={[styles.badgeLabel, { color: tone.text }]}>
                      {statusLabel(row.status, t)}
                    </Text>
                  </View>
                </GlassPanel>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  stack: { gap: spacing.md },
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
  },
  subtitle: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  banner: { padding: spacing.md },
  errorText: {
    color: colors.error,
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    textAlign: 'center',
  },
  warningText: {
    color: colors.warning,
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    textAlign: 'center',
  },
  empty: {
    color: colors.textMuted,
    fontSize: typeScale.input,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  rowDate: {
    flex: 1,
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  badge: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
  },
  badgePresent: { backgroundColor: colors.successMuted },
  badgeAbsent: { backgroundColor: colors.errorMuted },
  badgeLeave: { backgroundColor: colors.warningMuted },
  badgeUnmarked: { backgroundColor: colors.primaryMuted },
  badgeLabel: {
    fontFamily: fonts.semibold,
    fontSize: typeScale.caption,
  },
});
