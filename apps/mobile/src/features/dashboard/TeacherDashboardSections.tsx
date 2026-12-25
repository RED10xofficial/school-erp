import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import type { DashboardChartPoint } from '../../api/parent';
import type { TeacherAttentionStudent, TeacherClassOption, TeacherDashboardAnnouncement, TeacherOverviewStat, TeacherScheduleItem, TeacherAttendanceSummary } from '../../api/teacher';

import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import {
  AnnouncementsTabIcon,
  AttendanceTabIcon,
  ChatTabIcon,
} from '../../ui/icons/TabIcons';
import { DashboardMiniBarChart, DashboardMiniLineChart } from './DashboardCharts';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radius, spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

function relativeTime(iso: string, t: (key: string, opts?: Record<string, unknown>) => string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 1) return t('parent.dashboard.time.justNow');
  if (hours < 24) return t('parent.dashboard.time.hoursAgo', { count: hours });
  const days = Math.floor(hours / 24);
  return t('parent.dashboard.time.daysAgo', { count: days });
}

function AttendanceDonut({ summary }: { summary: TeacherAttendanceSummary }) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const size = 88;
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.min(100, Math.max(0, summary.present_pct));
  const dash = (pct / 100) * c;

  return (
    <View style={styles.donutWrap}>
      <Svg width={size} height={size} accessibilityElementsHidden>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.errorMuted}
          strokeWidth={stroke}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.primaryAccent}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${dash} ${c - dash}`}
          strokeLinecap="round"
          rotation={-90}
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      <View style={styles.donutCenter}>
        <Text style={styles.donutPct}>{summary.present_pct}%</Text>
        <Text style={styles.donutLabel}>{t('teacher.dashboard.donutPresent')}</Text>
      </View>
    </View>
  );
}

type TeacherDashboardSectionsProps = {
  classes: TeacherClassOption[];
  activeDivisionId: string;
  overview: TeacherOverviewStat[];
  attendanceSummary: TeacherAttendanceSummary;
  subjectPerformance: DashboardChartPoint[];
  recentAssessments: DashboardChartPoint[];
  studentsAttention: TeacherAttentionStudent[];
  schedule: TeacherScheduleItem[];
  announcements: TeacherDashboardAnnouncement[];
  onSelectClass: (divisionId: string) => void;
  onMarkAttendance?: () => void;
  onAddAnnouncement?: () => void;
  onMessageParents?: () => void;
  onViewStudents?: () => void;
  onOpenTimetable?: () => void;
};

export function TeacherDashboardSections({
  classes,
  activeDivisionId,
  overview,
  attendanceSummary,
  subjectPerformance,
  recentAssessments,
  studentsAttention,
  schedule,
  announcements,
  onSelectClass,
  onMarkAttendance,
  onAddAnnouncement,
  onMessageParents,
  onViewStudents,
  onOpenTimetable,
}: TeacherDashboardSectionsProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [classOpen, setClassOpen] = useState(false);
  const activeClass = classes.find((c) => c.division_id === activeDivisionId) ?? classes[0];
  const chartW = (width - spacing.md * 2 - spacing.sm * 2) / 3 - spacing.md;

  const overviewLabels: Record<TeacherOverviewStat['id'], string> = {
    students: t('teacher.dashboard.stat.students'),
    present: t('teacher.dashboard.stat.present'),
    absent: t('teacher.dashboard.stat.absent'),
    pending_messages: t('teacher.dashboard.stat.pendingMessages'),
  };

  const issueLabels: Record<TeacherAttentionStudent['issue'], string> = {
    low_performance: t('teacher.dashboard.issue.lowPerformance'),
    incomplete_work: t('teacher.dashboard.issue.incompleteWork'),
    attendance_concern: t('teacher.dashboard.issue.attendanceConcern'),
  };

  const issueColors: Record<TeacherAttentionStudent['issue'], string> = {
    low_performance: colors.error,
    incomplete_work: colors.warning,
    attendance_concern: colors.warning,
  };

  return (
    <View style={styles.stack}>
      <GlassCard style={styles.classPanel}>
        <GlassPressable
          style={styles.classTrigger}
          onPress={() => setClassOpen((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={t('teacher.dashboard.selectClass')}
        >
          <Text style={styles.classLabel} numberOfLines={1}>
            {activeClass?.label ?? '—'}
            {activeClass?.role === 'main' ? ` · ${t('teacher.dashboard.mainClass')}` : ''}
          </Text>
          <Text style={styles.chevron}>{classOpen ? '▴' : '▾'}</Text>
        </GlassPressable>
        {classOpen ? (
          <View style={styles.classMenu}>
            {classes.map((item) => {
              const selected = item.division_id === activeDivisionId;
              return (
                <GlassPressable
                  key={item.division_id}
                  style={styles.classOption}
                  onPress={() => {
                    setClassOpen(false);
                    if (!selected) onSelectClass(item.division_id);
                  }}
                  accessibilityRole="menuitem"
                >
                  <Text style={[styles.classOptionText, selected ? styles.classOptionActive : null]}>
                    {item.label}
                    {item.role === 'main' ? ` · ${t('teacher.dashboard.mainClass')}` : ` · ${t('teacher.dashboard.secondaryClass')}`}
                  </Text>
                  {selected ? <Text style={styles.check}>✓</Text> : null}
                </GlassPressable>
              );
            })}
          </View>
        ) : null}
      </GlassCard>

      <View style={styles.quickRow}>
        {[
          { key: 'attendance', label: t('teacher.dashboard.quick.attendance'), Icon: AttendanceTabIcon, onPress: onMarkAttendance },
          { key: 'announce', label: t('teacher.dashboard.quick.announce'), Icon: AnnouncementsTabIcon, onPress: onAddAnnouncement },
          { key: 'chat', label: t('teacher.dashboard.quick.messages'), Icon: ChatTabIcon, onPress: onMessageParents },
        ].map(({ key, label, Icon, onPress }) => (
          <GlassPressable
            key={key}
            style={styles.quickCard}
            onPress={onPress}
            disabled={!onPress}
            accessibilityRole="button"
            accessibilityLabel={label}
          >
            <View style={styles.quickIcon}>
              <Icon color={colors.primaryAccent} size={22} />
            </View>
            <Text style={styles.quickLabel}>{label}</Text>
          </GlassPressable>
        ))}
      </View>

      <View style={styles.overviewHeader}>
        <Text style={styles.sectionTitle}>{t('teacher.dashboard.classOverview')}</Text>
        {onViewStudents ? (
          <GlassPressable onPress={onViewStudents} haptic="light" accessibilityRole="button">
            <Text style={styles.link}>{t('teacher.dashboard.viewAllStudents')}</Text>
          </GlassPressable>
        ) : null}
      </View>

      <View style={styles.statRow}>
        {overview.map((stat) => (
          <GlassCard key={stat.id} style={styles.statCard}>
            <Text style={styles.statValue}>{stat.value}</Text>
            <Text style={styles.statLabel}>{overviewLabels[stat.id]}</Text>
          </GlassCard>
        ))}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.analyticsRow}>
        <GlassCard style={styles.analyticsCard}>
          <Text style={styles.cardTitle}>{t('teacher.dashboard.attendance')}</Text>
          <AttendanceDonut summary={attendanceSummary} />
          <View style={styles.legend}>
            <Text style={styles.legendItem}>{attendanceSummary.present} {t('teacher.dashboard.stat.present')}</Text>
            <Text style={[styles.legendItem, { color: colors.error }]}>{attendanceSummary.absent} {t('teacher.dashboard.stat.absent')}</Text>
            <Text style={styles.legendItem}>
              {attendanceSummary.late} {t('teacher.dashboard.stat.late')}
            </Text>
          </View>
        </GlassCard>

        <GlassCard style={styles.analyticsCard}>
          <Text style={styles.cardTitle}>{t('teacher.dashboard.classPerformance')}</Text>
          {subjectPerformance.length > 0 ? (
            <DashboardMiniLineChart data={subjectPerformance} width={Math.max(chartW, 120)} height={88} />
          ) : (
            <Text style={styles.empty}>{t('teacher.dashboard.performanceEmpty')}</Text>
          )}
        </GlassCard>

        <GlassCard style={styles.analyticsCard}>
          <Text style={styles.cardTitle}>{t('teacher.dashboard.recentAssessments')}</Text>
          {recentAssessments.length > 0 ? (
            <DashboardMiniBarChart data={recentAssessments} width={Math.max(chartW, 120)} height={88} />
          ) : (
            <Text style={styles.empty}>{t('teacher.dashboard.assessmentsEmpty')}</Text>
          )}
        </GlassCard>
      </ScrollView>

      <View style={styles.detailRow}>
        <GlassCard style={styles.detailCard}>
          <Text style={styles.cardTitle}>{t('teacher.dashboard.studentsAttention')}</Text>
          {studentsAttention.length > 0 ? (
            studentsAttention.map((s) => (
              <View key={`${s.student_id}-${s.issue}`} style={styles.attentionRow}>
                <Text style={styles.attentionName} numberOfLines={1}>
                  {s.display_name}
                  {s.subject_name !== '—' ? ` (${s.subject_name})` : ''}
                </Text>
                <Text style={[styles.attentionIssue, { color: issueColors[s.issue] }]}>
                  {issueLabels[s.issue]}
                </Text>
              </View>
            ))
          ) : (
            <Text style={styles.empty}>{t('teacher.dashboard.attentionEmpty')}</Text>
          )}
        </GlassCard>

        <GlassCard style={styles.detailCard}>
          <Text style={styles.cardTitle}>{t('teacher.dashboard.todaySchedule')}</Text>
          {schedule.length > 0 ? (
            schedule.map((slot) => (
              <View key={`${slot.time}-${slot.subject_name}-${slot.class_label}`} style={styles.scheduleRow}>
                <Text style={styles.scheduleTime}>{slot.time}</Text>
                <View style={styles.scheduleCopy}>
                  <Text style={styles.scheduleSubject}>{slot.subject_name}</Text>
                  <Text style={styles.scheduleRoom}>{slot.class_label}</Text>
                  {slot.instead_of ? (
                    <Text style={styles.scheduleRoom}>{t('teacher.covers.insteadOf', { name: slot.instead_of })}</Text>
                  ) : null}
                </View>
              </View>
            ))
          ) : (
            <Text style={styles.empty}>{t('teacher.dashboard.scheduleEmpty')}</Text>
          )}
          {onOpenTimetable ? (
            <GlassPressable
              style={styles.addAnnounceBtn}
              onPress={onOpenTimetable}
              accessibilityRole="button"
              accessibilityLabel={t('timetable.week')}
            >
              <Text style={styles.addAnnounceText}>{t('timetable.week')}</Text>
            </GlassPressable>
          ) : null}
        </GlassCard>

        <GlassCard style={styles.detailCard}>
          <Text style={styles.cardTitle}>{t('teacher.dashboard.announcements')}</Text>
          {announcements.length > 0 ? (
            announcements.slice(0, 3).map((a) => (
              <View key={a.id} style={styles.announceRow}>
                <Text style={styles.announceTitle} numberOfLines={1}>{a.title}</Text>
                <Text style={styles.announceBody} numberOfLines={2}>{a.body}</Text>
                <Text style={styles.announceTime}>{relativeTime(a.published_at, t)}</Text>
              </View>
            ))
          ) : (
            <Text style={styles.empty}>{t('teacher.dashboard.announcementsEmpty')}</Text>
          )}
          {onAddAnnouncement ? (
            <GlassPressable
              style={styles.addAnnounceBtn}
              onPress={onAddAnnouncement}
              accessibilityRole="button"
              accessibilityLabel={t('teacher.dashboard.addAnnouncement')}
            >
              <Text style={styles.addAnnounceText}>+ {t('teacher.dashboard.addAnnouncement')}</Text>
            </GlassPressable>
          ) : null}
        </GlassCard>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ appearance, colors, glass }) => ({
  stack: { gap: spacing.md },
  classPanel: { padding: spacing.sm, gap: spacing.sm },
  classTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.primaryAccent,
  },
  classLabel: {
    flex: 1,
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.brandText,
  },
  chevron: { color: colors.primaryAccent, fontSize: 14, marginLeft: spacing.sm },
  classMenu: { gap: 2 },
  classOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.md,
  },
  classOptionText: {
    flex: 1,
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.text,
  },
  classOptionActive: { fontFamily: fonts.semibold, color: colors.brandText },
  check: { color: colors.primaryAccent, fontFamily: fonts.semibold },
  quickRow: { flexDirection: 'row', gap: spacing.sm },
  quickCard: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: appearance === 'dark' ? glass.chipFill : 'rgba(255,255,255,0.5)',
    ...(appearance === 'dark'
      ? { borderWidth: 1, borderColor: glass.edgeBorder, paddingVertical: spacing.md - 1 }
      : null),
  },
  quickIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    fontSize: typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.brandText,
    textAlign: 'center',
  },
  overviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  link: {
    fontSize: typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.primaryAccent,
  },
  statRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  statCard: {
    width: '48%',
    flexGrow: 1,
    padding: spacing.sm,
    alignItems: 'center',
    gap: 2,
    minHeight: 72,
  },
  statValue: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.brandText,
  },
  statLabel: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
  },
  analyticsRow: { flexDirection: 'row', gap: spacing.sm, paddingRight: spacing.md },
  analyticsCard: {
    width: 148,
    padding: spacing.sm,
    gap: spacing.sm,
    minHeight: 160,
  },
  cardTitle: {
    fontSize: typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  donutWrap: { alignSelf: 'center', justifyContent: 'center' },
  donutCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  donutPct: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.brandText,
  },
  donutLabel: {
    fontSize: 10,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  legend: { gap: 2 },
  legendItem: {
    fontSize: 10,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  empty: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    paddingVertical: spacing.sm,
  },
  detailRow: { gap: spacing.sm },
  detailCard: { padding: spacing.md, gap: spacing.sm },
  attentionRow: { gap: 2, paddingVertical: 4 },
  attentionName: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  attentionIssue: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
  },
  scheduleRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingVertical: 4,
  },
  scheduleTime: {
    width: 52,
    fontSize: typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.primaryAccent,
  },
  scheduleCopy: { flex: 1, gap: 1 },
  scheduleSubject: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  scheduleRoom: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  announceRow: { gap: 2, paddingVertical: 4 },
  announceTitle: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  announceBody: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  announceTime: {
    fontSize: 10,
    fontFamily: fonts.regular,
    color: colors.textTertiary,
  },
  addAnnounceBtn: {
    marginTop: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primaryAccent,
    alignItems: 'center',
  },
  addAnnounceText: {
    fontSize: typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.primaryAccent,
  },
}));
