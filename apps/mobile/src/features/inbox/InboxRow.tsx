import { useTranslation } from 'react-i18next';

import type { InboxItem, InboxKind } from '../../api/inbox';
import { formatDateLabel, schoolDay, toTime } from '../../lib/dates';
import { formatInr } from '../../lib/money';
import { GlassCard } from '../../ui/glass/GlassCard';
import {
  AnnouncementsTabIcon,
  AttendanceTabIcon,
  BusTabIcon,
  CalendarTabIcon,
  ChatTabIcon,
  FeesTabIcon,
  HomeworkTabIcon,
  MarksTabIcon,
} from '../../ui/icons/TabIcons';
import { IconTile } from '../../ui/layout/IconTile';
import { ListRow } from '../../ui/layout/ListRow';
import { StatusPill } from '../../ui/layout/StatusPill';
import { alertTextKey, targetOf, type InboxTarget } from './inbox-pages';

const ICONS: Record<InboxKind, typeof BusTabIcon> = {
  news: AnnouncementsTabIcon,
  marks: MarksTabIcon,
  homework: HomeworkTabIcon,
  attendance: AttendanceTabIcon,
  bus: BusTabIcon,
  fees: FeesTabIcon,
  events: CalendarTabIcon,
  messages: ChatTabIcon,
};

type Props = { item: Exclude<InboxItem, { type: 'notice' }>; onOpen: (target: InboxTarget) => void };

/** One alert, homework, fee or urgent message; tapping it opens the page it is about. */
export function InboxRow({ item, onOpen }: Props) {
  const { t, i18n } = useTranslation();
  const target = targetOf(item);
  const day = (iso: string) => formatDateLabel(iso, i18n.language);
  const when = `${day(schoolDay(item.at))}, ${toTime(new Date(item.at))}`;

  let title = t(`parent.inbox.kind.${item.kind}`);
  let text = '';
  if (item.type === 'alert') {
    text = t(alertTextKey(item.alert));
  } else if (item.type === 'emergency') {
    title = item.state === 'clear' ? t('emergency.title.clear') : t('parent.inbox.urgent');
    text = i18n.language === 'ml' ? item.text.ml || item.text.en : item.text.en || item.text.ml;
  } else if (item.type === 'homework') {
    title = item.subject_name ? `${item.subject_name}: ${item.title}` : item.title;
    text = t('parent.inbox.homeworkDue', { date: day(item.due_on) });
  } else {
    title = item.title;
    text = t(`parent.inbox.fee.${item.event}`, { amount: formatInr(item.amount_paise) });
    if (item.event === 'added' && item.due_on) text += ` ${t('parent.inbox.fee.payBy', { date: day(item.due_on) })}`;
  }

  return (
    <GlassCard>
      <ListRow
        leading={<IconTile Icon={ICONS[item.kind]} tone={item.type === 'emergency' && item.state === 'active' ? 'danger' : 'info'} />}
        title={title}
        subtitle={text}
        meta={when}
        trailing={item.is_new ? <StatusPill label={t('parent.inbox.new')} tone="info" /> : null}
        onPress={target ? () => onOpen(target) : undefined}
        accessibilityLabel={[item.is_new ? t('parent.inbox.new') : '', title, text, when].filter(Boolean).join(', ')}
      />
    </GlassCard>
  );
}
