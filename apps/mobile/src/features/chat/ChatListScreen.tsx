import {
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { SkeletonList } from '../../ui/SkeletonBlock';
import { listChatThreadsMobile } from '../../api/chat';
import type { ChatThread } from '../../api/chat';
import { callConsentedList } from '../../api/http';
import { CHAT_STALE_MS, teacherKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { glassScrollInsets } from '../../theme/glassInsets';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type ChatListScreenProps = {
  titleKey: string;
  onOpenThread: (thread: ChatThread) => void;
};

export function ChatListScreen({
  titleKey,
  onOpenThread,
}: ChatListScreenProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const { data, loading, refreshing, error, refresh } = useRefreshableQuery({
    queryKey: teacherKeys.chatThreads(),
    staleTime: CHAT_STALE_MS,
    queryFn: () => callConsentedList<ChatThread>(listChatThreadsMobile),
  });
  const frozen = data?.frozen ?? false;
  const threads = data?.items ?? [];

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={glassScrollInsets({ tabBar: true, logout: false })}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.primaryAccent}
            colors={[colors.primaryAccent]}
          />
        }
      >
        <View style={styles.stack}>
        <Text style={styles.title}>{t(titleKey)}</Text>

        {loading ? (
          <SkeletonList count={4} />
        ) : frozen ? (
          <GlassCard style={styles.banner}>
            <Text style={styles.bannerText}>{t('chat.frozen')}</Text>
          </GlassCard>
        ) : error ? (
          <GlassCard style={styles.errorBox}>
            <Text style={styles.error}>{t('chat.error.load')}</Text>
          </GlassCard>
        ) : threads.length === 0 ? (
          <GlassCard style={styles.banner}>
            <Text style={styles.empty}>{t('chat.empty')}</Text>
          </GlassCard>
        ) : (
          threads.map((thread) => (
            <GlassCard key={thread.id} style={styles.row}>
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
            </GlassCard>
          ))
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

const useStyles = createThemedStyles(({ colors }) => ({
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
}));
