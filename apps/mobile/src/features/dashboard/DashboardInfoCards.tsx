import { Text, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { DashboardActivity, DashboardChartPoint, DashboardRank } from '../../api/parent';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassCard } from '../../ui/glass/GlassCard';
import { IconTile } from '../../ui/layout/IconTile';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Section } from '../../ui/layout/Section';
import { DashboardMiniBarChart, DashboardMiniLineChart } from './DashboardCharts';
import { BallIcon, MusicIcon, PaletteIcon, StarIcon } from './DashboardIcons';

const CHART_HEIGHT = 120;

type ChartBlockProps = {
  title: string;
  kind: 'line' | 'bar';
  data: DashboardChartPoint[];
  emptyLabel: string;
  width: number;
};

function ChartBlock({ title, kind, data, emptyLabel, width }: ChartBlockProps) {
  const styles = useStyles();
  const Chart = kind === 'line' ? DashboardMiniLineChart : DashboardMiniBarChart;

  return (
    <View style={styles.block} accessible accessibilityLabel={`${title}: ${data.map((d) => `${d.label} ${d.value}`).join(', ') || emptyLabel}`}>
      <Text style={styles.blockTitle}>{title}</Text>
      {data.length > 0 ? (
        <>
          <Chart data={data} width={width} height={CHART_HEIGHT} />
          <View style={styles.axis}>
            {data.map((d) => (
              <Text key={d.label} style={styles.axisLabel} numberOfLines={1}>
                {d.label}
              </Text>
            ))}
          </View>
        </>
      ) : (
        <Text style={styles.empty}>{emptyLabel}</Text>
      )}
    </View>
  );
}

type DashboardChartsRowProps = {
  subjectPerformance: DashboardChartPoint[];
  recentTests: DashboardChartPoint[];
};

/** Subject performance and recent tests, full width in one card. */
export function DashboardChartsRow({ subjectPerformance, recentTests }: DashboardChartsRowProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const chartWidth = width - spacing.md * 4;

  return (
    <GlassCard padding="md">
      <ChartBlock
        title={t('parent.dashboard.subjectPerformance')}
        kind="line"
        data={subjectPerformance}
        emptyLabel={t('parent.dashboard.subjectPerformanceEmpty')}
        width={chartWidth}
      />
      <View style={styles.rule} />
      <ChartBlock
        title={t('parent.dashboard.recentTests')}
        kind="bar"
        data={recentTests}
        emptyLabel={t('parent.dashboard.recentTestsEmpty')}
        width={chartWidth}
      />
    </GlassCard>
  );
}

/**
 * Class band row. Parents only ever see a broad band for their own child — never an exact
 * rank or other children's marks (catalogue §12.7 / "Not building").
 */
export function DashboardRankCard({ rank }: { rank: DashboardRank }) {
  const { t } = useTranslation();
  const hasMarks = rank.rank_label !== '—';
  const subtitle = rank.tier
    ? t('parent.dashboard.bandTier', { band: rank.tier })
    : hasMarks
      ? t('parent.dashboard.bandKeepGoing')
      : t('parent.dashboard.bandPlaceholder');

  return (
    <ListGroup>
      <ListRow
        title={t('parent.dashboard.bandTitle')}
        subtitle={subtitle}
        leading={<IconTile Icon={StarIcon} tone="warning" />}
      />
    </ListGroup>
  );
}

const ACTIVITY_ICONS = { sports: BallIcon, arts: PaletteIcon, music: MusicIcon, other: StarIcon } as const;

/** Extracurricular activities as a grouped list. */
export function DashboardActivitiesCard({ activities }: { activities: DashboardActivity[] }) {
  const { t } = useTranslation();
  const styles = useStyles();

  return (
    <Section title={t('parent.dashboard.extracurricular')}>
      {activities.length > 0 ? (
        <ListGroup>
          {activities.map((activity) => (
            <ListRow
              key={activity.id}
              title={activity.title}
              subtitle={activity.subtitle}
              leading={<IconTile Icon={ACTIVITY_ICONS[activity.icon] ?? StarIcon} />}
            />
          ))}
        </ListGroup>
      ) : (
        <GlassCard padding="md">
          <Text style={styles.empty}>{t('parent.dashboard.activitiesEmpty')}</Text>
        </GlassCard>
      )}
    </Section>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  block: { gap: spacing.sm },
  blockTitle: { fontSize: typeScale.body, fontFamily: fonts.semibold, color: colors.text },
  rule: { height: 1, backgroundColor: colors.border, opacity: 0.7, marginVertical: spacing.md },
  axis: { flexDirection: 'row', justifyContent: 'space-between', paddingLeft: 28, paddingRight: 8 },
  axisLabel: {
    flex: 1,
    fontSize: typeScale.caption - 1,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
  },
  empty: { fontSize: typeScale.link, fontFamily: fonts.regular, color: colors.textMuted },
}));
