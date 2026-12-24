import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ApiError, callAuthed } from '../../api/http';
import { recordOutcomeMobile, type MeetingSummary, type TeacherBooking } from '../../api/meetings';
import { queryClient } from '../../api/query-client';
import { teacherKeys } from '../../api/query-keys';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { SegmentedControl } from '../../ui/layout/SegmentedControl';

const KNOWN_ERRORS = ['NOT_FOUND', 'CLOSED', 'TOO_EARLY'];
const MAX_LENGTH = 1000;

/** F35 — whether the parent came, and what was agreed. The family can read both texts. */
export function TeacherMeetingOutcomeScreen({
  meeting,
  booking,
  onDone,
}: {
  meeting: MeetingSummary;
  booking: TeacherBooking;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const [attended, setAttended] = useState(booking.attended ?? true);
  const [note, setNote] = useState(booking.note);
  const [actions, setActions] = useState(booking.actions);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    const input = {
      student_id: booking.student_id,
      attended,
      note: attended ? note.trim() : '',
      actions: attended ? actions.trim() : '',
    };
    try {
      await callAuthed((token) => recordOutcomeMobile(token, meeting.id, booking.time, input));
      await queryClient.invalidateQueries({ queryKey: teacherKeys.meetings() });
      onDone();
    } catch (e) {
      const code = e instanceof ApiError && KNOWN_ERRORS.includes(e.code) ? e.code : 'save';
      setError(t(`teacher.meetings.error.${code}`));
      setBusy(false);
    }
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader
        title={booking.student_name}
        subtitle={`${booking.class_label}, ${booking.time}`}
        onBack={onDone}
      />
      <SegmentedControl
        options={[
          { value: 'yes', label: t('meetings.came') },
          { value: 'no', label: t('meetings.didNotCome') },
        ]}
        value={attended ? 'yes' : 'no'}
        onChange={(value) => setAttended(value === 'yes')}
      />
      {attended ? (
        <>
          <TextField
            label={t('meetings.note')}
            value={note}
            onChangeText={setNote}
            maxLength={MAX_LENGTH}
            multiline
            minHeight={110}
          />
          <TextField
            label={t('meetings.actions')}
            value={actions}
            onChangeText={setActions}
            maxLength={MAX_LENGTH}
            multiline
            minHeight={110}
          />
          <Notice tone="info" message={t('teacher.meetings.familyReads')} />
        </>
      ) : note || actions ? (
        <Notice tone="warning" message={t('teacher.meetings.textRemoved')} />
      ) : null}
      {error ? <Notice message={error} /> : null}
      <GlassButton onPress={() => void save()} loading={busy} disabled={busy}>
        {t('teacher.meetings.save')}
      </GlassButton>
    </Screen>
  );
}
