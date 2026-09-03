import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import type { DashboardAnnouncementItem } from '../../lib/api';
import { GlassPanel } from '../GlassPanel';
import { GlassPressable } from '../GlassPressable';
import { colors, spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

function relativeTime(iso: string, t: (key: string, opts?: Record<string, unknown>) => string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 1) return t('parent.dashboard.time.justNow');
  if (hours < 24) return t('parent.dashboard.time.hoursAgo', { count: hours });
  const days = Math.floor(hours / 24);
  return t('parent.dashboard.time.daysAgo', { count: days });
}

type DashboardAnnouncementsCardProps = {
  items: DashboardAnnouncementItem[];
  onViewAll?: () => void;
  onItemPress?: () => void;
};

export function DashboardAnnouncementsCard({
  items,
  onViewAll,
  onItemPress,
}: DashboardAnnouncementsCardProps) {
  const { t } = useTranslation();

  return (
    <GlassPanel style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Svg width={18} height={18} viewBox="0 0 24 24" accessibilityElementsHidden>
            <Path
              d="M4 10v4a2 2 0 0 0 2 2h1.5l3.5 3.5V6.5L7.5 10H6a2 2 0 0 0-2 2Z"
              fill={colors.primaryAccent}
              opacity={0.9}
            />
            <Path
              d="M16 8a4 4 0 0 1 0 8"
              fill="none"
              stroke={colors.primaryAccent}
              strokeWidth={1.6}
              strokeLinecap="round"
            />
          </Svg>
          <Text style={styles.title}>{t('parent.dashboard.announcementsTitle')}</Text>
        </View>
        {onViewAll ? (
          <GlassPressable onPress={onViewAll} haptic="light" accessibilityRole="button">
            <Text style={styles.viewAll}>{t('parent.dashboard.viewAll')}</Text>
          </GlassPressable>
        ) : null}
      </View>

      {items.length > 0 ? (
        items.map((item) => (
          <GlassPressable
            key={item.id}
            style={styles.row}
            haptic="light"
            onPress={onItemPress}
            disabled={!onItemPress}
            accessibilityRole="button"
          >
            <View style={styles.bullet} />
            <View style={styles.rowText}>
              <Text style={styles.body} numberOfLines={2}>
                {item.body}
              </Text>
              <Text style={styles.time}>{relativeTime(item.published_at, t)}</Text>
            </View>
          </GlassPressable>
        ))
      ) : (
        <Text style={styles.empty}>{t('parent.dashboard.announcementsEmpty')}</Text>
      )}
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: spacing.md,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  title: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  viewAll: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryAccent,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  bullet: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primaryAccent,
    marginTop: 6,
  },
  rowText: {
    flex: 1,
    gap: 4,
  },
  body: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.text,
    lineHeight: typeScale.link * 1.45,
  },
  time: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  empty: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
});
