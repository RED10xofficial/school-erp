import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MessageDraftBar } from '../ai/MessageDraftBar';
import { FileList } from '../../ui/files/FileList';
import { useAttachments } from '../../ui/files/useAttachments';
import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { GlassSurface } from '../../ui/glass/GlassSurface';
import { getChatThreadMobile, listChatMessagesMobile, sendChatMessageMobile } from '../../api/chat';
import type { ChatMessage, ChatThread } from '../../api/chat';
import { formatDateLabel, isoToLocalDate, localDateToIso, schoolDay } from '../../lib/dates';
import { getSessionToken } from '../../lib/session';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type ChatThreadScreenProps = {
  /** F60: teachers may ask for a message draft. */
  canDraft?: boolean;
  thread: ChatThread;
  currentUserId: string;
  onBack: () => void;
  /** F46 — report a message of the other person to the school. */
  onReport: (message: ChatMessage) => void;
};

export function ChatThreadScreen({ thread, currentUserId, onBack, onReport, canDraft }: ChatThreadScreenProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const [meta, setMeta] = useState<ChatThread>(thread);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const attachments = useAttachments();
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const listRef = useRef<FlatList<ChatMessage>>(null);

  const title = threadTitle(meta);
  const opened = meta.school_openings?.[0];
  const canSend =
    meta.can_write && (draft.trim().length > 0 || attachments.files.length > 0) && !sending && !attachments.adding;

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
    setMessages([...rows].sort((a, b) => a.created_at.localeCompare(b.created_at)));
    return true;
  }, [t, thread.id]);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);

  /** `until` is a time in India: YYYY-MM-DDTHH:MM. */
  function awayText(until: string): string {
    const [day, time] = until.split('T') as [string, string];
    if (day === schoolDay(new Date().toISOString())) return t('chat.away.today', { time });
    const locale = i18n.language === 'ml' ? 'ml-IN' : 'en-IN';
    const name = isoToLocalDate(day).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' });
    return t('chat.away.day', { day: name, time });
  }

  async function handleSend() {
    const body = draft.trim();
    if (!canSend) return;

    setSending(true);
    setError(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('chat.error.send'));
      setSending(false);
      return;
    }

    const result = await sendChatMessageMobile(token, thread.id, body, attachments.files.map((file) => file.id));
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
    attachments.clear();
    setMessages((prev) => [...prev, message]);
  }

  const offerReport = (message: ChatMessage) =>
    Alert.alert(t('cases.report.title'), t('cases.report.ask'), [
      { text: t('cases.goBack'), style: 'cancel' },
      { text: t('cases.report.action'), onPress: () => onReport(message) },
    ]);

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <GlassSurface material="chrome" borderRadius={0}>
        <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
          <GlassPressable
            haptic="light"
            onPress={onBack}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel={t('chat.back')}
          >
            <Text style={styles.back}>‹ {t('chat.back')}</Text>
          </GlassPressable>
          <Text style={styles.title} numberOfLines={2}>
            {title}
          </Text>
        </View>
      </GlassSurface>

      {banner ? (
        <GlassCard style={styles.banner} accessibilityRole="alert">
          <Text style={styles.bannerText}>{banner}</Text>
        </GlassCard>
      ) : null}

      {opened ? (
        <GlassCard style={styles.banner}>
          <Text style={styles.openedText}>
            {t('chat.opened', {
              date: formatDateLabel(localDateToIso(new Date(opened.at)), i18n.language),
              reason: opened.reason,
            })}
          </Text>
        </GlassCard>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.brandText} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <GlassCard style={styles.errorPanel}>
            <Text style={styles.error}>{error}</Text>
          </GlassCard>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          style={styles.list}
          contentContainerStyle={[
            styles.listContent,
            messages.length === 0 ? styles.listContentEmpty : null,
          ]}
          data={messages}
          keyExtractor={(item) => item.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          nestedScrollEnabled
          onContentSizeChange={() => {
            if (messages.length > 0) listRef.current?.scrollToEnd({ animated: false });
          }}
          ListEmptyComponent={
            <Text style={styles.empty}>{t('chat.threadEmpty')}</Text>
          }
          renderItem={({ item }) => {
            const mine = item.sender_user_id === currentUserId;
            if (mine) {
              return (
                <View style={[styles.bubble, styles.bubbleMine]}>
                  {item.body ? <Text style={[styles.bubbleText, styles.bubbleTextMine]}>{item.body}</Text> : null}
                  <FileList files={item.files} inverse />
                </View>
              );
            }
            return (
              <View style={[styles.bubble, styles.bubbleOther]}>
                <FileList files={item.files} />
                <Pressable
                  onPress={() => offerReport(item)}
                  accessibilityRole="button"
                  accessibilityLabel={item.body || t('cases.report.title')}
                  accessibilityHint={t('cases.report.hint')}
                  hitSlop={{ top: spacing.sm, bottom: spacing.sm, left: spacing.md, right: spacing.md }}
                >
                  {item.body ? (
                    <Text style={styles.bubbleText}>{item.body}</Text>
                  ) : (
                    <Text style={styles.reportFile}>{t('cases.report.title')}</Text>
                  )}
                </Pressable>
              </View>
            );
          }}
        />
      )}

      {meta.can_write && meta.teacher_away_until ? (
        <Text style={styles.away}>{awayText(meta.teacher_away_until)}</Text>
      ) : null}

      {attachments.files.length > 0 || attachments.error ? (
        <View style={styles.attachments}>
          <FileList files={attachments.files} onRemove={attachments.remove} />
          {attachments.error ? <Text style={styles.attachError}>{t(attachments.error)}</Text> : null}
        </View>
      ) : null}

      {canDraft && meta.can_write ? <MessageDraftBar subjectId={meta.subject_id} onDraft={setDraft} /> : null}

      <GlassSurface material="chrome" borderRadius={0}>
        <View style={[styles.composer, { paddingBottom: insets.bottom + spacing.sm }]}>
          <GlassPressable
            haptic="light"
            style={[styles.attach, (!meta.can_write || sending || attachments.full) && styles.sendDisabled]}
            onPress={attachments.choose}
            disabled={!meta.can_write || sending || attachments.adding || attachments.full}
            accessibilityRole="button"
            accessibilityLabel={t('files.add')}
            accessibilityState={{ busy: attachments.adding }}
          >
            {attachments.adding ? (
              <ActivityIndicator color={colors.brandText} />
            ) : (
              <Text style={styles.attachLabel}>+</Text>
            )}
          </GlassPressable>
          <GlassSurface material="field" borderRadius={radius.lg} style={styles.inputShell}>
            <TextInput
              style={styles.input}
              value={draft}
              onChangeText={setDraft}
              editable={meta.can_write && !sending}
              placeholder={t('chat.composer.placeholder')}
              placeholderTextColor={colors.fieldPlaceholder}
              maxLength={4000}
              accessibilityLabel={t('chat.composer.placeholder')}
              // Grows with the text, so a long message or an AI draft can be read before sending.
              multiline
            />
          </GlassSurface>
          <GlassPressable
            haptic="medium"
            style={[styles.send, !canSend && styles.sendDisabled]}
            onPress={() => void handleSend()}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel={t('chat.send')}
          >
            <Text style={styles.sendLabel}>{t('chat.send')}</Text>
          </GlassPressable>
        </View>
      </GlassSurface>
    </KeyboardAvoidingView>
  );
}

