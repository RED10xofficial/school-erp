import { useCallback } from 'react';
import { RefreshControl, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MobileMonthCalendar } from '../components/MobileMonthCalendar';
import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import { ParentCalendarSkeleton } from '../components/ParentScreenSkeletons';
import { useCachedFetch } from '../hooks/useCachedFetch';
import type { CalendarEvent } from '../lib/api';
import { listLinkedContactCalendarEventsMobile } from '../lib/api';
import { parentCacheKey } from '../lib/screen-cache';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentCalendarScreenProps = {
  studentId?: string;
  active?: boolean;
  onBack?: () => void;
};

export function ParentCalendarScreen({
  studentId,
  active = true,
  onBack,
}: ParentCalendarScreenProps) {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const locale = i18n.language === 'ml' ? 'ml-IN' : 'en-GB';

  const fetcher = useCallback(async (): Promise<CalendarEvent[]> => {
    const token = await getSessionToken();
    if (!token) throw new Error('auth');
    const result = await listLinkedContactCalendarEventsMobile(token);
    if (!result.ok) throw new Error('load');
    const page = result.body as { data: CalendarEvent[] };
    return page.data ?? [];
  }, []);

  const { data: items, loading, refreshing, error, refresh } = useCachedFetch({
    cacheKey: parentCacheKey('calendar', studentId),
    fetcher,
    active,
    enabled: Boolean(studentId),
  });

  return (
    <View style={styles.root}>
      {onBack ? (
        <GlassPressable
          haptic="light"
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('parent.calendar.back')}
          style={[styles.backRow, { paddingTop: insets.top + spacing.sm }]}
        >
          <Text style={styles.backLabel}>‹ {t('parent.calendar.back')}</Text>
        </GlassPressable>
      ) : null}

      <View
        style={[
          styles.header,
          { paddingTop: onBack ? spacing.sm : insets.top + spacing.md },
        ]}
      >
        <Text style={styles.title}>{t('parent.calendar.title')}</Text>

        {error ? (
          <GlassPanel style={styles.banner} accessibilityLiveRegion="polite">
            <Text style={styles.errorText}>{t('parent.calendar.error.load')}</Text>
          </GlassPanel>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.skeletonWrap}>
          <ParentCalendarSkeleton />
        </View>
      ) : (
        <View style={styles.calendarWrap}>
          <MobileMonthCalendar
            events={items ?? []}
            locale={locale}
            dayEmptyMessage={t('parent.calendar.dayEmpty')}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={refresh}
                tintColor={colors.primaryAccent}
                colors={[colors.primaryAccent]}
              />
            }
          />
        </View>
      )}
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
  header: {
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  title: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  skeletonWrap: {
    paddingHorizontal: spacing.md,
    paddingBottom: glassScrollInsets({ tabBar: true, logout: false }).paddingBottom,
  },
  calendarWrap: {
    flex: 1,
    paddingBottom: glassScrollInsets({ tabBar: true, logout: false }).paddingBottom,
  },
  banner: { padding: spacing.md },
  errorText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.error,
    textAlign: 'center',
  },
});
