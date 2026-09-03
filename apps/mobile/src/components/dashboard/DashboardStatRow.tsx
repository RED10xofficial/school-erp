import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import type { DashboardStatCard } from '../../lib/api';
import { GlassPanel } from '../GlassPanel';
import { GlassPressable } from '../GlassPressable';
import { colors, spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

function StatIcon({ id }: { id: DashboardStatCard['id'] }) {
  const tint = colors.primaryAccent;
  const size = 18;
  if (id === 'marks') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
        <Path
          d="M12 3.5 14.8 9l6.2.9-4.5 4.4 1.1 6.2L12 17.8 6.4 20.5l1.1-6.2L3 9.9 9.2 9 12 3.5Z"
          fill="none"
          stroke={tint}
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
      </Svg>
    );
  }
  if (id === 'attendance') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
        <Circle cx={12} cy={8} r={3.5} fill="none" stroke={tint} strokeWidth={1.6} />
        <Path
          d="M6 20c0-3.3 2.7-6 6-6s6 2.7 6 6"
          fill="none"
          stroke={tint}
          strokeWidth={1.6}
          strokeLinecap="round"
        />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Circle cx={12} cy={12} r={8.5} fill="none" stroke={tint} strokeWidth={1.6} />
      <Path d="M12 7v5.2l3.2 1.8" fill="none" stroke={tint} strokeWidth={1.6} strokeLinecap="round" />
    </Svg>
  );
}

type DashboardStatRowProps = {
  stats: DashboardStatCard[];
  onPressMarks?: () => void;
  onPressAttendance?: () => void;
};

export function DashboardStatRow({
  stats,
  onPressMarks,
  onPressAttendance,
}: DashboardStatRowProps) {
  const { t } = useTranslation();

  const labels: Record<DashboardStatCard['id'], string> = {
    marks: t('parent.dashboard.stat.marks'),
    attendance: t('parent.dashboard.stat.attendance'),
    study_hours: t('parent.dashboard.stat.studyHours'),
  };

  const pressFor = (id: DashboardStatCard['id']) => {
    if (id === 'marks') return onPressMarks;
    if (id === 'attendance') return onPressAttendance;
    return undefined;
  };

  return (
    <View style={styles.row}>
      {stats.map((stat) => {
        const onPress = pressFor(stat.id);
        const card = (
          <GlassPanel style={styles.card}>
            <View style={styles.iconCircle}>
              <StatIcon id={stat.id} />
            </View>
            <Text style={styles.value}>{stat.value}</Text>
            <Text style={styles.label}>{labels[stat.id]}</Text>
            <Text style={styles.subtext}>{stat.subtext}</Text>
          </GlassPanel>
        );

        if (!onPress) {
          return (
            <View key={stat.id} style={styles.cardWrap}>
              {card}
            </View>
          );
        }

        return (
          <GlassPressable
            key={stat.id}
            style={styles.cardWrap}
            haptic="light"
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={labels[stat.id]}
          >
            {card}
          </GlassPressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  cardWrap: {
    flex: 1,
  },
  card: {
    padding: spacing.sm,
    alignItems: 'center',
    gap: 2,
    minHeight: 108,
  },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(0, 117, 110, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  value: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
  },
  label: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  subtext: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.success,
    marginTop: 2,
  },
});
