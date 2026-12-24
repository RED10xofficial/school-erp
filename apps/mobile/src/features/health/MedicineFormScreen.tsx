import { useState } from 'react';
import { Keyboard } from 'react-native';
import { useTranslation } from 'react-i18next';

import { addMedicineMobile } from '../../api/child-health';
import { ApiError, callAuthed } from '../../api/http';
import { isoToLocalDate } from '../../lib/dates';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing } from '../../theme/tokens';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { MobileDatePickerField } from '../../ui/MobileDatePickerField';
import { addDaysIso } from './health-form';

const KNOWN_ERRORS = ['BAD_DATE', 'TOO_MANY'];

type Props = {
  /** The school's day, and the last day on which a medicine can start. */
  today: string;
  lastStart: string;
  maxDays: number;
  onBack: () => void;
  onSent: () => void;
};

/** F39 — let the school give a medicine. It cannot be changed later: stop it and add a new one. */
export function MedicineFormScreen({ today, lastStart, maxDays, onBack, onSent }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();
  const [fields, setFields] = useState({ name: '', dose: '', when: '', note: '' });
  const [start, setStart] = useState(today);
  const [end, setEnd] = useState(today);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const lastEnd = addDaysIso(start, maxDays - 1);

  function changeStart(next: string) {
    setStart(next);
    const last = addDaysIso(next, maxDays - 1);
    setEnd((prev) => (prev < next ? next : prev > last ? last : prev));
  }

  async function send() {
    Keyboard.dismiss();
    const input = {
      name: fields.name.trim(),
      dose: fields.dose.trim(),
      when: fields.when.trim(),
      note: fields.note.trim(),
      start,
      end,
    };
    if (!input.name || !input.dose || !input.when) return setError(t('parent.health.error.medicine'));
    setError(null);
    setSending(true);
    try {
      await callAuthed((token) => addMedicineMobile(token, input));
      onSent();
    } catch (e) {
      const code = e instanceof ApiError && KNOWN_ERRORS.includes(e.code) ? e.code : 'save';
      setError(t(`parent.health.error.${code}`));
    } finally {
      setSending(false);
    }
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader title={t('parent.health.addMedicine')} subtitle={child.display_name} onBack={onBack} />
      <GlassCard padding="lg" contentStyle={styles.form}>
        {(['name', 'dose', 'when'] as const).map((field) => (
          <TextField
            key={field}
            label={t(`parent.health.medicine.${field}`)}
            placeholder={t(`parent.health.medicine.${field}Hint`)}
            value={fields[field]}
            onChangeText={(value) => setFields((prev) => ({ ...prev, [field]: value }))}
            maxLength={100}
          />
        ))}
        <MobileDatePickerField
          label={t('parent.health.medicine.start')}
          value={start}
          onChange={changeStart}
          minimumDate={isoToLocalDate(today)}
          maximumDate={isoToLocalDate(lastStart)}
        />
        <MobileDatePickerField
          label={t('parent.health.medicine.end')}
          value={end}
          onChange={setEnd}
          minimumDate={isoToLocalDate(start)}
          maximumDate={isoToLocalDate(lastEnd)}
        />
        <TextField
          label={t('parent.health.medicine.note')}
          placeholder={t('parent.health.medicine.noteHint')}
          value={fields.note}
          onChangeText={(note) => setFields((prev) => ({ ...prev, note }))}
          maxLength={300}
          multiline
          minHeight={80}
        />
      </GlassCard>
      <Notice tone="info" message={t('parent.health.medicine.permission')} />
      {error ? <Notice message={error} /> : null}
      <GlassButton onPress={() => void send()} loading={sending}>
        {t('parent.health.medicine.send')}
      </GlassButton>
    </Screen>
  );
}

const useStyles = createThemedStyles(() => ({
  form: { gap: spacing.lg },
}));
