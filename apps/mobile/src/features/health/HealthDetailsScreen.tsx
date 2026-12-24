import { useState } from 'react';
import { Keyboard, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { saveHealthProfileMobile, type EmergencyContact, type HealthProfile } from '../../api/child-health';
import { ApiError, callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing } from '../../theme/tokens';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';
import { EMPTY_CONTACT, MAX_CONTACTS, moveUp, readContacts } from './health-form';

type Props = { profile: HealthProfile; onBack: () => void; onSaved: () => void };

/** F39 — the people to call, and what the school must know. Everything is optional. */
export function HealthDetailsScreen({ profile, onBack, onSaved }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();
  const [contacts, setContacts] = useState(profile.contacts.length > 0 ? profile.contacts : [EMPTY_CONTACT]);
  const [details, setDetails] = useState({
    allergies: profile.allergies,
    conditions: profile.conditions,
    instructions: profile.instructions,
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const setContact = (index: number, change: Partial<EmergencyContact>) =>
    setContacts((rows) => rows.map((row, i) => (i === index ? { ...row, ...change } : row)));

  async function save() {
    Keyboard.dismiss();
    const people = readContacts(contacts);
    if (!people) return setError(t('parent.health.error.contact'));
    setError(null);
    setSaving(true);
    try {
      await callAuthed((token) =>
        saveHealthProfileMobile(token, { ...details, contacts: people, base: profile.updated_at }),
      );
      onSaved();
    } catch (e) {
      const stale = e instanceof ApiError && e.code === 'STALE';
      if (stale) void queryClient.invalidateQueries({ queryKey: parentKeys.health(child.student_id) });
      setError(t(stale ? 'parent.health.error.STALE' : 'parent.health.error.save'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader title={t('parent.health.editDetails')} subtitle={child.display_name} onBack={onBack} />
      <Section title={t('health.contacts')} footnote={t('parent.health.contacts.order')}>
        {contacts.map((contact, index) => (
          <GlassCard key={index} padding="lg" contentStyle={styles.form}>
            <TextField
              label={`${index + 1}. ${t('parent.health.contact.name')}`}
              value={contact.name}
              onChangeText={(name) => setContact(index, { name })}
              autoComplete="off"
              maxLength={80}
            />
            <TextField
              label={t('parent.health.contact.relation')}
              placeholder={t('parent.health.contact.relationHint')}
              value={contact.relation}
              onChangeText={(relation) => setContact(index, { relation })}
              maxLength={40}
            />
            <TextField
              label={t('parent.health.contact.phone')}
              value={contact.phone}
              onChangeText={(phone) => setContact(index, { phone })}
              keyboardType="phone-pad"
              autoComplete="off"
              maxLength={20}
            />
            <View style={styles.actions}>
              {index > 0 ? (
                <GlassButton
                  size="sm"
                  variant="secondary"
                  onPress={() => setContacts((rows) => moveUp(rows, index))}
                  accessibilityLabel={`${t('parent.health.contact.up')}, ${contact.name || index + 1}`}
                >
                  {t('parent.health.contact.up')}
                </GlassButton>
              ) : null}
              <GlassButton
                size="sm"
                variant="danger"
                onPress={() => setContacts((rows) => rows.filter((_, i) => i !== index))}
                accessibilityLabel={`${t('parent.health.contact.remove')}, ${contact.name || index + 1}`}
              >
                {t('parent.health.contact.remove')}
              </GlassButton>
            </View>
          </GlassCard>
        ))}
        {contacts.length < MAX_CONTACTS ? (
          <GlassButton variant="secondary" onPress={() => setContacts((rows) => [...rows, EMPTY_CONTACT])}>
            {t('parent.health.contact.add')}
          </GlassButton>
        ) : null}
      </Section>
      <Section title={t('parent.health.details')}>
        <GlassCard padding="lg" contentStyle={styles.form}>
          {(['allergies', 'conditions', 'instructions'] as const).map((field) => (
            <TextField
              key={field}
              label={t(`health.${field}`)}
              placeholder={t(`parent.health.hint.${field}`)}
              value={details[field]}
              onChangeText={(value) => setDetails((prev) => ({ ...prev, [field]: value }))}
              maxLength={500}
              multiline
              minHeight={80}
            />
          ))}
        </GlassCard>
      </Section>
      <Notice tone="info" message={t('parent.health.whoSees')} />
      {error ? <Notice message={error} /> : null}
      <GlassButton onPress={() => void save()} loading={saving}>
        {t('parent.health.save')}
      </GlassButton>
    </Screen>
  );
}

const useStyles = createThemedStyles(() => ({
  form: { gap: spacing.lg },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
}));
