import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { DashboardActivity, DashboardChartPoint, DashboardRank } from '../../api/parent';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { fonts } from '../../theme/typography';
import { CARD_GAP, dashboardTones } from './dashboard-theme';
import { DashboardCard, DashboardCardTitle } from './DashboardCard';
import { BallIcon, MedalIcon, MusicIcon, PaletteIcon, StarIcon } from './DashboardIcons';
import { SubjectBars, TestColumns } from './StudentCharts';

const summarise = (data: DashboardChartPoint[]) =>
  data.map((point) => `${point.label} ${point.value}`).join(', ');

type DashboardMarksSectionProps = {
  subjectPerformance: DashboardChartPoint[];
  recentTests: DashboardChartPoint[];
  rank: DashboardRank;
  onPressMarks?: () => void;
};

/** Subject scores, then recent tests beside the class band. Nothing until marks are published. */
export function DashboardMarksSection({
  subjectPerformance,
  recentTests,
  rank,
  onPressMarks,
}: DashboardMarksSectionProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  if (subjectPerformance.length === 0 && recentTests.length === 0) return null;
  const subjectsTitle = t('parent.dashboard.subjectPerformance');
  const testsTitle = t('parent.dashboard.recentTests');

  return (
    <>
      {subjectPerformance.length > 0 ? (
        <DashboardCard
          onPress={onPressMarks}
          accessibilityLabel={`${subjectsTitle}: ${summarise(subjectPerformance)}`}
        >
          <DashboardCardTitle>{subjectsTitle}</DashboardCardTitle>
          <SubjectBars data={subjectPerformance} />
        </DashboardCard>
      ) : null}
      <View style={styles.row}>
        {recentTests.length > 0 ? (
          <DashboardCard
            style={styles.half}
            accessibilityLabel={`${testsTitle}: ${summarise(recentTests)}`}
          >
            <DashboardCardTitle>{testsTitle}</DashboardCardTitle>
            <TestColumns data={recentTests} />
          </DashboardCard>
        ) : null}
        <DashboardRankCard rank={rank} />
      </View>
    </>
  );
}

/**
 * Class band. Parents only ever see a broad band for their own child — never an exact
 * position or other children's marks (catalogue §12.7 / "Not building").
 */
export function DashboardRankCard({ rank }: { rank: DashboardRank }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const hasMarks = rank.rank_label !== '—';

  return (
    <DashboardCard style={styles.half}>
      <DashboardCardTitle>{t('parent.dashboard.bandTitle')}</DashboardCardTitle>
      <View style={styles.rankBody}>
        <MedalIcon size={50} />
        {rank.tier ? (
          <Text style={styles.rankCaption}>
            <Text style={styles.rankValue}>{rank.tier}</Text> {t('parent.dashboard.bandInClass')}
          </Text>
        ) : (
          <Text style={styles.rankCaption}>
            {t(hasMarks ? 'parent.dashboard.bandKeepGoing' : 'parent.dashboard.bandPlaceholder')}
          </Text>
        )}
      </View>
    </DashboardCard>
  );
}

const ACTIVITY_ICONS = {
  sports: BallIcon,
  arts: PaletteIcon,
  music: MusicIcon,
  other: StarIcon,
} as const;

/** Extracurricular activities. Left out entirely when the student has none. */
export function DashboardActivitiesCard({ activities }: { activities: DashboardActivity[] }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const tones = dashboardTones(useAppTheme());
  if (activities.length === 0) return null;

  return (
    <DashboardCard>
      <DashboardCardTitle>{t('parent.dashboard.extracurricular')}</DashboardCardTitle>
      {activities.map((activity) => {
        const Icon = ACTIVITY_ICONS[activity.icon] ?? StarIcon;
        return (
          <View key={activity.id} style={styles.activity} accessible>
            <View style={styles.activityIcon}>
              <Icon color={tones.accent} size={22} />
            </View>
            <View style={styles.activityText}>
              <Text style={styles.activityTitle} numberOfLines={1}>
                {activity.title}
              </Text>
              {activity.subtitle ? (
                <Text style={styles.activitySubtitle} numberOfLines={1}>
                  {activity.subtitle}
                </Text>
              ) : null}
            </View>
          </View>
        );
      })}
    </DashboardCard>
  );
}

const useStyles = createThemedStyles((theme) => {
  const tones = dashboardTones(theme);
  return {
    row: { flexDirection: 'row', gap: CARD_GAP },
    half: { flex: 1 },
    rankBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
    rankValue: { fontFamily: fonts.semibold, color: tones.ink },
    rankCaption: {
      fontSize: 14,
      lineHeight: 19,
      fontFamily: fonts.regular,
      color: tones.inkSoft,
      textAlign: 'center',
    },
    activity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    activityIcon: {
      width: 44,
      height: 44,
      borderRadius: 14,
      borderCurve: 'continuous',
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: tones.iconFill,
    },
    activityText: { flex: 1, gap: 1 },
    activityTitle: { fontSize: 15, lineHeight: 20, fontFamily: fonts.semibold, color: tones.ink },
    activitySubtitle: {
      fontSize: 13,
      lineHeight: 18,
      fontFamily: fonts.regular,
      color: tones.inkSoft,
    },
  };
});
