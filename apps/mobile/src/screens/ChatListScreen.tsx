import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import type { ChatThread } from '../lib/api';
import { listChatThreadsMobile } from '../lib/api';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ChatListScreenProps = {
  titleKey: string;
  onOpenThread: (thread: ChatThread) => void;
};

export function ChatListScreen({ titleKey, onOpenThread }: ChatListScreenProps) {
  const { t } = useTranslation();
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frozen, setFrozen] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    setFrozen(false);
    const token = await getSessionToken();
    if (!token) {
      setError(t('chat.error.load'));
      return false;
    }
    const result = await listChatThreadsMobile(token);
    if (result.status === 403) {
      setFrozen(true);
      setThreads([]);
      return true;
    }
    if (!result.ok) {
      setError(t('chat.error.load'));
      return false;
    }
    const page = result.body as ChatThreadPageLike;
    setThreads(page.data ?? []);
    return true;
  }, [t]);

  useEffect(() => {
    void load().finally(() => setLoading(false));
  }, [load]);

  async function handleRefresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          glassScrollInsets({ tabBar: true, logout: false }),
          styles.scrollContent,
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void handleRefresh()} />
        }
      >
        <Text style={styles.title}>{t(titleKey)}</Text>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} accessibilityLabel={t('chat.loading')} />
          </View>
        ) : frozen ? (
          <View style={styles.banner}>
            <Text style={styles.bannerText}>{t('chat.frozen')}</Text>
          </View>
        ) : error ? (
          <View style={styles.center}>
            <Text style={styles.error}>{error}</Text>
          </View>
        ) : threads.length === 0 ? (
          <View style={styles.center}>
            <Text style={styles.empty}>{t('chat.empty')}</Text>
          </View>
        ) : (
          threads.map((thread) => (
            <Pressable
              key={thread.id}
              style={styles.row}
              onPress={() => onOpenThread(thread)}
              accessibilityRole="button"
              accessibilityLabel={rowLabel(thread)}
            >
              <View style={styles.rowText}>
                <Text style={styles.rowTitle}>{rowLabel(thread)}</Text>
                <Text style={styles.rowMeta}>
                  {thread.can_write ? t('chat.canWrite') : t('chat.readOnly')}
                </Text>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </View>
  );
}

type ChatThreadPageLike = { data?: ChatThread[] };

function rowLabel(thread: ChatThread) {
  const subject = thread.subject_name?.trim() || thread.subject_id;
  const student = thread.student_display_name?.trim();
  return student ? `${student} · ${subject}` : subject;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: {
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  title: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
    marginBottom: spacing.sm,
  },
  center: {
    minHeight: touch.comfort * 3,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg,
  },
  empty: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
    textAlign: 'center',
  },
  error: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.errorOnDark,
    textAlign: 'center',
  },
  banner: {
    backgroundColor: colors.warningOnDarkBg,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  bannerText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.warningOnDark,
  },
  row: {
    minHeight: touch.comfort,
    backgroundColor: colors.profileSheetGlass,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.profileSheetInputBorder,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    justifyContent: 'center',
  },
  rowText: { gap: 2 },
  rowTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  rowMeta: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
  },
});
