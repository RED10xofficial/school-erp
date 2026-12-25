import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassCard } from '../../ui/glass/GlassCard';
import { FileList } from '../../ui/files/FileList';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { listTeacherAnnouncementInboxMobile, listTeacherAnnouncementsMobile, saveTeacherReceiptMobile } from '../../api/announcements';
import { callAuthed } from '../../api/http';
import { OfficeNoticeCard } from './OfficeNoticeCard';
import type { AdminAnnouncementInboxSummary, AnnouncementSummary, NoticeReceipt, TeacherAnnouncementInboxPage, TeacherAnnouncementPage } from '../../api/announcements';
import { getSessionToken } from '../../lib/session';
import { glassScrollInsets } from '../../theme/glassInsets';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

type TeacherAnnounceListScreenProps = {
  onBack?: () => void;
  onCompose: () => void;
};

function formatWhen(iso: string, language?: string) {
  return new Date(iso).toLocaleDateString(language, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function AnnouncementCard({
  title,
  body,
  publishedAt,
  files,
}: {
  title: string;
  body: string;
  publishedAt: string;
  files: AnnouncementSummary['files'];
}) {
  const styles = useStyles();
  return (
    <GlassCard style={styles.card}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.cardMeta}>
        {formatWhen(publishedAt)}
      </Text>
      <Text style={styles.cardBody} numberOfLines={3}>
        {body}
      </Text>
      <FileList files={files} />
    </GlassCard>
  );
}

const saveReceipt = async (id: string, acknowledge: boolean) =>
  (
    await callAuthed<{ receipt: NoticeReceipt }>((token) => saveTeacherReceiptMobile(token, id, acknowledge))
  ).receipt;

export function TeacherAnnounceListScreen({
  onBack,
  onCompose,
}: TeacherAnnounceListScreenProps) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const [inboxItems, setInboxItems] = useState<AdminAnnouncementInboxSummary[]>([]);
  const [sentItems, setSentItems] = useState<AnnouncementSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [canCompose, setCanCompose] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('teacher.announce.error.load'));
      return false;
    }

    const [inboxResult, sentResult] = await Promise.all([
      listTeacherAnnouncementInboxMobile(token),
      listTeacherAnnouncementsMobile(token),
    ]);

    if (!inboxResult.ok) {
      setError(t('teacher.announce.error.load'));
      return false;
    }
    const inboxPage = inboxResult.body as TeacherAnnouncementInboxPage;
    setInboxItems(inboxPage.data ?? []);

    if (sentResult.status === 403) {
      setCanCompose(false);
      setSentItems([]);
      return true;
    }
    if (!sentResult.ok) {
      setError(t('teacher.announce.error.load'));
      return false;
    }
    const sentPage = sentResult.body as TeacherAnnouncementPage;
    setSentItems(sentPage.data ?? []);
    setCanCompose(true);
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

  const empty = inboxItems.length === 0 && sentItems.length === 0;

  return (
    <View style={styles.root}>
      <View
        style={[
          styles.topBar,
          { paddingTop: onBack ? insets.top + spacing.sm : insets.top + spacing.md },
        ]}
      >
        {onBack ? (
          <GlassPressable
            haptic="light"
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel={t('teacher.announce.back')}
            style={styles.backHit}
          >
            <Text style={styles.backLabel}>‹ {t('teacher.announce.back')}</Text>
          </GlassPressable>
        ) : (
          <Text style={styles.tabTitle}>{t('teacher.announce.title')}</Text>
        )}
        {canCompose ? (
          <GlassPressable
            haptic="light"
            onPress={onCompose}
            accessibilityRole="button"
            accessibilityLabel={t('teacher.announce.compose')}
            style={styles.composeHit}
          >
            <Text style={styles.composeLabel}>{t('teacher.announce.compose')}</Text>
          </GlassPressable>
        ) : null}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={glassScrollInsets({ tabBar: true, logout: false })}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={colors.primaryAccent}
            colors={[colors.primaryAccent]}
          />
        }
      >
        <View style={styles.stack}>
          <Text style={styles.title}>{t('teacher.announce.title')}</Text>

          {error ? (
            <GlassCard style={styles.banner} accessibilityLiveRegion="polite">
              <Text style={styles.errorText}>{error}</Text>
            </GlassCard>
          ) : null}

          {loading ? (
            <ActivityIndicator
              color={colors.brandText}
              style={styles.loader}
              accessibilityLabel={t('teacher.announce.loading')}
            />
          ) : empty ? (
            <Text style={styles.empty}>{t('teacher.announce.empty')}</Text>
          ) : (
            <>
              {inboxItems.length > 0 ? (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>{t('teacher.announce.inboxTitle')}</Text>
                  {inboxItems.map((row) => (
                    <OfficeNoticeCard
                      key={row.id}
                      notice={{ ...row, pinned: !!row.pinned_until }}
                      meta={[formatWhen(row.published_at, i18n.language), row.author_display_name].filter(Boolean).join(' · ')}
                      onSave={saveReceipt}
                    />
                  ))}
                </View>
              ) : null}
              {sentItems.length > 0 ? (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>{t('teacher.announce.sentTitle')}</Text>
                  {sentItems.map((row) => (
                    <AnnouncementCard
                      key={row.id}
                      title={row.title}
                      body={row.body}
                      publishedAt={row.published_at}
                      files={row.files}
                    />
                  ))}
                </View>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  root: { flex: 1 },
  scroll: { flex: 1 },
  stack: { gap: spacing.md },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    minHeight: touch.min,
  },
  tabTitle: {
    flex: 1,
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  backHit: {
    minHeight: touch.min,
    justifyContent: 'center',
    paddingRight: spacing.md,
  },
  composeHit: {
    minHeight: touch.min,
    justifyContent: 'center',
    paddingLeft: spacing.md,
  },
  backLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.brandText,
  },
  composeLabel: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.brandText,
  },
  title: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  banner: { padding: spacing.md },
  section: { gap: spacing.md },
  sectionTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.textMuted,
  },
  card: { padding: spacing.lg, gap: spacing.sm },
  cardTitle: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  cardMeta: {
    fontSize: typeScale.caption,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  cardBody: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.text,
    lineHeight: 22,
  },
  empty: {
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
  loader: { marginTop: spacing.lg },
  errorText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.error,
    textAlign: 'center',
  },
}));
