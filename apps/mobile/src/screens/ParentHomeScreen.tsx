import { useCallback, useEffect, useMemo, useState } from 'react';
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

import { ChildAvatarMark } from '../components/ChildAvatarTile';
import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import { ParentHomeHero } from '../components/ParentHomeHero';
import { SwitchChildIcon } from '../components/TabIcons';
import type { AttendanceStatus, DashboardSection, DashboardShell, LinkedContactMarksSubjectRow } from '../lib/api';
import { getDashboardMobile, listLinkedContactMarksMobile } from '../lib/api';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, glass, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentHomeScreenProps = {
  guardianName?: string;
  multiChild?: boolean;
  onOpenAttendance?: () => void;
  onOpenAnnouncements?: () => void;
  onOpenMarks?: () => void;
  onSwitchChild?: () => void;
};

const EMPTY_TREND: Array<{ label: string; value: number }> = [];

const STATUS_KEYS: Record<AttendanceStatus, string> = {
  present: 'parent.dashboard.status.present',
  absent: 'parent.dashboard.status.absent',
  leave: 'parent.dashboard.status.leave',
  unmarked: 'parent.dashboard.status.unmarked',
};

function sectionById(sections: DashboardSection[], id: string) {
  return sections.find((s) => s.id === id);
}

function statusTone(status: AttendanceStatus | undefined) {
  switch (status) {
    case 'present':
      return { bg: colors.successMuted, fg: colors.success };
    case 'absent':
      return { bg: colors.errorMuted, fg: colors.error };
    case 'leave':
      return { bg: colors.warningMuted, fg: colors.warning };
    default:
      return { bg: colors.primaryMuted, fg: colors.primaryAccent };
  }
}

