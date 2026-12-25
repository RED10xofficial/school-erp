import { useState } from 'react';
import { Image, Keyboard, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { uploadFileMobile } from '../../api/files';
import { ApiError, callAuthed } from '../../api/http';
import { addPickupPersonMobile } from '../../api/pickups';
import { photoAddress } from '../../lib/photo-address';
import { pickFile, type PickedFile } from '../../lib/pick-file';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { radius, spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';

/** Enough to know a face by. */
const PHOTO_SIDE = 900;
const KNOWN_ERRORS = ['NOT_ALLOWED', 'BAD_PHOTO', 'TOO_MANY'];

type Props = { onBack: () => void; onSaved: () => void };

/** F53 — name a person who may collect the child. */
export function AddPickupPersonScreen({ onBack, onSaved }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();
  const [name, setName] = useState('');
  const [relation, setRelation] = useState('');
  const [phone, setPhone] = useState('');
  const [photo, setPhoto] = useState<{ file: PickedFile; uri: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [choosing, setChoosing] = useState<'camera' | 'photo' | null>(null);

  async function choose(source: 'camera' | 'photo') {
    Keyboard.dismiss();
    setError(null);
    setChoosing(source);
    try {
      const picked = await pickFile(source, PHOTO_SIDE);
      if (picked && 'error' in picked) setError(picked.error);
      else if (picked) setPhoto({ file: picked.file, uri: photoAddress('image/jpeg', picked.file.bytes) });
    } catch {
      setError('files.error.add');
    }
    setChoosing(null);
  }

  async function save() {
    Keyboard.dismiss();
    if (!name.trim() || !relation.trim()) return setError('parent.pickupPeople.error.name');
    if ((phone.match(/\d/g) ?? []).length < 7) return setError('parent.pickupPeople.error.phone');
    if (!photo) return setError('parent.pickupPeople.error.BAD_PHOTO');
    setError(null);
    setSaving(true);
    try {
      const uploaded = await uploadFileMobile(photo.file.name, photo.file.bytes);
      if (!uploaded.ok) return setError(uploaded.error);
      await callAuthed((token) =>
        addPickupPersonMobile(token, {
          name: name.trim(),
          relation: relation.trim(),
          phone: phone.trim(),
          photo: uploaded.file.id,
        }),
      );
      onSaved();
    } catch (e) {
      const code = e instanceof ApiError && KNOWN_ERRORS.includes(e.code) ? e.code : null;
      setError(code ? `parent.pickupPeople.error.${code}` : 'parent.pickup.error.save');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader title={t('parent.pickupPeople.add')} subtitle={child.display_name} onBack={onBack} />
      <GlassCard padding="lg" contentStyle={styles.form}>
        <TextField
          label={t('parent.health.contact.name')}
          value={name}
          onChangeText={setName}
          autoComplete="off"
          maxLength={80}
        />
        <TextField
          label={t('parent.health.contact.relation')}
          placeholder={t('parent.pickupPeople.relationHint')}
          value={relation}
          onChangeText={setRelation}
          maxLength={40}
        />
        <TextField
          label={t('parent.health.contact.phone')}
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          autoComplete="off"
          maxLength={20}
        />
        <View style={styles.photoField}>
          <Text style={styles.label}>{t('parent.pickupPeople.photo')}</Text>
          {photo ? (
            <Image source={{ uri: photo.uri }} style={styles.photo} accessibilityLabel={t('parent.pickupPeople.photo')} />
          ) : (
            <Text style={styles.hint}>{t('parent.pickupPeople.photoHint')}</Text>
          )}
          <View style={styles.actions}>
            {(['camera', 'photo'] as const).map((source) => (
              <GlassButton
                key={source}
                size="sm"
                variant="secondary"
                onPress={() => void choose(source)}
                loading={choosing === source}
                disabled={choosing !== null || saving}
              >
                {t(`files.source.${source}`)}
              </GlassButton>
            ))}
          </View>
        </View>
      </GlassCard>
      <Notice tone="info" message={t('parent.pickupPeople.tellThem')} />
      {error ? <Notice message={t(error)} /> : null}
      <GlassButton onPress={() => void save()} loading={saving} disabled={choosing !== null}>
        {t('parent.pickupPeople.save')}
      </GlassButton>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  form: { gap: spacing.lg },
  photoField: { gap: spacing.sm },
  label: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.text },
  hint: { fontSize: typeScale.caption, fontFamily: fonts.regular, color: colors.textMuted },
  photo: { width: 140, height: 140, borderRadius: radius.lg },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
}));
