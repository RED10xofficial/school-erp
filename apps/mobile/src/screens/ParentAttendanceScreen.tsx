import { useCallback, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AttendanceMonthCalendar } from '../components/AttendanceMonthCalendar';
import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import { SkeletonList } from '../components/SkeletonBlock';
import { useCachedFetch } from '../hooks/useCachedFetch';
import type { LinkedChildSummary, LinkedContactAttendanceMonthPage } from '../lib/api';
import { getLinkedContactAttendanceMonthMobile } from '../lib/api';
import { localDateToIso, todayIsoLocal } from '../lib/dates';
import { parentCacheKey } from '../lib/screen-cache';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type AttendanceCache = {
  frozen: boolean;
  data: LinkedContactAttendanceMonthPage | null;
};

type ParentAttendanceScreenProps = {
  child: LinkedChildSummary;
  studentId?: string;
  active?: boolean;
  onBack?: () => void;
  onApplyLeave?: (startDate: string, endDate: string) => void;
};

function currentMonthIso(): string {
  return localDateToIso(new Date()).slice(0, 7);
}

export function ParentAttendanceScreen({
  child,
  studentId,
  active = true,
  onBack,
  onApplyLeave,
}: ParentAttendanceScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [month, setMonth] = useState(currentMonthIso);
  const todayIso = todayIsoLocal();

  const fetcher = useCallback(async (): Promise<AttendanceCache> => {
    const token = await getSessionToken();
    if (!token) throw new Error('auth');
    const result = await getLinkedContactAttendanceMonthMobile(token, month);
    if (result.status === 403) return { frozen: true, data: null };
    if (!result.ok) throw new Error('load');
    return { frozen: false, data: result.body as LinkedContactAttendanceMonthPage };
  }, [month]);

  const { data: cache, loading, refreshing, error, refresh } = useCachedFetch({
    cacheKey: parentCacheKey('attendance-month', `${studentId}:${month}`),
    fetcher,
    active,
    enabled: Boolean(studentId),
  });

  const frozen = cache?.frozen ?? false;
  const data = cache?.data ?? null;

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
            <SkeletonList count={1} />
          ) : frozen ? (
            <GlassPanel style={styles.banner}>
              <Text style={styles.warningText}>{t('parent.attendance.frozen')}</Text>
            </GlassPanel>
          ) : !data ? (
            <Text style={styles.empty}>{t('parent.error.load')}</Text>
          ) : (
            <AttendanceMonthCalendar
              month={month}
              items={data.items}
              todayIso={todayIso}
              onMonthChange={setMonth}
              onFutureDayPress={(date) => onApplyLeave?.(date, date)}
            />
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
});
