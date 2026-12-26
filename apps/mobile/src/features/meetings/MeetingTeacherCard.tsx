import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { ChildMeetingTeacher } from '../../api/meetings';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { Notice } from '../../ui/layout/Notice';
import { StatusPill } from '../../ui/layout/StatusPill';
import { AddToCalendarButton } from '../calendar/AddToCalendarButton';
import type { PhoneCalendarEntry } from '../calendar/phone-calendar';

type Props = {
  teacher: ChildMeetingTeacher;
  /** False for a meeting that is over. */
  canBook: boolean;
  /** The booked time for the phone's calendar (F58). */
  entry: PhoneCalendarEntry | null;
  busy: boolean;
  error: string | null;
  onPick: (time: string) => void;
  onCancel: () => void;
};

/** One teacher in a meeting: the booked time or the free ones, then what was agreed. */
export function MeetingTeacherCard({ teacher, canBook, entry, busy, error, onPick, onCancel }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [choosing, setChoosing] = useState(false);
  const { booking, free, name } = teacher;
  const role = [...(teacher.class_teacher ? [t('parent.meetings.classTeacher')] : []), ...teacher.subjects];
  const editable = canBook && teacher.can_change;

  const pill = () => {
    if (!booking) return null;
    if (booking.attended === null) {
      return <StatusPill tone="info" label={t('parent.meetings.booked', { time: booking.time })} />;
    }
    return (
      <StatusPill
        tone={booking.attended ? 'success' : 'warning'}
        label={t(booking.attended ? 'meetings.came' : 'meetings.didNotCome')}
      />
    );
  };

  const written = (label: string, text: string) =>
    text ? (
      <View style={styles.written}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.body}>{text}</Text>
      </View>
    ) : null;

  return (
    <GlassCard padding="lg" contentStyle={styles.card}>
      <Text style={styles.name} accessibilityRole="header">
        {name}
      </Text>
      {role.length > 0 ? <Text style={styles.meta}>{role.join(', ')}</Text> : null}
      {pill()}
      {written(t('meetings.note'), booking?.note ?? '')}
      {written(t('meetings.actions'), booking?.actions ?? '')}
      {editable && !teacher.available ? (
        <Text style={styles.meta}>{t('parent.meetings.teacherChanged')}</Text>
      ) : null}
      {editable && teacher.available && free.length === 0 ? (
        <Text style={styles.meta}>{t('parent.meetings.full')}</Text>
      ) : null}

      {error ? <Notice message={error} /> : null}
      {editable && choosing ? (
        <View style={styles.times}>
          {free.map((time) => (
            <GlassPressable
              key={time}
              haptic="selection"
              disabled={busy}
              onPress={() => onPick(time)}
              accessibilityRole="button"
              accessibilityLabel={`${time}, ${name}`}
              style={styles.time}
            >
              <Text style={styles.timeText}>{time}</Text>
            </GlassPressable>
          ))}
        </View>
      ) : null}

      {editable ? (
        <View style={styles.actions}>
          {free.length > 0 ? (
            <GlassButton
              size="sm"
              variant={booking || choosing ? 'secondary' : 'primary'}
              onPress={() => setChoosing((open) => !open)}
              disabled={busy}
            >
              {t(choosing ? 'parent.meetings.hideTimes' : booking ? 'parent.meetings.change' : 'parent.meetings.choose')}
            </GlassButton>
          ) : null}
          {booking ? (
            <GlassButton size="sm" variant="danger" onPress={onCancel} disabled={busy}>
              {t('parent.meetings.cancel')}
            </GlassButton>
          ) : null}
        </View>
      ) : null}
      {entry ? <AddToCalendarButton entry={entry} /> : null}
    </GlassCard>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  card: { gap: spacing.sm },
  name: { fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  meta: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
  written: { gap: 2 },
  label: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.text },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
  times: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  time: {
    minHeight: touch.min,
    minWidth: 72,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.primaryAccent,
    backgroundColor: glass.fieldFill,
  },
  timeText: { fontSize: typeScale.body, fontFamily: fonts.semibold, color: colors.primaryAccent },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
}));
