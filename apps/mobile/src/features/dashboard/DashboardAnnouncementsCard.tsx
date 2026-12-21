import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { DashboardAnnouncementItem } from '../../api/parent';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassCard } from '../../ui/glass/GlassCard';
import { IconTile } from '../../ui/layout/IconTile';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Section } from '../../ui/layout/Section';
import { MarksTabIcon } from '../../ui/icons/TabIcons';
import { MegaphoneIcon } from './DashboardIcons';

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

/** Latest teacher announcements with a "View all" link to the full list. */
export function DashboardAnnouncementsCard({ items, onViewAll, onItemPress }: DashboardAnnouncementsCardProps) {
  const { t } = useTranslation();
  const styles = useStyles();

  return (
    <Section
      title={t('parent.dashboard.announcementsTitle')}
      action={onViewAll ? { label: t('parent.dashboard.viewAll'), onPress: onViewAll } : undefined}
    >
      {items.length > 0 ? (
        <ListGroup>
          {items.map((item) => (
            <ListRow
              key={item.id}
              title={t(`parent.dashboard.announceType.${item.type}`)}
              subtitle={item.body}
              subtitleLines={2}
              meta={relativeTime(item.published_at, t)}
              leading={<IconTile Icon={item.type === 'marks' ? MarksTabIcon : MegaphoneIcon} />}
              onPress={onItemPress}
            />
          ))}
        </ListGroup>
      ) : (
        <GlassCard padding="md">
          <Text style={styles.empty}>{t('parent.dashboard.announcementsEmpty')}</Text>
        </GlassCard>
      )}
    </Section>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  empty: { fontSize: typeScale.link, fontFamily: fonts.regular, color: colors.textMuted },
}));
