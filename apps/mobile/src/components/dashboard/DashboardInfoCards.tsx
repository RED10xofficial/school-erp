import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import type { DashboardChartPoint, DashboardRank } from '../../lib/api';
import { GlassPanel } from '../GlassPanel';
import { DashboardMiniBarChart, DashboardMiniLineChart } from './DashboardCharts';
import { colors, spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

function ChartGlyph({ kind }: { kind: 'line' | 'bar' }) {
  const tint = colors.textMuted;
  if (kind === 'line') {
    return (
      <Svg width={16} height={16} viewBox="0 0 24 24" accessibilityElementsHidden>
        <Path
          d="M4 18 9 11l4 4 7-9"
          fill="none"
          stroke={tint}
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Path d="M6 18V10M12 18V6M18 18V13" stroke={tint} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

type ChartCardProps = {
  title: string;
  kind: 'line' | 'bar';
  data: DashboardChartPoint[];
  emptyLabel: string;
};

function ChartCard({ title, kind, data, emptyLabel }: ChartCardProps) {
  const { width } = useWindowDimensions();
  const chartW = (width - spacing.md * 2 - spacing.sm) / 2 - spacing.md * 2;

  return (
    <GlassPanel style={styles.chartCard}>
      <View style={styles.chartHeader}>
        <Text style={styles.chartTitle}>{title}</Text>
        <ChartGlyph kind={kind} />
      </View>
      {data.length > 0 ? (
        <>
          {kind === 'line' ? (
            <DashboardMiniLineChart data={data} width={Math.max(chartW, 120)} />
          ) : (
            <DashboardMiniBarChart data={data} width={Math.max(chartW, 120)} />
          )}
          <View style={styles.axisLabels}>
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
    </GlassPanel>
  );
}

type DashboardChartsRowProps = {
  subjectPerformance: DashboardChartPoint[];
  recentTests: DashboardChartPoint[];
};

export function DashboardChartsRow({ subjectPerformance, recentTests }: DashboardChartsRowProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.row}>
      <ChartCard
        title={t('parent.dashboard.subjectPerformance')}
        kind="line"
        data={subjectPerformance}
        emptyLabel={t('parent.dashboard.subjectPerformanceEmpty')}
      />
      <ChartCard
        title={t('parent.dashboard.recentTests')}
        kind="bar"
        data={recentTests}
        emptyLabel={t('parent.dashboard.recentTestsEmpty')}
      />
    </View>
  );
}

type DashboardRankCardProps = {
  rank: DashboardRank;
};

export function DashboardRankCard({ rank }: DashboardRankCardProps) {
  const { t } = useTranslation();
  const trend = rank.trend === 'up' ? '📈' : rank.trend === 'down' ? '📉' : null;

  return (
    <GlassPanel style={styles.infoCard}>
      <View style={styles.rankIcon} accessibilityElementsHidden>
        <Svg width={28} height={28} viewBox="0 0 24 24">
          <Path
            d="M12 3 14.5 9H21l-5.5 4 2 6.5L12 16.5 6.5 19.5l2-6.5L3 9h6.5L12 3Z"
            fill={colors.primaryAccent}
            opacity={0.85}
          />
        </Svg>
      </View>
      <View style={styles.infoText}>
        <Text style={styles.infoTitle}>
          {rank.rank != null
            ? t('parent.dashboard.rankInClass', { rank: rank.rank })
            : rank.rank_label}
        </Text>
        {rank.tier ? (
          <Text style={styles.infoSub}>
            {rank.tier} {trend ?? ''}
          </Text>
        ) : (
          <Text style={styles.infoSub}>{t('parent.dashboard.rankPlaceholder')}</Text>
        )}
      </View>
    </GlassPanel>
  );
}

type DashboardActivitiesCardProps = {
  activities: Array<{ id: string; title: string; subtitle: string; icon: string }>;
};

function ActivityIcon({ icon }: { icon: string }) {
  const tint = colors.primaryAccent;
  if (icon === 'sports') {
    return (
      <Svg width={18} height={18} viewBox="0 0 24 24" accessibilityElementsHidden>
        <Path
          d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z"
          fill="none"
          stroke={tint}
          strokeWidth={1.6}
        />
        <Path d="M8 8c2 2 8 2 8 8M16 8c-2 2-8 2-8 8" stroke={tint} strokeWidth={1.4} />
      </Svg>
    );
  }
  if (icon === 'arts') {
    return (
      <Svg width={18} height={18} viewBox="0 0 24 24" accessibilityElementsHidden>
        <Path
          d="M12 3c-1.5 2.5-4 4.5-4 7a4 4 0 0 0 8 0c0-2.5-2.5-4.5-4-7Z"
          fill="none"
          stroke={tint}
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  return null;
}

export function DashboardActivitiesCard({ activities }: DashboardActivitiesCardProps) {
  const { t } = useTranslation();

  return (
    <GlassPanel style={styles.infoCard}>
      <View style={styles.activitiesHeader}>
        <Text style={styles.chartTitle}>{t('parent.dashboard.extracurricular')}</Text>
        <Text accessibilityElementsHidden>★</Text>
      </View>
      {activities.length > 0 ? (
        activities.map((a) => (
          <View key={a.id} style={styles.activityRow}>
            <ActivityIcon icon={a.icon} />
            <View style={styles.activityCopy}>
              <Text style={styles.activityTitle}>{a.title}</Text>
              <Text style={styles.activitySub}>{a.subtitle}</Text>
            </View>
          </View>
        ))
      ) : (
        <Text style={styles.empty}>{t('parent.dashboard.activitiesEmpty')}</Text>
      )}
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  chartCard: {
    flex: 1,
    padding: spacing.sm,
    gap: spacing.sm,
    minHeight: 148,
  },
  chartHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chartTitle: {
    fontSize: typeScale.caption,
    fontFamily: fonts.semibold,
    color: colors.text,
    flex: 1,
  },
  axisLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  axisLabel: {
    flex: 1,
    fontSize: 10,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
  },
  empty: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    paddingVertical: spacing.md,
  },
  infoCard: {
    flex: 1,
    padding: spacing.md,
    gap: spacing.sm,
    minHeight: 120,
  },
  rankIcon: {
    marginBottom: spacing.sm,
  },
  infoText: {
    gap: 4,
  },
  infoTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
  },
  infoSub: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.success,
  },
  activitiesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  activityCopy: {
    flex: 1,
    gap: 2,
  },
  activityTitle: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  activitySub: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
});
