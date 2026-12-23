import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { DashboardAnnouncementItem } from '../../api/parent';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { fonts } from '../../theme/typography';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { dashboardTones } from './dashboard-theme';
import { DashboardCard, DashboardCardTitle } from './DashboardCard';

type Translate = (key: string, opts?: Record<string, unknown>) => string;

function relativeTime(iso: string, t: Translate) {
  const hours = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return t('parent.dashboard.time.justNow');
  if (hours < 24) return t('parent.dashboard.time.hoursAgo', { count: hours });
  return t('parent.dashboard.time.daysAgo', { count: Math.floor(hours / 24) });
}

type DashboardAnnouncementsCardProps = {
  items: DashboardAnnouncementItem[];
  onViewAll?: () => void;
  onItemPress?: () => void;
};

/** Latest teacher announcements, two lines at most, with a "View all" link to the full list. */
export function DashboardAnnouncementsCard({
  items,
  onViewAll,
  onItemPress,
}: DashboardAnnouncementsCardProps) {
  const { t } = useTranslation();
  const styles = useStyles();

  return (
    <DashboardCard>
      <DashboardCardTitle
        trailing={
          onViewAll ? (
            <GlassPressable onPress={onViewAll} hitSlop={12} accessibilityRole="button">
              <Text style={styles.viewAll}>{t('parent.dashboard.viewAll')}</Text>
            </GlassPressable>
          ) : null
        }
      >
        {t('parent.dashboard.announcementsTitle')}
      </DashboardCardTitle>
      {items.length > 0 ? (
        items.map((item, index) => {
          const type = t(`parent.dashboard.announceType.${item.type}`);
          const time = relativeTime(item.published_at, t);
          return (
            <GlassPressable
              key={item.id}
              style={[styles.item, index > 0 && styles.itemRule]}
              onPress={onItemPress}
              disabled={!onItemPress}
              accessibilityRole="button"
              accessibilityLabel={`${type}: ${item.body}, ${time}`}
            >
              <Text style={styles.body} numberOfLines={2}>
                {item.body}
              </Text>
              <Text style={styles.time}>{`${type} · ${time}`}</Text>
            </GlassPressable>
          );
        })
      ) : (
        <Text style={styles.empty}>{t('parent.dashboard.announcementsEmpty')}</Text>
      )}
    </DashboardCard>
  );
}

const useStyles = createThemedStyles((theme) => {
  const tones = dashboardTones(theme);
  return {
    viewAll: { fontSize: 15, fontFamily: fonts.semibold, color: tones.accent },
    item: { gap: 3 },
    itemRule: { borderTopWidth: 1, borderTopColor: tones.rule, paddingTop: 12 },
    body: { fontSize: 15, lineHeight: 21, fontFamily: fonts.regular, color: tones.ink },
    time: { fontSize: 13, lineHeight: 18, fontFamily: fonts.regular, color: tones.inkSoft },
    empty: { fontSize: 15, lineHeight: 21, fontFamily: fonts.regular, color: tones.inkSoft },
  };
});
