import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { saveHomeworkNoteMobile } from '../../api/homework';
import { callAuthed } from '../../api/http';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { Notice } from '../../ui/layout/Notice';

type Props = {
  homeworkId: string;
  /** Subject and title, for screen readers. */
  about: string;
  note: string | null;
  onSaved: () => Promise<void>;
};

/** F52 — a few words from the family to the teacher about one homework. */
export function HomeworkNote({ homeworkId, about, note, onSaved }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save(text: string) {
    setBusy(true);
    setFailed(false);
    try {
      await callAuthed((token) => saveHomeworkNoteMobile(token, homeworkId, text));
      await onSaved();
      setDraft(null);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  if (draft === null) {
    const label = t(note ? 'parent.homework.note.change' : 'parent.homework.note.write');
    return (
      <View style={styles.box}>
        {note ? <Text style={styles.note}>{t('parent.homework.note.yours', { text: note })}</Text> : null}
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
        label={t('parent.homework.note.label')}
        hint={t('parent.homework.note.hint')}
        value={draft}
        onChangeText={setDraft}
        maxLength={300}
        multiline
        minHeight={72}
        autoFocus
      />
      {failed ? <Notice message={t('parent.homework.error.save')} /> : null}
      <View style={styles.actions}>
        <GlassButton
          size="sm"
          onPress={() => void save(draft.trim())}
          loading={busy}
          disabled={busy || (!draft.trim() && !note)}
        >
          {t(draft.trim() || !note ? 'parent.homework.note.send' : 'parent.homework.note.remove')}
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
