import { useTranslation } from 'react-i18next';

import { callAuthed } from '../../api/http';
import { listTeacherMeetingsMobile, type TeacherMeeting } from '../../api/meetings';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel } from '../../lib/dates';
import { MeetingsTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';

/** F35 — the meetings this teacher takes part in, with how many times are booked. */
export function TeacherMeetingsScreen({ onOpen }: { onOpen: (meeting: TeacherMeeting) => void }) {
  const { t, i18n } = useTranslation();
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: teacherKeys.meetings(),
    queryFn: () => callAuthed<{ data: TeacherMeeting[] }>(listTeacherMeetingsMobile),
  });
  const meetings = data?.data ?? [];
  const upcoming = meetings.filter((m) => !m.over);
  const past = meetings.filter((m) => m.over).reverse();

  const group = (rows: TeacherMeeting[]) => (
    <ListGroup inset={false}>
      {rows.map((meeting) => {
        const when = `${formatDateLabel(meeting.date, i18n.language)}, ${meeting.start}–${meeting.end}`;
        const booked =
          meeting.status === 'cancelled'
            ? t('teacher.meetings.cancelled')
            : t('teacher.meetings.booked', { booked: meeting.booked, slots: meeting.slots });
        return (
          <ListRow
            key={meeting.id}
            title={meeting.title}
            subtitle={when}
            meta={booked}
            onPress={() => onOpen(meeting)}
            accessibilityLabel={`${meeting.title}. ${when}. ${booked}`}
          />
        );
      })}
    </ListGroup>
  );

  return (
    <Screen refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader title={t('meetings.title')} />
      <AsyncState
        loading={loading}
        error={error}
        errorMessage={t('meetings.error.load')}
        onRetry={refresh}
        empty={meetings.length === 0}
        emptyTitle={t('teacher.meetings.empty')}
        emptyIcon={MeetingsTabIcon}
      >
        {upcoming.length > 0 ? <Section title={t('teacher.meetings.upcoming')}>{group(upcoming)}</Section> : null}
        {past.length > 0 ? <Section title={t('teacher.meetings.past')}>{group(past)}</Section> : null}
      </AsyncState>
    </Screen>
  );
}
