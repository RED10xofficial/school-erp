import { useCallback, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import { ClassTeacherChatCard, SubjectTeacherList } from '../components/ParentChatTargetCards';
import { SkeletonList } from '../components/SkeletonBlock';
import { ChatTabIcon, ChevronRightIcon } from '../components/TabIcons';
import { useCachedFetch } from '../hooks/useCachedFetch';
import type { ChatTarget, ChatTargetsPage, ChatThread } from '../lib/api';
import {
  ensureChatThreadMobile,
  listChatThreadsMobile,
  listLinkedContactChatTargetsMobile,
} from '../lib/api';
import { CACHE_STALE_MS } from '../lib/screen-cache';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentChatCache = {
  frozen: boolean;
  threads: ChatThread[];
  classTeacher: ChatTarget | null;
  subjectTeachers: ChatTarget[];
};

type ParentChatListScreenProps = {
  cacheKey: string;
  active?: boolean;
  onOpenThread: (thread: ChatThread) => void;
};

export function ParentChatListScreen({
  cacheKey,
  active = true,
  onOpenThread,
}: ParentChatListScreenProps) {
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const [startingId, setStartingId] = useState<string | null>(null);

  const fetcher = useCallback(async (): Promise<ParentChatCache> => {
    const token = await getSessionToken();
    if (!token) throw new Error('auth');

    const [threadsResult, targetsResult] = await Promise.all([
      listChatThreadsMobile(token),
      listLinkedContactChatTargetsMobile(token),
    ]);

    if (threadsResult.status === 403) {
      return { frozen: true, threads: [], classTeacher: null, subjectTeachers: [] };
    }
    if (!threadsResult.ok || !targetsResult.ok) throw new Error('load');

    const threadsPage = threadsResult.body as { data?: ChatThread[] };
    const targetsPage = targetsResult.body as ChatTargetsPage;

    return {
      frozen: false,
      threads: threadsPage.data ?? [],
      classTeacher: targetsPage.class_teacher ?? null,
      subjectTeachers: targetsPage.subject_teachers ?? [],
    };
  }, []);

  const cached = useCachedFetch({
    cacheKey,
    fetcher,
    staleMs: CACHE_STALE_MS.chat,
    active,
  });

  const classTeacher = cached.data?.classTeacher ?? null;
  const subjectTeachers = cached.data?.subjectTeachers ?? [];
  const recentThreads =
    cached.data?.threads.filter((thread) => thread.last_message_at) ?? [];

  async function startChat(target: ChatTarget) {
    if (startingId) return;
    setStartingId(target.subject_id);
    try {
      const token = await getSessionToken();
      if (!token) return;

      if (target.thread_id) {
        const existing = cached.data?.threads.find((row) => row.id === target.thread_id);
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
      cached.refresh();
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
            refreshing={cached.refreshing}
            onRefresh={() => cached.refresh()}
            tintColor={colors.primaryAccent}
            colors={[colors.primaryAccent]}
          />
        }
      >
        <View style={styles.stack}>
        <Text style={styles.title}>{t('parent.chat.title')}</Text>

        {cached.loading ? (
          <SkeletonList count={4} />
        ) : cached.data?.frozen ? (
          <GlassPanel style={styles.banner}>
            <Text style={styles.bannerText}>{t('chat.frozen')}</Text>
          </GlassPanel>
        ) : cached.error ? (
          <GlassPanel style={styles.banner}>
            <Text style={styles.error}>{t('chat.error.load')}</Text>
          </GlassPanel>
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
                  <GlassPanel key={thread.id} style={styles.row}>
                    <GlassPressable
                      haptic="light"
                      onPress={() => onOpenThread(thread)}
                      accessibilityRole="button"
                      accessibilityLabel={rowAccessibilityLabel(thread, t, i18n.language)}
                      style={styles.rowPress}
                    >
                      <View style={styles.rowLeadIcon}>
                        <ChatTabIcon color={colors.primaryBrand} size={22} />
                      </View>
                      <View style={styles.rowText}>
                        <Text style={styles.rowTitle}>{rowLabel(thread)}</Text>
                        <Text style={styles.rowMeta}>{rowMeta(thread, t, i18n.language)}</Text>
                      </View>
                      <ChevronRightIcon color={colors.textMuted} size={20} />
                    </GlassPressable>
                  </GlassPanel>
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

const styles = StyleSheet.create({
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
});