export function ParentHomeScreen({
  guardianName,
  multiChild = false,
  onOpenAttendance,
  onOpenAnnouncements,
  onOpenMarks,
  onSwitchChild,
}: ParentHomeScreenProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<DashboardShell | null>(null);
  const [marksSummary, setMarksSummary] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('parent.error.load'));
      return false;
    }
    const [dash, marks] = await Promise.all([
      getDashboardMobile(token),
      listLinkedContactMarksMobile(token),
    ]);
    if (!dash.ok) {
      setError(t('parent.error.load'));
      return false;
    }
    setData(dash.body as DashboardShell);
    // AC-2 / AC-3: home card from published marks only
    if (marks.ok) {
      const page = marks.body as { subjects?: LinkedContactMarksSubjectRow[] };
      const published = (page.subjects ?? []).filter((s) => s.status === 'published' && s.score != null);
      if (published.length > 0) {
        const avg = published.reduce((sum, s) => sum + (s.score ?? 0), 0) / published.length;
        setMarksSummary(String(Math.round(avg)));
      } else {
        setMarksSummary(null);
      }
    } else if (marks.status === 403) {
      setMarksSummary(null);
    }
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

  const achievement = useMemo(
    () => (data ? sectionById(data.sections, 'overall_score') : undefined),
    [data],
  );
  const attendance = useMemo(
    () => (data ? sectionById(data.sections, 'attendance') : undefined),
    [data],
  );
  const todayCovered = useMemo(
    () => (data ? sectionById(data.sections, 'today_covered') : undefined),
    [data],
  );
  const assignments = useMemo(
    () => (data ? sectionById(data.sections, 'home_assignments') : undefined),
    [data],
  );

  const trend = achievement?.trend ?? EMPTY_TREND;
  const trendMax = Math.max(1, ...trend.map((p) => p.value));

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primaryAccent} />
        <Text style={styles.loadingHint}>{t('parent.switch.loading')}</Text>
      </View>
    );
  }

  if (error || !data) {
    return (
      <View style={styles.center}>
        <Text style={styles.error}>{error ?? t('parent.error.load')}</Text>
      </View>
    );
  }

  const status = (attendance?.today_status ?? 'unmarked') as AttendanceStatus;
  const tone = statusTone(status);
  const statusLabel = t(STATUS_KEYS[status]);
  const classLine = `${data.student.class_name} · ${data.student.division_name}`;
  const achievementValue =
    marksSummary ?? achievement?.placeholder ?? t('parent.dashboard.placeholderScore');

  return (
    <ScrollView
      style={styles.scrollView}
      contentContainerStyle={[
        styles.scroll,
        {
          ...glassScrollInsets(),
          paddingTop: Math.max(insets.top, spacing.md) + spacing.lg,
        },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => void handleRefresh()}
          tintColor={colors.primaryAccent}
          colors={[colors.primaryAccent]}
        />
      }
    >
      <ParentHomeHero
        greetingName={guardianName || data.student.display_name}
        achievementValue={achievementValue}
        statusLabel={statusLabel}
        classLine={classLine}
        onOpenMarks={onOpenMarks}
        onOpenAttendance={onOpenAttendance}
      />

      <GlassPanel style={styles.profileCard}>
        <View style={styles.profileRow}>
          <ChildAvatarMark child={data.student} size={56} />
          <View style={styles.profileText}>
            <Text style={styles.profileName} numberOfLines={1}>
              {data.student.display_name}
            </Text>
            <Text style={styles.profileMeta} numberOfLines={1}>
              {classLine}
            </Text>
          </View>
          {multiChild && onSwitchChild ? (
            <GlassPressable
              style={styles.switchBtn}
              haptic="selection"
              onPress={onSwitchChild}
              accessibilityRole="button"
              accessibilityLabel={t('parent.switch.title')}
            >
              <SwitchChildIcon color={colors.primaryAccent} />
            </GlassPressable>
          ) : null}
        </View>
      </GlassPanel>

      {/* Overall achievement — F9 published marks average */}
      <GlassPressable
        haptic="light"
        onPress={onOpenMarks}
        disabled={!onOpenMarks}
        accessibilityRole={onOpenMarks ? 'button' : undefined}
        accessibilityLabel={t('parent.marks.title')}
      >
        <GlassPanel style={styles.achievementCard}>
          <Text style={styles.cardLabel}>{t('parent.dashboard.achievement')}</Text>
          <Text style={styles.achievementValue}>{achievementValue}</Text>
          {trend.length > 0 ? (
            <>
              <Text style={styles.chartSubtitle}>{t('parent.dashboard.achievementTrend')}</Text>
              <View style={styles.chartRow}>
                {trend.map((point) => {
                  const barPx = Math.max(8, Math.round((point.value / trendMax) * 96));
                  return (
                    <View key={point.label} style={styles.chartCol}>
                      <View style={styles.chartTrack}>
                        <View style={[styles.chartBar, { height: barPx }]} />
                      </View>
                      <Text style={styles.chartLabel}>{point.label}</Text>
                    </View>
                  );
                })}
              </View>
            </>
          ) : null}
        </GlassPanel>
      </GlassPressable>

      {/* Single attendance fact — detail on Attendance screen */}
      <GlassPressable
        haptic="light"
        onPress={onOpenAttendance}
        disabled={!onOpenAttendance}
        accessibilityRole={onOpenAttendance ? 'button' : undefined}
        accessibilityLabel={`${t('parent.dashboard.attendanceLine')}: ${statusLabel}`}
      >
        <GlassPanel style={styles.attendanceRow}>
          <Text style={styles.attendanceLabel}>{t('parent.dashboard.attendanceLine')}</Text>
          <View style={[styles.statusPill, { backgroundColor: tone.bg }]}>
            <Text style={[styles.statusPillText, { color: tone.fg }]}>{statusLabel}</Text>
          </View>
        </GlassPanel>
      </GlassPressable>

      <GlassPressable
        haptic="light"
        onPress={onOpenAnnouncements}
        disabled={!onOpenAnnouncements}
        accessibilityRole={onOpenAnnouncements ? 'button' : undefined}
        accessibilityLabel={t('parent.dashboard.quick.announcements')}
      >
        <GlassPanel style={styles.attendanceRow}>
          <Text style={styles.attendanceLabel}>{t('parent.dashboard.quick.announcements')}</Text>
          <Text style={styles.announceChevron}>›</Text>
        </GlassPanel>
      </GlassPressable>

      <GlassPressable
        haptic="light"
        onPress={onOpenMarks}
        disabled={!onOpenMarks}
        accessibilityRole={onOpenMarks ? 'button' : undefined}
        accessibilityLabel={t('parent.marks.title')}
      >
        <GlassPanel style={styles.attendanceRow}>
          <Text style={styles.attendanceLabel}>{t('parent.marks.title')}</Text>
          <Text style={styles.announceChevron}>›</Text>
        </GlassPanel>
      </GlassPressable>

      <GlassPanel style={styles.listCard}>
        {(todayCovered?.items?.length ?? 0) > 0 ? (
          todayCovered!.items!.map((line) => (
            <Text key={line} style={styles.listItem}>
              {line}
            </Text>
          ))
        ) : (
          <Text style={styles.listEmpty}>
            {todayCovered?.placeholder ?? t('parent.dashboard.placeholderTimetable')}
          </Text>
        )}
      </GlassPanel>

      <Text style={styles.sectionTitle}>{t('parent.dashboard.homeAssignments')}</Text>
      <GlassPanel style={styles.listCard}>
        {(assignments?.items?.length ?? 0) > 0 ? (
          assignments!.items!.map((line) => (
            <Text key={line} style={styles.listItem}>
              {line}
            </Text>
          ))
        ) : (
          <Text style={styles.listEmpty}>
            {assignments?.placeholder ?? t('parent.dashboard.placeholderTimetable')}
          </Text>
        )}
      </GlassPanel>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollView: { flex: 1, backgroundColor: 'transparent' },
  scroll: { gap: spacing.md },
  profileCard: {
    padding: spacing.md,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  profileText: { flex: 1, gap: spacing.sm },
  profileName: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  profileMeta: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  switchBtn: {
    width: touch.min,
    height: touch.min,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: glass.fieldFill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
  },
  pressed: { opacity: 0.85 },
  achievementCard: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  cardLabel: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  achievementValue: {
    fontSize: typeScale.brand,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  chartSubtitle: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    marginTop: spacing.sm,
  },
  chartRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: spacing.sm,
    height: 112,
    marginTop: spacing.sm,
  },
  chartCol: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
    height: '100%',
  },
  chartTrack: {
    flex: 1,
    width: '72%',
    justifyContent: 'flex-end',
    borderRadius: radius.md,
    backgroundColor: glass.chartTrack,
    overflow: 'hidden',
    minHeight: 96,
  },
  chartBar: {
    width: '100%',
    backgroundColor: colors.primaryAccent,
    borderTopLeftRadius: radius.sm,
    borderTopRightRadius: radius.sm,
  },
  chartLabel: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  attendanceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    minHeight: touch.comfort,
  },
  attendanceLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  statusPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  statusPillText: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
  },
  announceChevron: {
    fontSize: typeScale.title,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  sectionTitle: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.text,
    marginTop: spacing.sm,
  },
  listCard: {
    padding: spacing.md,
    gap: spacing.sm,
  },
  listItem: {
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
    lineHeight: typeScale.input * 1.4,
  },
  listEmpty: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  loadingHint: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  error: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.error,
    textAlign: 'center',
  },
});
