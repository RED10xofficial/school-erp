import { useState } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import type { AiReply } from '../../api/ai';
import { ensureChatThreadMobile, type ChatThread } from '../../api/chat';
import { callAuthed } from '../../api/http';
import type { ParentStackParamList } from '../../navigation/types';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { Notice } from '../../ui/layout/Notice';

/** F60 — under a reply: teachers' own notes, what to practise, and whom to talk to. */
export function ReplyFollowUps({ reply, studentId }: { reply: AiReply; studentId: string }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const navigation = useNavigation<NativeStackNavigationProp<ParentStackParamList>>();
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function talk(subjectId: string) {
    setBusy(subjectId);
    setFailed(false);
    try {
      const thread = await callAuthed<ChatThread>((token) =>
        ensureChatThreadMobile(token, { student_id: studentId, subject_id: subjectId }),
      );
      navigation.navigate('ChatThread', { thread });
    } catch {
      setFailed(true);
    }
    setBusy(null);
  }

  return (
    <>
      {reply.notes.length > 0 ? (
        <GlassCard padding="lg" contentStyle={styles.card}>
          <Text style={styles.title} accessibilityRole="header">
            {t('parent.ai.notes')}
          </Text>
          {reply.notes.map((note) => (
            <Text key={note.subject_name} style={styles.body}>
              {`${note.subject_name}: ${note.note}`}
            </Text>
          ))}
        </GlassCard>
      ) : null}
      {reply.practice.length > 0 ? (
        <GlassCard padding="lg" contentStyle={styles.card}>
          <Text style={styles.title} accessibilityRole="header">
            {t('parent.ai.practice')}
          </Text>
          {reply.practice.map((item, index) => (
            <Text key={index} style={styles.body}>
              {`${item.subject_name}: ${item.title}`}
            </Text>
          ))}
          <GlassButton size="sm" variant="secondary" onPress={() => navigation.navigate('StudyMaterial')}>
            {t('parent.ai.practice.open')}
          </GlassButton>
        </GlassCard>
      ) : null}
      {reply.concerns.length > 0 ? (
        <View style={styles.card}>
          {failed ? <Notice message={t('parent.ai.talk.error')} /> : null}
          {reply.concerns.map((concern) => (
            <GlassButton
              key={concern.subject_id}
              onPress={() => void talk(concern.subject_id)}
              loading={busy === concern.subject_id}
              disabled={busy != null}
            >
              {t('parent.ai.talk', { subject: concern.subject_name })}
            </GlassButton>
          ))}
        </View>
      ) : null}
    </>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  card: { gap: spacing.sm },
  title: { fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
}));
