import { useState } from 'react';
import { Alert } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ApiError, callAuthed, callConsentedList } from '../../api/http';
import {
  bookMeetingMobile,
  cancelBookingMobile,
  listChildMeetingsMobile,
  type ChildMeeting,
  type ChildMeetingTeacher,
} from '../../api/meetings';
import { queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel } from '../../lib/dates';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { MeetingsTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';
import { timeEntry } from '../calendar/phone-calendar';
import { MeetingTeacherCard } from './MeetingTeacherCard';

const KNOWN_ERRORS = ['SLOT_TAKEN', 'CLASH', 'TOO_LATE', 'CLOSED', 'NOT_FOUND'];

const cardId = (meeting: ChildMeeting, teacher: ChildMeetingTeacher) => `${meeting.id}:${teacher.teacher_id}`;

/** F35 — book a time with each of the child's teachers, and read what was agreed afterwards. */
export function ParentMeetingsScreen({ studentId }: { studentId: string }) {
  const { t, i18n } = useTranslation();
  const child = useSelectedChild();
  const [busy, setBusy] = useState(false);
  // Shown on the teacher's own card: a class has many teachers, so the top may be out of sight.
  const [error, setError] = useState<{ card: string; message: string } | null>(null);
  const queryKey = parentKeys.meetings(studentId);
  const query = useRefreshableQuery({
    queryKey,
    queryFn: () => callConsentedList<ChildMeeting>(listChildMeetingsMobile),
  });
  const meetings = query.data?.items ?? [];
  const upcoming = meetings.filter((m) => !m.over);
  const past = meetings.filter((m) => m.over).reverse();

  async function change(meeting: ChildMeeting, teacher: ChildMeetingTeacher, time: string | null) {
    setBusy(true);
    setError(null);
    try {
      await callAuthed((token) =>
        time === null
          ? cancelBookingMobile(token, meeting.id, teacher.teacher_id)
          : bookMeetingMobile(token, meeting.id, teacher.teacher_id, time),
      );
    } catch (e) {
      const code = e instanceof ApiError && KNOWN_ERRORS.includes(e.code) ? e.code : 'save';
      setError({ card: cardId(meeting, teacher), message: t(`parent.meetings.error.${code}`) });
    }
    // Also after a refusal: the free times on screen are out of date then.
    await queryClient.invalidateQueries({ queryKey });
    setBusy(false);
  }

  function ask(meeting: ChildMeeting, teacher: ChildMeetingTeacher, time: string | null) {
    const booking = time !== null;
    const when = { teacher: teacher.name, date: formatDateLabel(meeting.date, i18n.language) };
    Alert.alert(
      t(booking ? 'parent.meetings.confirm.book' : 'parent.meetings.confirm.cancel'),
      t('parent.meetings.confirm.body', { ...when, time: time ?? teacher.booking?.time }),
      [
        { text: t('parent.meetings.confirm.back'), style: 'cancel' },
        {
          text: t(booking ? 'parent.meetings.book' : 'parent.meetings.cancel'),
          style: booking ? 'default' : 'destructive',
          onPress: () => void change(meeting, teacher, time),
        },
      ],
    );
  }

  const section = (meeting: ChildMeeting) => {
    const when = `${formatDateLabel(meeting.date, i18n.language)}, ${meeting.start}–${meeting.end}`;
    const cancelled = meeting.status === 'cancelled';
    const canBook = !cancelled && !meeting.over;
    // What a teacher already wrote stays readable when the rest is cancelled.
    const teachers = cancelled ? meeting.teachers.filter((row) => row.booking?.attended != null) : meeting.teachers;
    return (
      <Section
        key={meeting.id}
        title={meeting.title}
        footnote={canBook ? t('parent.meetings.hint', { minutes: meeting.slot_minutes }) : undefined}
      >
        <Notice
          tone={cancelled ? 'danger' : 'info'}
          message={cancelled ? t('parent.meetings.cancelledBySchool', { when }) : when}
        />
        {teachers.map((teacher) => (
          <MeetingTeacherCard
            // A new booking closes the list of times.
            key={`${teacher.teacher_id}-${teacher.booking?.time ?? ''}`}
            teacher={teacher}
            canBook={canBook}
            entry={
              canBook && teacher.booking
                ? timeEntry({
                    title: `${meeting.title}: ${teacher.name}`,
                    notes: '',
                    date: meeting.date,
                    time: teacher.booking.time,
                    minutes: meeting.slot_minutes,
                  })
                : null
            }
            busy={busy}
            error={error?.card === cardId(meeting, teacher) ? error.message : null}
            onPick={(time) => ask(meeting, teacher, time)}
            onCancel={() => ask(meeting, teacher, null)}
          />
        ))}
      </Section>
    );
  };

  return (
    <Screen refreshing={query.refreshing} onRefresh={query.refresh}>
      <ScreenHeader title={t('meetings.title')} subtitle={child.display_name} />
      <AsyncState
        loading={query.loading}
        error={query.error}
        errorMessage={t('meetings.error.load')}
        onRetry={query.refresh}
        frozen={query.data?.frozen}
        frozenMessage={t('parent.privacy.frozen')}
        empty={meetings.length === 0}
        emptyTitle={t('parent.meetings.empty')}
        emptyIcon={MeetingsTabIcon}
      >
        {upcoming.map(section)}
        {past.map(section)}
      </AsyncState>
    </Screen>
  );
}
