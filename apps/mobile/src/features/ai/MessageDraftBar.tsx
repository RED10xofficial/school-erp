import { View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { MESSAGE_PURPOSES, type MessagePurpose } from '../../api/ai';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing } from '../../theme/tokens';
import { ChipRow } from '../../ui/form/ChipRow';
import { Notice } from '../../ui/layout/Notice';
import { useTeacherAi } from './useTeacherAi';

type Props = { subjectId: string; onDraft: (text: string) => void };

/** F60 — fills the message box with a draft the teacher edits and sends. */
export function MessageDraftBar({ subjectId, onDraft }: Props) {
  const { t } = useTranslation();
  const styles = useStyles();
  const ai = useTeacherAi();
  if (!ai.available) return null;

  async function pick(purpose: MessagePurpose) {
    if (ai.busy) return;
    const text = await ai.write({ kind: 'message', subject_id: subjectId, purpose });
    if (text) onDraft(text);
  }

  return (
    <View style={styles.bar} accessibilityLabel={t('teacher.ai.message.title')}>
      {ai.error ? <Notice message={t(ai.error)} /> : null}
      <ChipRow<MessagePurpose | ''>
        wrap
        options={MESSAGE_PURPOSES.map((value) => ({ value, label: t(`teacher.ai.message.${value}`) }))}
        value=""
        onChange={(value) => value && void pick(value)}
      />
    </View>
  );
}

const useStyles = createThemedStyles(() => ({
  bar: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
}));
