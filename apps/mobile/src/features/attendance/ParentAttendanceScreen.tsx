import { useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AttendanceMonthCalendar } from './AttendanceMonthCalendar';
import { LowAttendanceNotice } from './LowAttendanceNotice';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Section } from '../../ui/layout/Section';
import { StatusPill } from '../../ui/layout/StatusPill';
import { SkeletonList } from '../../ui/SkeletonBlock';
import { getLinkedContactAttendanceMonthMobile } from '../../api/attendance';
import type { LinkedContactAttendanceMonthPage } from '../../api/attendance';
import { callConsented } from '../../api/http';
import type { LinkedChildSummary } from '../../api/parent';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel, localDateToIso, todayIsoLocal } from '../../lib/dates';
import { glassScrollInsets } from '../../theme/glassInsets';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type ParentAttendanceScreenProps = {
  child: LinkedChildSummary;
  studentId: string;
  onBack?: () => void;
  onApplyLeave?: (startDate: string, endDate: string) => void;
  onOpenPickup?: () => void;
};

function currentMonthIso(): string {
  return localDateToIso(new Date()).slice(0, 7);
}

export function ParentAttendanceScreen({
  child,
  studentId,
  onBack,
  onApplyLeave,
  onOpenPickup,
}: ParentAttendanceScreenProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const [month, setMonth] = useState(currentMonthIso);
  const todayIso = todayIsoLocal();

  const { data: result, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: parentKeys.attendanceMonth(studentId, month),
    queryFn: () =>
      callConsented<LinkedContactAttendanceMonthPage>((token) =>
        getLinkedContactAttendanceMonthMobile(token, month),
      ),
  });

  const frozen = result?.frozen ?? false;
  const data = result && !result.frozen ? result.data : null;
  const halfDays = data?.items.filter((day) => day.half_leave) ?? [];
  const lateDays = data?.items.filter((day) => day.late_at) ?? [];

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
            <GlassCard style={styles.banner} accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{t('parent.error.load')}</Text>
            </GlassCard>
          ) : null}

          {loading ? (
            <SkeletonList count={1} />
          ) : frozen ? (
            <GlassCard style={styles.banner}>
              <Text style={styles.warningText}>{t('parent.attendance.frozen')}</Text>
            </GlassCard>
          ) : !data ? (
            <Text style={styles.empty}>{t('parent.error.load')}</Text>
          ) : (
            <>
              <LowAttendanceNotice studentId={studentId} />
              {onOpenPickup ? (
                <GlassButton variant="secondary" onPress={onOpenPickup}>
                  {t('parent.pickup.title')}
                </GlassButton>
              ) : null}
              <AttendanceMonthCalendar
                month={month}
                items={data.items}
                todayIso={todayIso}
                onMonthChange={setMonth}
                onFutureDayPress={(date) => onApplyLeave?.(date, date)} // F19 AC-3 date prefilled
              />
              {halfDays.length > 0 ? (
                <Section title={t('parent.attendance.halfDays')}>
                  <ListGroup inset={false}>
                    {[...halfDays].reverse().map((day) => (
                      <ListRow
                        key={day.date}
                        title={formatDateLabel(day.date, i18n.language)}
                        trailing={<StatusPill tone="warning" label={t(`leave.dayPart.${day.half_leave!}`)} />}
                      />
                    ))}
                  </ListGroup>
                </Section>
              ) : null}
              {lateDays.length > 0 ? (
                <Section title={t('parent.attendance.lateDays')}>
                  <ListGroup inset={false}>
                    {[...lateDays].reverse().map((day) => (
                      <ListRow
                        key={day.date}
                        title={formatDateLabel(day.date, i18n.language)}
                        trailing={<StatusPill tone="warning" label={t('attendance.lateAt', { time: day.late_at })} />}
                      />
                    ))}
                  </ListGroup>
                </Section>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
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
    color: colors.brandText,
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
}));
