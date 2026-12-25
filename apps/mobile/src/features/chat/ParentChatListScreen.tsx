import { useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { ClassTeacherChatCard, SubjectTeacherList } from './ParentChatTargetCards';
import { SkeletonList } from '../../ui/SkeletonBlock';
import { ChatTabIcon, ChevronRightIcon } from '../../ui/icons/TabIcons';
import { ensureChatThreadMobile, listChatThreadsMobile, listLinkedContactChatTargetsMobile } from '../../api/chat';
import type { ChatTarget, ChatTargetsPage, ChatThread } from '../../api/chat';
import { callConsented, callConsentedList } from '../../api/http';
import { CHAT_STALE_MS, parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { getSessionToken } from '../../lib/session';
import { glassScrollInsets } from '../../theme/glassInsets';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type ParentChatData = {
  frozen: boolean;
  threads: ChatThread[];
  classTeacher: ChatTarget | null;
  subjectTeachers: ChatTarget[];
};

type ParentChatListScreenProps = {
  studentId: string;
  onOpenThread: (thread: ChatThread) => void;
};

export function ParentChatListScreen({
  studentId,
  onOpenThread,
}: ParentChatListScreenProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const [startingId, setStartingId] = useState<string | null>(null);

  const chat = useRefreshableQuery({
    queryKey: parentKeys.chat(studentId),
    staleTime: CHAT_STALE_MS,
    queryFn: async (): Promise<ParentChatData> => {
      const [threads, targets] = await Promise.all([
        callConsentedList<ChatThread>(listChatThreadsMobile),
        callConsented<ChatTargetsPage>(listLinkedContactChatTargetsMobile),
      ]);
      if (threads.frozen || targets.frozen) {
        return { frozen: true, threads: [], classTeacher: null, subjectTeachers: [] };
      }
      return {
        frozen: false,
        threads: threads.items,
        classTeacher: targets.data.class_teacher ?? null,
        subjectTeachers: targets.data.subject_teachers ?? [],
      };
    },
  });

  const classTeacher = chat.data?.classTeacher ?? null;
  const subjectTeachers = chat.data?.subjectTeachers ?? [];
  const recentThreads =
    chat.data?.threads.filter((thread) => thread.last_message_at) ?? [];

  async function startChat(target: ChatTarget) {
    if (startingId) return;
    setStartingId(target.subject_id);
    try {
      const token = await getSessionToken();
      if (!token) return;

      if (target.thread_id) {
        const existing = chat.data?.threads.find((row) => row.id === target.thread_id);
        if (existing) {
          onOpenThread(existing);
          return;
        }
        onOpenThread({
          id: target.thread_id,
          student_id: target.student_id,
          subject_id: target.subject_id,
          subject_name: target.subject_name,
          student_display_name: undefined,
          can_write: true,
          last_message_at: null,
          created_at: new Date().toISOString(),
        });
        return;
      }

      const result = await ensureChatThreadMobile(token, {
        student_id: target.student_id,
        subject_id: target.subject_id,
      });
      if (!result.ok) return;

      const thread = result.body as ChatThread;
      chat.refresh();
      onOpenThread(thread);
    } finally {
      setStartingId(null);
    }
  }

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          glassScrollInsets({ tabBar: true, logout: false }),
          {
            paddingTop: Math.max(insets.top, spacing.md) + spacing.lg,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        refreshControl={
          <RefreshControl
            refreshing={chat.refreshing}
            onRefresh={() => chat.refresh()}
            tintColor={colors.primaryAccent}
            colors={[colors.primaryAccent]}
          />
        }
      >
        <View style={styles.stack}>
        <Text style={styles.title}>{t('parent.chat.title')}</Text>

        {chat.loading ? (
          <SkeletonList count={4} />
        ) : chat.data?.frozen ? (
          <GlassCard style={styles.banner}>
            <Text style={styles.bannerText}>{t('chat.frozen')}</Text>
          </GlassCard>
        ) : chat.error ? (
          <GlassCard style={styles.banner}>
            <Text style={styles.error}>{t('chat.error.load')}</Text>
          </GlassCard>
        ) : (
          <>
            <View style={styles.teachersBlock}>
              {classTeacher ? (
                <ClassTeacherChatCard
                  target={classTeacher}
                  busy={startingId === classTeacher.subject_id}
                  onStart={() => void startChat(classTeacher)}
                />
              ) : null}

              <SubjectTeacherList
                targets={subjectTeachers}
                busySubjectId={startingId}
                onStart={(target) => void startChat(target)}
              />

              {!classTeacher && subjectTeachers.length === 0 ? (
                <View style={styles.center}>
                  <Text style={styles.empty}>{t('parent.chat.noTargets')}</Text>
                </View>
              ) : null}
            </View>

            {classTeacher || subjectTeachers.length > 0 ? (
              <View style={styles.recentDivider} />
            ) : null}

            <View style={styles.recentBlock}>
              {recentThreads.length === 0 ? (
                <View style={styles.centerCompact}>
                  <Text style={styles.empty}>{t('chat.empty')}</Text>
                </View>
              ) : (
                recentThreads.map((thread) => (
                  <GlassCard key={thread.id} style={styles.row}>
                    <GlassPressable
                      haptic="light"
                      onPress={() => onOpenThread(thread)}
                      accessibilityRole="button"
                      accessibilityLabel={rowAccessibilityLabel(thread, t, i18n.language)}
                      style={styles.rowPress}
                    >
                      <View style={styles.rowLeadIcon}>
                        <ChatTabIcon color={colors.brandText} size={22} />
                      </View>
                      <View style={styles.rowText}>
                        <Text style={styles.rowTitle}>{rowLabel(thread)}</Text>
                        <Text style={styles.rowMeta}>{rowMeta(thread, t, i18n.language)}</Text>
                      </View>
                      <ChevronRightIcon color={colors.textMuted} size={20} />
                    </GlassPressable>
                  </GlassCard>
                ))
              )}
            </View>
          </>
        )}
        </View>
      </ScrollView>
    </View>
  );
}

function rowLabel(thread: ChatThread) {
  const subject = thread.subject_name?.trim() || thread.subject_id;
  const student = thread.student_display_name?.trim();
  return student ? `${student} · ${subject}` : subject;
}

function rowMeta(
  thread: ChatThread,
  t: (key: string) => string,
  locale: string,
) {
  const status = thread.can_write ? t('chat.canWrite') : t('chat.readOnly');
  if (!thread.last_message_at) return status;
  return `${status} · ${formatChatTime(thread.last_message_at, locale)}`;
}

function rowAccessibilityLabel(
  thread: ChatThread,
  t: (key: string) => string,
  locale: string,
) {
  return `${rowLabel(thread)}, ${rowMeta(thread, t, locale)}`;
}

function formatChatTime(iso: string, locale: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  }

  return date.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}

const useStyles = createThemedStyles(({ colors }) => ({
  root: { flex: 1 },
  scroll: { flex: 1 },
  stack: { gap: spacing.md },
  title: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  teachersBlock: { gap: spacing.sm },
  recentDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginVertical: spacing.sm,
  },
  recentBlock: { gap: spacing.sm },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg,
  },
  centerCompact: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  empty: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
  },
  error: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.error,
    textAlign: 'center',
  },
  banner: {
    padding: spacing.md,
    borderRadius: radius.md,
  },
  bannerText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.warning,
    textAlign: 'center',
  },
  row: {
    minHeight: touch.comfort,
    justifyContent: 'center',
  },
  rowPress: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: touch.comfort,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rowLeadIcon: {
    width: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  rowMeta: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
}));
