import { useTranslation } from 'react-i18next';

import { CalendarTabIcon, FeesTabIcon, MarksTabIcon } from '../../ui/icons/TabIcons';
import { IconTile } from '../../ui/layout/IconTile';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Section } from '../../ui/layout/Section';

type DashboardQuickNavProps = {
  onTimetable?: () => void;
  onHomework?: () => void;
  onFees?: () => void;
};

/** Shortcuts to timetable, homework and fees. */
export function DashboardQuickNav({ onTimetable, onHomework, onFees }: DashboardQuickNavProps) {
  const { t } = useTranslation();
  const items = [
    { key: 'parent.dashboard.quickNav.timetable', Icon: CalendarTabIcon, onPress: onTimetable },
    { key: 'parent.dashboard.quickNav.homework', Icon: MarksTabIcon, onPress: onHomework },
    { key: 'parent.dashboard.quickNav.fees', Icon: FeesTabIcon, onPress: onFees },
  ];

  return (
    <Section title={t('parent.dashboard.quickLinks')}>
      <ListGroup>
        {items.map(({ key, Icon, onPress }) => (
          <ListRow key={key} title={t(key)} leading={<IconTile Icon={Icon} />} onPress={onPress} />
        ))}
      </ListGroup>
    </Section>
  );
}
