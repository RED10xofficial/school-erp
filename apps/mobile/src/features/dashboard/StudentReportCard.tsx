import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Svg, { Defs, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';

import type { DashboardBriefing, DashboardStatCard, LinkedChildSummary } from '../../api/parent';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { SwitchChildIcon } from '../../ui/icons/TabIcons';
import { CARD_RADIUS, reportTones } from './dashboard-theme';
import { ProgressRing } from './StudentCharts';

const RING_SIZE = 104;
const NO_VALUE = '—';

type StudentReportCardProps = {
  child: LinkedChildSummary;
  briefing: DashboardBriefing;
  stats: DashboardStatCard[];
  /** Present only when the parent has more than one linked child. */
  onSwitchChild?: () => void;
  onPressMarks?: () => void;
  onPressAttendance?: () => void;
};

/** Who this is, how they are doing, and whether they are in school today. */
export function StudentReportCard({
  child,
  briefing,
  stats,
  onSwitchChild,
  onPressMarks,
  onPressAttendance,
}: StudentReportCardProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const statValue = (id: DashboardStatCard['id']) => {
    const value = stats.find((stat) => stat.id === id)?.value;
    return value && value !== NO_VALUE ? value : null;
  };
  const marks = statValue('marks');
  const attendance = statValue('attendance');
  const studyHours = statValue('study_hours');
  const classLine = `${child.class_name} ${child.division_name}`.trim();
  const marksLabel = t('parent.dashboard.stat.marks');
  const attendanceLabel = t('parent.dashboard.stat.attendance');
  const statusLabel = briefing.today_late_at
    ? t('attendance.lateAt', { time: briefing.today_late_at })
    : t(`parent.dashboard.status.${briefing.today_attendance}`);
  const half = briefing.today_half_leave && t(`attendance.halfLeave.${briefing.today_half_leave}`);
  // Before the register is kept, the leave alone says more than "not marked yet".
  const todayLabel = !half ? statusLabel : briefing.today_attendance === 'unmarked' ? half : `${statusLabel} · ${half}`;
  const noMarks = t('parent.dashboard.subjectPerformanceEmpty');
  const noAttendance = t('parent.dashboard.chartEmpty');

  return (
    <View style={styles.card}>
      <Svg width="100%" height="100%" style={styles.art} accessibilityElementsHidden>
        <Defs>
          <LinearGradient id="report" x1="0" y1="0" x2="0.6" y2="1">
            <Stop offset="0" stopColor={reportTones.start} />
            <Stop offset="1" stopColor={reportTones.end} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#report)" />
      </Svg>

      <View style={styles.head}>
        <View style={styles.who}>
          <Text style={styles.name} numberOfLines={2} accessibilityRole="header">
            {child.display_name}
          </Text>
          {classLine ? (
            <Text style={styles.classLine} numberOfLines={1}>
              {classLine}
            </Text>
          ) : null}
        </View>
        {onSwitchChild ? (
          <GlassPressable
            style={styles.switch}
            onPress={onSwitchChild}
            haptic="selection"
            accessibilityRole="button"
            accessibilityLabel={t('parent.switch.title')}
          >
            <SwitchChildIcon color={reportTones.ink} size={20} />
          </GlassPressable>
        ) : null}
      </View>

      <View style={styles.figures}>
        <GlassPressable
          style={styles.marks}
          onPress={onPressMarks}
          disabled={!onPressMarks}
          accessibilityRole="button"
          accessibilityLabel={`${marksLabel}: ${marks ?? noMarks}`}
        >
          <Text style={styles.label} maxFontSizeMultiplier={1.3}>
            {marksLabel}
          </Text>
          {marks ? (
            <Text style={styles.marksValue} numberOfLines={1} maxFontSizeMultiplier={1.1}>
              {marks}
            </Text>
          ) : (
            <Text style={styles.noValue}>{noMarks}</Text>
          )}
        </GlassPressable>
        <GlassPressable
          onPress={onPressAttendance}
          disabled={!onPressAttendance}
          accessibilityRole="button"
          accessibilityLabel={`${attendanceLabel}: ${attendance ?? noAttendance}`}
        >
          <ProgressRing
            percent={attendance ? parseInt(attendance, 10) : null}
            size={RING_SIZE}
            strokeWidth={9}
            color={reportTones.gold}
            track={reportTones.track}
          >
            <Text style={styles.ringValue} maxFontSizeMultiplier={1.1}>
              {attendance ?? NO_VALUE}
            </Text>
            <Text
              style={styles.ringLabel}
              numberOfLines={1}
              adjustsFontSizeToFit
              maxFontSizeMultiplier={1}
            >
              {attendanceLabel}
            </Text>
          </ProgressRing>
        </GlassPressable>
      </View>

      <KasavuBorder />
      <View style={styles.footer}>
        <Fact label={t('parent.dashboard.attendanceLine')} value={todayLabel} />
        {studyHours ? (
          <Fact label={t('parent.dashboard.stat.studyHours')} value={studyHours} />
        ) : null}
      </View>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const styles = useStyles();
  return (
    <View style={styles.fact} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

/** Gold temple border, as woven along the edge of a kasavu sari. */
function KasavuBorder() {
  return (
    <Svg width="100%" height={11} accessibilityElementsHidden>
      <Defs>
        <Pattern id="temple" width={10} height={7} patternUnits="userSpaceOnUse">
          <Path d="M0.8 7 5 0.8 9.2 7Z" fill={reportTones.gold} />
        </Pattern>
      </Defs>
      <Rect width="100%" height={7} fill="url(#temple)" />
      <Rect y={8} width="100%" height={3} fill={reportTones.gold} />
    </Svg>
  );
}

const useStyles = createThemedStyles(() => ({
  card: {
    borderRadius: CARD_RADIUS,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: reportTones.end,
    boxShadow: '0px 12px 28px rgba(6, 71, 68, 0.28)',
  },
  art: { position: 'absolute', top: 0, left: 0 },
  head: { flexDirection: 'row', gap: 12, paddingTop: 18, paddingHorizontal: 18 },
  who: { flex: 1, gap: 2 },
  name: {
    fontSize: 22,
    lineHeight: 28,
    fontFamily: fonts.semibold,
    color: reportTones.ink,
    letterSpacing: -0.2,
  },
  classLine: { fontSize: 15, lineHeight: 20, fontFamily: fonts.regular, color: reportTones.inkSoft },
  switch: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: reportTones.control,
  },
  figures: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 16,
    paddingTop: 10,
    paddingHorizontal: 18,
    paddingBottom: 18,
  },
  marks: { flex: 1, minHeight: 72, justifyContent: 'flex-end' },
  label: { fontSize: 15, lineHeight: 21, fontFamily: fonts.regular, color: reportTones.inkSoft },
  marksValue: {
    fontSize: 56,
    lineHeight: 62,
    fontFamily: fonts.semibold,
    color: reportTones.ink,
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
  },
  noValue: { fontSize: 17, lineHeight: 24, fontFamily: fonts.semibold, color: reportTones.ink },
  ringValue: {
    fontSize: 24,
    lineHeight: 29,
    fontFamily: fonts.semibold,
    color: reportTones.ink,
    fontVariant: ['tabular-nums'],
  },
  ringLabel: {
    maxWidth: RING_SIZE - 28,
    fontSize: 12,
    lineHeight: 16,
    fontFamily: fonts.regular,
    color: reportTones.inkSoft,
  },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: 16,
    rowGap: 4,
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: reportTones.footer,
  },
  fact: { flexDirection: 'row', alignItems: 'baseline', gap: 7, flexShrink: 1 },
  factLabel: { fontSize: 14, fontFamily: fonts.regular, color: reportTones.inkSoft },
  factValue: { flexShrink: 1, fontSize: 14, fontFamily: fonts.semibold, color: reportTones.ink },
}));
