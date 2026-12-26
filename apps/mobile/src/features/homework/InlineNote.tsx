import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { Notice } from '../../ui/layout/Notice';

export type InlineNoteTexts = {
  write: string;
  change: string;
  /** With the text in it, `{{text}}`. */
  yours: string;
  label: string;
  hint: string;
  send: string;
  remove: string;
  failed: string;
};

type Props = {
  /** Translation keys. */
  texts: InlineNoteTexts;
  /** Subject and title, for screen readers. */
  about: string;
  note: string | null;
  maxLength: number;
  /** Empty text removes it. */
  onSave: (text: string) => Promise<void>;
};

/** A few words about one homework, written in place: to the teacher (F52) or to the family (F59). */
export function InlineNote({ texts, about, note, maxLength, onSave }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save(text: string) {
    setBusy(true);
    setFailed(false);
    try {
      await onSave(text);
      setDraft(null);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  if (draft === null) {
    const label = t(note ? texts.change : texts.write);
    return (
      <View style={styles.box}>
        {note ? <Text style={styles.note}>{t(texts.yours, { text: note })}</Text> : null}
        <View style={styles.actions}>
          <GlassButton
            size="sm"
            variant="secondary"
            onPress={() => setDraft(note ?? '')}
            accessibilityLabel={`${label}. ${about}`}
          >
            {label}
          </GlassButton>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.box}>
      <TextField
        label={t(texts.label)}
        hint={t(texts.hint)}
        value={draft}
        onChangeText={setDraft}
        maxLength={maxLength}
        multiline
        minHeight={72}
        autoFocus
      />
      {failed ? <Notice message={t(texts.failed)} /> : null}
      <View style={styles.actions}>
        <GlassButton
          size="sm"
          onPress={() => void save(draft.trim())}
          loading={busy}
          disabled={busy || (!draft.trim() && !note)}
        >
          {t(draft.trim() || !note ? texts.send : texts.remove)}
        </GlassButton>
        <GlassButton size="sm" variant="secondary" onPress={() => setDraft(null)} disabled={busy}>
          {t('common.cancel')}
        </GlassButton>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  box: { gap: spacing.sm },
  note: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
}));
