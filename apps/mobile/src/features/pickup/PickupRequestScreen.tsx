import { useState } from 'react';
import { Keyboard, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ApiError, callAuthed } from '../../api/http';
import { requestPickupMobile } from '../../api/pickups';
import { isoToLocalDate, toTime } from '../../lib/dates';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing } from '../../theme/tokens';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { MobileDatePickerField, PickerTrigger } from '../../ui/MobileDatePickerField';
import { TimePicker } from '../../ui/TimePicker';

const KNOWN_ERRORS = ['BAD_DATE', 'EXISTS', 'NOT_ALLOWED'];

type Props = {
  /** The school's day, and the last day that can be asked for. */
  today: string;
  lastDate: string;
  onBack: () => void;
  onSent: () => void;
};

/** F36 — ask the office to let the child leave early. The guardian who asks is the one who comes. */
export function PickupRequestScreen({ today, lastDate, onBack, onSent }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();
  const [date, setDate] = useState(today);
  const [time, setTime] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function send() {
    Keyboard.dismiss();
    if (!time || !reason.trim()) {
      setError(t(time ? 'parent.pickup.error.reason' : 'parent.pickup.error.time'));
      return;
    }
    setError(null);
    setSending(true);
    try {
      await callAuthed((token) => requestPickupMobile(token, { date, time, reason: reason.trim() }));
      onSent();
    } catch (e) {
      const code = e instanceof ApiError && KNOWN_ERRORS.includes(e.code) ? e.code : 'save';
      setError(t(`parent.pickup.error.${code}`));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader title={t('parent.pickup.ask')} subtitle={child.display_name} onBack={onBack} />
      <GlassCard padding="lg" contentStyle={styles.form}>
        <MobileDatePickerField
          label={t('parent.pickup.date')}
          value={date}
          onChange={setDate}
          minimumDate={isoToLocalDate(today)}
          maximumDate={isoToLocalDate(lastDate)}
        />
        <View style={styles.field}>
          <PickerTrigger
            label={t('parent.pickup.time')}
            text={time ?? t('parent.pickup.chooseTime')}
            onPress={() => {
              Keyboard.dismiss();
              setPicking(true);
            }}
          />
        </View>
        <TextField
          label={t('parent.pickup.reason')}
          value={reason}
          onChangeText={setReason}
          placeholder={t('parent.pickup.reasonHint')}
          maxLength={300}
          multiline
          minHeight={96}
        />
      </GlassCard>
      <Notice tone="info" message={t('parent.pickup.youCollect')} />
      {error ? <Notice message={error} /> : null}
      <GlassButton onPress={() => void send()} loading={sending}>
        {t('parent.pickup.send')}
      </GlassButton>
      {picking ? (
        <TimePicker
          title={t('parent.pickup.time')}
          value={time ?? toTime(new Date())}
          onClose={() => setPicking(false)}
          onPick={(next) => {
            setTime(next);
            setPicking(false);
          }}
        />
      ) : null}
    </Screen>
  );
}

const useStyles = createThemedStyles(() => ({
  form: { gap: spacing.lg },
  field: { gap: spacing.sm },
}));
