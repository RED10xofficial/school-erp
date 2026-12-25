import { useState } from 'react';
import { Keyboard } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ApiError, callAuthed } from '../../api/http';
import { applyForLeaveMobile, LEAVE_TYPES, type StaffLeaveType } from '../../api/staff-leave';
import { isoToLocalDate } from '../../lib/dates';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing } from '../../theme/tokens';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { SegmentedControl } from '../../ui/layout/SegmentedControl';
import { MobileDatePickerField } from '../../ui/MobileDatePickerField';
import { addDaysIso } from '../health/health-form';

/** The server accepts leave that started up to this many days ago. */
const MAX_DAYS_LATE = 30;
const KNOWN_ERRORS = ['BAD_DATE', 'NO_SCHOOL_DAY', 'OVERLAP'];

type Props = {
  /** The school's day. */
  today: string;
  maxDays: number;
  onBack: () => void;
  onSent: () => void;
};

/** F40 — apply for leave. The office answers; the class is covered once it is approved. */
export function OwnLeaveFormScreen({ today, maxDays, onBack, onSent }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [type, setType] = useState<StaffLeaveType>('casual');
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  function changeStart(next: string) {
    setError(null);
    setStart(next);
    const last = addDaysIso(next, maxDays - 1);
    setEnd((prev) => (prev < next ? next : prev > last ? last : prev));
  }

  async function send() {
    Keyboard.dismiss();
    setError(null);
    setSending(true);
    try {
      await callAuthed((token) => applyForLeaveMobile(token, { type, start, end, reason: reason.trim() }));
      onSent();
    } catch (e) {
      setError(t(`teacher.ownLeave.error.${e instanceof ApiError && KNOWN_ERRORS.includes(e.code) ? e.code : 'save'}`));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader title={t('teacher.ownLeave.apply')} onBack={onBack} />
      <SegmentedControl
        options={LEAVE_TYPES.map((value) => ({ value, label: t(`staffLeave.short.${value}`) }))}
        value={type}
        onChange={setType}
      />
      <GlassCard padding="lg" contentStyle={styles.form}>
        <MobileDatePickerField
          label={t('staffLeave.start')}
          value={start}
          onChange={changeStart}
          minimumDate={isoToLocalDate(addDaysIso(today, -MAX_DAYS_LATE))}
          maximumDate={isoToLocalDate(addDaysIso(today, 365))}
        />
        <MobileDatePickerField
          label={t('staffLeave.end')}
          value={end}
          onChange={(next) => (setError(null), setEnd(next))}
          minimumDate={isoToLocalDate(start)}
          maximumDate={isoToLocalDate(addDaysIso(start, maxDays - 1))}
        />
        <TextField
          label={t('staffLeave.reason')}
          value={reason}
          onChangeText={setReason}
          maxLength={300}
          multiline
          minHeight={80}
        />
      </GlassCard>
      <Notice tone="info" message={t('teacher.ownLeave.whoSees')} />
      {error ? <Notice message={error} /> : null}
      <GlassButton onPress={() => void send()} loading={sending}>
        {t('teacher.ownLeave.send')}
      </GlassButton>
    </Screen>
  );
}

const useStyles = createThemedStyles(() => ({
  form: { gap: spacing.lg },
}));
