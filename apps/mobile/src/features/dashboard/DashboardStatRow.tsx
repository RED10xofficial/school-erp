import { Fragment } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { DashboardStatCard } from '../../api/parent';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';

const LABEL_KEYS: Record<DashboardStatCard['id'], string> = {
  marks: 'parent.dashboard.stat.marks',
  attendance: 'parent.dashboard.stat.attendance',
  study_hours: 'parent.dashboard.stat.studyHours',
};

type DashboardStatRowProps = {
  stats: DashboardStatCard[];
  onPressMarks?: () => void;
  onPressAttendance?: () => void;
};

/** One glass strip with the term's key figures, divided into columns. */
export function DashboardStatRow({ stats, onPressMarks, onPressAttendance }: DashboardStatRowProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const pressFor = (id: DashboardStatCard['id']) =>
    id === 'marks' ? onPressMarks : id === 'attendance' ? onPressAttendance : undefined;

  return (
    <GlassCard>
      <View style={styles.row}>
        {stats.map((stat, index) => {
          const label = t(LABEL_KEYS[stat.id]);
          const onPress = pressFor(stat.id);
          const cell = (
            <View style={styles.cell}>
              <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
                {stat.value}
              </Text>
              <Text style={styles.label} numberOfLines={2}>
                {label}
              </Text>
              {stat.subtext ? (
                <Text style={styles.subtext} numberOfLines={2}>
                  {stat.subtext}
                </Text>
              ) : null}
            </View>
          );
          return (
            <Fragment key={stat.id}>
              {index > 0 ? <View style={styles.divider} /> : null}
              {onPress ? (
                <GlassPressable
                  style={styles.press}
                  onPress={onPress}
                  haptic="light"
                  accessibilityRole="button"
                  accessibilityLabel={`${label}: ${stat.value}`}
                >
                  {cell}
                </GlassPressable>
              ) : (
                <View style={styles.press}>{cell}</View>
              )}
            </Fragment>
          );
        })}
      </View>
    </GlassCard>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  row: { flexDirection: 'row', alignItems: 'stretch' },
  press: { flex: 1 },
  cell: { paddingVertical: spacing.md, paddingHorizontal: spacing.sm, alignItems: 'center', gap: 2 },
  divider: { width: 1, marginVertical: spacing.md, backgroundColor: colors.border, opacity: 0.7 },
  value: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  label: { fontSize: typeScale.caption, fontFamily: fonts.semibold, color: colors.textMuted, textAlign: 'center' },
  subtext: { fontSize: typeScale.caption, fontFamily: fonts.regular, color: colors.successText, textAlign: 'center' },
}));
