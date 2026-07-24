import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import type { ChatMessage, ChatThread } from '../lib/api';
import {
  getChatThreadMobile,
  listChatMessagesMobile,
  sendChatMessageMobile,
} from '../lib/api';
import { getSessionToken } from '../lib/session';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ChatThreadScreenProps = {
  thread: ChatThread;
  currentUserId: string;
  onBack: () => void;
};

export function ChatThreadScreen({ thread, currentUserId, onBack }: ChatThreadScreenProps) {
  const { t } = useTranslation();
  const [meta, setMeta] = useState<ChatThread>(thread);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const title = threadTitle(meta);

  const load = useCallback(async () => {
    setError(null);
    setBanner(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('chat.error.load'));
      return false;
    }

    const [threadRes, msgRes] = await Promise.all([
      getChatThreadMobile(token, thread.id),
      listChatMessagesMobile(token, thread.id),
    ]);

    if (threadRes.status === 403 || msgRes.status === 403) {
      setBanner(t('chat.frozen'));
      setMessages([]);
      return true;
    }
    if (!threadRes.ok || !msgRes.ok) {
      setError(t('chat.error.load'));
      return false;
    }

    const nextMeta = threadRes.body as ChatThread;
    setMeta(nextMeta);
    if (!nextMeta.can_write) {
      setBanner(t('chat.assignmentEnded'));
    }

    const page = msgRes.body as { data?: ChatMessage[] };
    const rows = page.data ?? [];
    // API may return oldest-first; keep chronological for chat UI
    setMessages([...rows].sort((a, b) => a.created_at.localeCompare(b.created_at)));
    return true;
  }, [t, thread.id]);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);

  async function handleSend() {
    const body = draft.trim();
    if (!body || sending || !meta.can_write) return;

    setSending(true);
    setError(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('chat.error.send'));
      setSending(false);
      return;
    }

    const result = await sendChatMessageMobile(token, thread.id, body);
    setSending(false);

    if (result.status === 403) {
      setBanner(t('chat.noAssignment'));
      setMeta((prev) => ({ ...prev, can_write: false }));
      return;
    }
    if (!result.ok) {
      setError(t('chat.error.send'));
      return;
    }

    const message = result.body as ChatMessage;
    setDraft('');
    setMessages((prev) => [...prev, message]);
  }

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={t('chat.back')}>
          <Text style={styles.back}>{t('chat.back')}</Text>
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
      </View>

      {banner ? (
        <View style={styles.banner} accessibilityRole="alert">
          <Text style={styles.bannerText}>{banner}</Text>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={styles.error}>{error}</Text>
        </View>
      ) : (
        <FlatList
          style={styles.list}
          contentContainerStyle={styles.listContent}
          data={messages}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <Text style={styles.empty}>{t('chat.threadEmpty')}</Text>
          }
          renderItem={({ item }) => {
            const mine = item.sender_user_id === currentUserId;
            return (
              <View style={[styles.bubble, mine ? styles.bubbleMine : styles.bubbleOther]}>
                <Text style={[styles.bubbleText, mine ? styles.bubbleTextMine : null]}>
                  {item.body}
                </Text>
              </View>
            );
          }}
        />
      )}

      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          editable={meta.can_write && !sending}
          placeholder={t('chat.composer.placeholder')}
          placeholderTextColor={colors.textMuted}
          maxLength={4000}
          accessibilityLabel={t('chat.composer.placeholder')}
        />
        <Pressable
          style={[styles.send, (!meta.can_write || !draft.trim() || sending) && styles.sendDisabled]}
          onPress={() => void handleSend()}
          disabled={!meta.can_write || !draft.trim() || sending}
          accessibilityRole="button"
          accessibilityLabel={t('chat.send')}
        >
          <Text style={styles.sendLabel}>{t('chat.send')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function threadTitle(thread: ChatThread) {
  const subject = thread.subject_name?.trim() || thread.subject_id;
  const student = thread.student_display_name?.trim();
  return student ? `${student} · ${subject}` : subject;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  back: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primary,
  },
  title: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  banner: {
    marginHorizontal: spacing.md,
    marginBottom: spacing.sm,
    backgroundColor: colors.warningMuted,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  bannerText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.warning,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  error: {
    fontSize: typeScale.link,
    color: colors.error,
    fontFamily: fonts.regular,
  },
  list: { flex: 1 },
  listContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  empty: {
    textAlign: 'center',
    color: colors.textMuted,
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    paddingVertical: spacing.lg,
  },
  bubble: {
    maxWidth: '82%',
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  bubbleMine: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primary,
  },
  bubbleOther: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubbleText: {
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
  },
  bubbleTextMine: {
    color: colors.primaryForeground,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surfaceElevated,
  },
  input: {
    flex: 1,
    minHeight: touch.min,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
  },
  send: {
    minHeight: touch.min,
    minWidth: touch.min,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: {
    opacity: 0.45,
  },
  sendLabel: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryForeground,
  },
});
