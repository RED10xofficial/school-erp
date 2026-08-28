import { useCallback, useEffect, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import { SkeletonList } from '../components/SkeletonBlock';
import { useCachedFetch } from '../hooks/useCachedFetch';
import type { ChatThread } from '../lib/api';
import { listChatThreadsMobile } from '../lib/api';
import { CACHE_STALE_MS } from '../lib/screen-cache';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ChatCache = {
  frozen: boolean;
  threads: ChatThread[];
};

type ChatListScreenProps = {
  titleKey: string;
  onOpenThread: (thread: ChatThread) => void;
  cacheKey?: string;
  active?: boolean;
};

export function ChatListScreen({
  titleKey,
  onOpenThread,
  cacheKey,
  active = true,
}: ChatListScreenProps) {
  const { t } = useTranslation();
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frozen, setFrozen] = useState(false);

  const fetcher = useCallback(async (): Promise<ChatCache> => {
    const token = await getSessionToken();
    if (!token) throw new Error('auth');
    const result = await listChatThreadsMobile(token);
    if (result.status === 403) return { frozen: true, threads: [] };
    if (!result.ok) throw new Error('load');
    const page = result.body as ChatThreadPageLike;
    return { frozen: false, threads: page.data ?? [] };
  }, []);

  const cached = useCachedFetch({
    cacheKey: cacheKey ?? `chat:${titleKey}`,
    fetcher,
    staleMs: CACHE_STALE_MS.chat,
    active: cacheKey ? active : true,
    enabled: Boolean(cacheKey) || true,
  });

  const loadLegacy = useCallback(async () => {
    setError(null);
    setFrozen(false);
    const token = await getSessionToken();
    if (!token) {
      setError(t('chat.error.load'));
      return;
    }
    const result = await listChatThreadsMobile(token);
    if (result.status === 403) {
      setFrozen(true);
      setThreads([]);
      return;
    }
    if (!result.ok) {
      setError(t('chat.error.load'));
      return;
    }
    const page = result.body as ChatThreadPageLike;
    setThreads(page.data ?? []);
  }, [t]);

  useEffect(() => {
    if (cacheKey) return;
    void loadLegacy().finally(() => setLoading(false));
  }, [cacheKey, loadLegacy]);

  const usingCache = Boolean(cacheKey);
  const displayThreads = usingCache ? (cached.data?.threads ?? []) : threads;
  const displayFrozen = usingCache ? (cached.data?.frozen ?? false) : frozen;
  const displayLoading = usingCache ? cached.loading : loading;
  const displayRefreshing = usingCache ? cached.refreshing : refreshing;
  const displayError = usingCache ? cached.error : error;

  async function handleRefresh() {
    if (usingCache) {
      cached.refresh();
      return;
    }
    setRefreshing(true);
    await loadLegacy();
    setRefreshing(false);
  }

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={glassScrollInsets({ tabBar: true, logout: false })}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        refreshControl={
          <RefreshControl
            refreshing={displayRefreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.primaryAccent}
            colors={[colors.primaryAccent]}
          />
        }
      >
        <View style={styles.stack}>
        <Text style={styles.title}>{t(titleKey)}</Text>

        {displayLoading ? (
          <SkeletonList count={4} />
        ) : displayFrozen ? (
          <GlassPanel style={styles.banner}>
            <Text style={styles.bannerText}>{t('chat.frozen')}</Text>
          </GlassPanel>
        ) : displayError ? (
          <GlassPanel style={styles.errorBox}>
            <Text style={styles.error}>{t('chat.error.load')}</Text>
          </GlassPanel>
        ) : displayThreads.length === 0 ? (
          <GlassPanel style={styles.banner}>
            <Text style={styles.empty}>{t('chat.empty')}</Text>
          </GlassPanel>
        ) : (
          displayThreads.map((thread) => (
            <GlassPanel key={thread.id} style={styles.row}>
              <GlassPressable
                haptic="light"
                onPress={() => onOpenThread(thread)}
                accessibilityRole="button"
                accessibilityLabel={rowLabel(thread)}
                style={styles.rowPress}
              >
                <View style={styles.rowText}>
                  <Text style={styles.rowTitle}>{rowLabel(thread)}</Text>
                  <Text style={styles.rowMeta}>
                    {thread.can_write ? t('chat.canWrite') : t('chat.readOnly')}
                  </Text>
                </View>
              </GlassPressable>
            </GlassPanel>
          ))
        )}
        </View>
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
  stack: { gap: spacing.md },
  title: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  empty: {
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
  },
  errorBox: {
    padding: spacing.md,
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
  },
  rowPress: {
    minHeight: touch.comfort,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    justifyContent: 'center',
  },
  rowText: { gap: spacing.sm },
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
