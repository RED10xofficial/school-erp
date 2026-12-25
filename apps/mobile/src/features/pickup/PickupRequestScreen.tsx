import { useState } from 'react';
import { Keyboard, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ApiError, callAuthed, callConsented } from '../../api/http';
import { getPickupPeopleMobile, requestPickupMobile, type PickupPeople } from '../../api/pickups';
import { queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { isoToLocalDate, toTime } from '../../lib/dates';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing } from '../../theme/tokens';
import { ChoiceRow } from '../../ui/form/ChoiceRow';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';
import { MobileDatePickerField, PickerTrigger } from '../../ui/MobileDatePickerField';
import { TimePicker } from '../../ui/TimePicker';

const KNOWN_ERRORS = ['BAD_DATE', 'EXISTS', 'NOT_ALLOWED', 'PERSON_GONE'];

type Props = {
  /** The school's day, and the last day that can be asked for. */
  today: string;
  lastDate: string;
  onBack: () => void;
  onSent: () => void;
};

/** F36 — ask the office to let the child leave early. The guardian comes, or sends somebody from the list (F53). */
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
  const [personId, setPersonId] = useState<string | null>(null);
  const query = useRefreshableQuery({
    queryKey: parentKeys.pickupPeople(child.student_id),
    queryFn: () => callConsented<PickupPeople>(getPickupPeopleMobile),
  });
  const people = query.data && !query.data.frozen ? query.data.data.data.filter((p) => p.allowed) : [];

  async function send() {
    Keyboard.dismiss();
    if (!time || !reason.trim()) {
      setError(t(time ? 'parent.pickup.error.reason' : 'parent.pickup.error.time'));
      return;
    }
    setError(null);
    setSending(true);
    try {
      await callAuthed((token) => requestPickupMobile(token, { date, time, reason: reason.trim(), person_id: personId }));
      onSent();
    } catch (e) {
      const code = e instanceof ApiError && KNOWN_ERRORS.includes(e.code) ? e.code : 'save';
      setError(t(`parent.pickup.error.${code}`));
      if (code === 'PERSON_GONE') {
        setPersonId(null);
        void queryClient.invalidateQueries({ queryKey: parentKeys.pickupPeople(child.student_id) });
      }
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
      {people.length > 0 ? (
        <Section title={t('parent.pickup.who')}>
          <ChoiceRow label={t('parent.pickup.who.me')} selected={personId === null} onPress={() => setPersonId(null)} />
          {people.map((person) => (
            <ChoiceRow
              key={person.id}
              label={person.name}
              hint={person.relation}
              selected={personId === person.id}
              onPress={() => setPersonId(person.id)}
            />
          ))}
        </Section>
      ) : null}
      <Notice tone="info" message={t(people.length > 0 ? 'parent.pickup.officeChecks' : 'parent.pickup.youCollect')} />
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
