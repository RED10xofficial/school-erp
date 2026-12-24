import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { callAuthed } from '../../api/http';
import {
  getTeacherMeetingMobile,
  type MeetingSummary,
  type TeacherBooking,
  type TeacherMeetingDetail,
} from '../../api/meetings';
import { teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { formatDateLabel } from '../../lib/dates';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { AsyncState } from '../../ui/layout/AsyncState';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { StatusPill } from '../../ui/layout/StatusPill';

type Props = {
  meeting: MeetingSummary;
  onBack: () => void;
  onRecord: (booking: TeacherBooking) => void;
};

/** F35 — the teacher's times in one meeting. Once a time has come, a tap records who came. */
export function TeacherMeetingScreen({ meeting, onBack, onRecord }: Props) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: teacherKeys.meeting(meeting.id),
    queryFn: () => callAuthed<TeacherMeetingDetail>((token) => getTeacherMeetingMobile(token, meeting.id)),
  });
  const slots = data?.slots ?? [];
  const cancelled = (data ?? meeting).status === 'cancelled';
  const waiting = slots.some((s) => s.booking && !s.booking.started);

  const status = ({ attended, started }: TeacherBooking) => {
    if (attended !== null) {
      return attended
        ? { tone: 'success' as const, label: t('meetings.came') }
        : { tone: 'warning' as const, label: t('meetings.didNotCome') };
    }
    return started && !cancelled ? { tone: 'info' as const, label: t('teacher.meetings.toRecord') } : null;
  };

  return (
    <Screen tabBar={false} refreshing={refreshing} onRefresh={refresh}>
      <ScreenHeader
        title={meeting.title}
        subtitle={`${formatDateLabel(meeting.date, i18n.language)}, ${meeting.start}–${meeting.end}`}
        onBack={onBack}
      />
      <AsyncState loading={loading} error={error} errorMessage={t('meetings.error.load')} onRetry={refresh}>
        {cancelled ? <Notice message={t('teacher.meetings.cancelled')} /> : null}
        {!cancelled && waiting ? <Notice tone="info" message={t('teacher.meetings.recordLater')} /> : null}
        <ListGroup inset={false}>
          {slots.map(({ time, booking }) => {
            const state = booking && status(booking);
            return (
              <ListRow
                key={time}
                leading={<Text style={styles.time}>{time}</Text>}
                title={booking?.student_name ?? t('teacher.meetings.free')}
                subtitle={booking?.class_label}
                onPress={booking?.started && !cancelled ? () => onRecord(booking) : undefined}
                accessibilityLabel={
                  booking
                    ? [time, booking.student_name, booking.class_label, state?.label].filter(Boolean).join(', ')
                    : undefined
                }
              >
                {state ? <StatusPill {...state} /> : null}
              </ListRow>
            );
          })}
        </ListGroup>
      </AsyncState>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  time: { minWidth: 52, fontSize: typeScale.body, fontFamily: fonts.semibold, color: colors.primaryAccent },
}));
