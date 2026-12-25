import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  getEventRepliesMobile,
  getEventRepliesPageMobile,
  type EventReplies,
  type EventReplyRow,
} from '../../api/calendar';
import { callAuthed } from '../../api/http';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel, schoolDay } from '../../lib/dates';
import { sharePdf } from '../../lib/share-pdf';
import { GlassButton } from '../../ui/glass/GlassButton';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';

const GROUPS = ['none', 'yes', 'no'] as const;

type Props = { eventId: string; title: string; onBack: () => void };

/** F43 — the class teacher sees which families of the class said yes, no or nothing yet. */
export function EventRepliesScreen({ eventId, title, onBack }: Props) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'ml' ? 'ml-IN' : 'en-GB';
  const [sharing, setSharing] = useState(false);
  const [failed, setFailed] = useState(false);
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: teacherKeys.eventReplies(eventId),
    queryFn: () => callAuthed<EventReplies>((token) => getEventRepliesMobile(token, eventId)),
  });

  async function share() {
    setSharing(true);
    setFailed(false);
    try {
      const page = await callAuthed<{ html: string }>((token) => getEventRepliesPageMobile(token, eventId, i18n.language));
      await sharePdf(page.html, [title]);
    } catch {
      setFailed(true);
    } finally {
      setSharing(false);
    }
  }

  function detail(row: EventReplyRow): string | undefined {
    if (row.answered_at) return `${row.answered_by}, ${formatDateLabel(schoolDay(row.answered_at), locale)}`;
    if (row.paused) return t('admin.calendar.replies.paused');
    return row.outdated ? t('admin.calendar.replies.outdated') : undefined;
  }

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('admin.calendar.replies.title')} subtitle={title} onBack={onBack} />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('admin.calendar.replies.error.load')}
        onRetry={refresh}
        empty={data?.expired}
        emptyTitle={t('admin.calendar.replies.expired')}
      >
        {failed ? <Notice message={t('admin.calendar.replies.error.print')} /> : null}
        <GlassButton variant="secondary" onPress={() => void share()} loading={sharing}>
          {t('teacher.events.share')}
        </GlassButton>
        {GROUPS.map((group) => {
          const rows = data?.rows.filter((r) => (r.answer ?? 'none') === group) ?? [];
          return (
            <Section key={group} title={`${t(`calendar.answer.${group}`)}: ${rows.length}`}>
              {rows.length > 0 ? (
                <ListGroup inset={false}>
                  {rows.map((row) => (
                    <ListRow key={row.student_id} title={row.name} meta={detail(row)} />
                  ))}
                </ListGroup>
              ) : null}
            </Section>
          );
        })}
      </AsyncState>
    </Screen>
  );
}