function threadTitle(thread: ChatThread) {
  const subject = thread.subject_name?.trim() || thread.subject_id;
  const student = thread.student_display_name?.trim();
  return student ? `${student} · ${subject}` : subject;
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  root: { flex: 1 },
  topBar: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  backButton: {
    minHeight: touch.min,
    justifyContent: 'center',
  },
  back: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.brandText,
  },
  title: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
    paddingBottom: spacing.sm,
  },
  banner: {
    marginHorizontal: spacing.md,
    marginTop: spacing.sm,
    padding: spacing.md,
  },
  bannerText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.warning,
    textAlign: 'center',
  },
  openedText: {
    fontSize: typeScale.link,
    lineHeight: 20,
    fontFamily: fonts.regular,
    color: colors.text,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  errorPanel: { padding: spacing.md, alignSelf: 'stretch' },
  error: {
    fontSize: typeScale.link,
    color: colors.error,
    fontFamily: fonts.regular,
    textAlign: 'center',
  },
  list: { flex: 1 },
  listContent: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
  },
  listContentEmpty: {
    flexGrow: 1,
    justifyContent: 'center',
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
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  bubbleMine: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primaryBrand,
  },
  bubbleOther: {
    alignSelf: 'flex-start',
    backgroundColor: glass.panelFill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
  },
  bubbleText: {
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
  },
  bubbleTextMine: {
    color: colors.primaryForeground,
  },
  reportFile: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  attachments: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  attachError: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.error,
  },
  attach: {
    width: touch.min,
    height: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachLabel: {
    fontSize: 28,
    lineHeight: 32,
    fontFamily: fonts.regular,
    color: colors.brandText,
  },
  away: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    fontSize: typeScale.link,
    lineHeight: 20,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  inputShell: { flex: 1 },
  input: {
    minHeight: touch.min,
    maxHeight: 160,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
  },
  send: {
    minHeight: touch.min,
    minWidth: touch.min,
    paddingHorizontal: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.primaryBrand,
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
}));
