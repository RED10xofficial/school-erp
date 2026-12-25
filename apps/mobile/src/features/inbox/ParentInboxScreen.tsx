import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { saveParentReceiptMobile, type AnnouncementSummary, type NoticeReceipt } from '../../api/announcements';
import { callAuthed } from '../../api/http';
import { saveInboxSeenMobile, type InboxFilter } from '../../api/inbox';
import { queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { formatDateLabel, schoolDay } from '../../lib/dates';
import { useDebouncedValue } from '../../lib/useDebouncedValue';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { FileList } from '../../ui/files/FileList';
import { TextField } from '../../ui/form/TextField';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { AnnouncementsTabIcon } from '../../ui/icons/TabIcons';
import { AsyncState } from '../../ui/layout/AsyncState';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { StatusPill } from '../../ui/layout/StatusPill';
import { OfficeNoticeCard } from '../announcements/OfficeNoticeCard';
import type { InboxTarget } from './inbox-pages';
import { InboxRow } from './InboxRow';
import { KindChips } from './KindChips';
import { useParentInbox } from './useParentInbox';

type ParentInboxScreenProps = {
  studentId: string;
  onOpen: (target: InboxTarget) => void;
};

const SEARCH_MAX = 100;

/**
 * F48 — everything the school told this family about the child: notices, alerts, homework and fees.
 * Newest first, with a filter, a search and "Load more" paging (F21). A notice is read here; the
 * others open the page they are about.
 */
export function ParentInboxScreen({ studentId, onOpen }: ParentInboxScreenProps) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();

  const [kind, setKind] = useState<InboxFilter>('all');
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim(), 300);
  const filtering = kind !== 'all' || q.length > 0;

  const inbox = useParentInbox(studentId, kind, q);

  // Only the whole list: with a filter or search something new may not be on the screen.
  const shownAt = filtering ? null : inbox.asOf;
  useEffect(() => {
    if (!shownAt) return;
    // Not worth an error on screen: it is sent again the next time the inbox is opened.
    callAuthed((token) => saveInboxSeenMobile(token, shownAt))
      .then(() => queryClient.invalidateQueries({ queryKey: parentKeys.today(studentId) }))
      .catch(() => undefined);
  }, [shownAt, studentId]);

  async function saveReceipt(id: string, acknowledge: boolean) {
    const { receipt } = await callAuthed<{ receipt: NoticeReceipt }>((token) =>
      saveParentReceiptMobile(token, id, acknowledge),
    );
    // The card already shows it; the saved lists load again the next time they are opened.
    void queryClient.invalidateQueries({ queryKey: parentKeys.inbox(studentId), refetchType: 'none' });
    return receipt;
  }

  const metaOf = (row: { published_at: string; author_display_name: string }) =>
    formatDateLabel(schoolDay(row.published_at), i18n.language) +
    (row.author_display_name ? ` · ${row.author_display_name}` : '');

  const clearFilters = () => {
    setSearch('');
    setKind('all');
  };

  return (
    <Screen refreshing={inbox.refreshing} onRefresh={inbox.refresh}>
      <ScreenHeader
        title={t('parent.inbox.title')}
        subtitle={child.display_name}
      />
      {inbox.frozen ? null : (
        <View style={styles.controls}>
          <TextField
            label={t('parent.inbox.search.label')}
            placeholder={t('parent.inbox.search.placeholder')}
            value={search}
            onChangeText={setSearch}
            maxLength={SEARCH_MAX}
            returnKeyType="search"
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
          <KindChips value={kind} onChange={setKind} />
          {filtering && !inbox.loading ? (
            <Text style={styles.count} accessibilityLiveRegion="polite">
              {t('parent.announce.resultCount', { count: inbox.total })}
            </Text>
          ) : null}
        </View>
      )}
      <AsyncState
        loading={inbox.loading}
        error={inbox.error}
        errorMessage={t('parent.inbox.error')}
        onRetry={inbox.refresh}
        frozen={inbox.frozen}
        frozenMessage={t('parent.inbox.frozen')}
        empty={inbox.items.length === 0}
        emptyTitle={filtering ? t('parent.inbox.noMatch') : t('parent.inbox.empty')}
        emptyAction={filtering ? { label: t('parent.announce.clearFilters'), onPress: clearFilters } : undefined}
        emptyIcon={AnnouncementsTabIcon}
      >
        <View style={[styles.feed, inbox.updating && styles.updating]}>
          {inbox.items.map((item) => {
            if (item.type !== 'notice') return <InboxRow key={item.id} item={item} onOpen={onOpen} />;
            const { notice } = item;
            return notice.from_office ? (
              <OfficeNoticeCard key={item.id} notice={notice} meta={metaOf(notice)} onSave={saveReceipt} />
            ) : (
              <TeacherNoticeCard key={item.id} notice={notice} isNew={item.is_new} meta={metaOf(notice)} />
            );
          })}
          {inbox.hasMore ? (
            <GlassButton variant="secondary" onPress={inbox.loadMore} loading={inbox.loadingMore}>
              {t('parent.announce.loadMore')}
            </GlassButton>
          ) : null}
        </View>
      </AsyncState>
    </Screen>
  );
}

function TeacherNoticeCard({ notice, isNew, meta }: { notice: AnnouncementSummary; isNew: boolean; meta: string }) {
  const { t } = useTranslation();
  const styles = useStyles();
  return (
    <GlassCard padding="lg" contentStyle={styles.card}>
      <View style={styles.metaRow}>
        <Text style={styles.meta}>{meta}</Text>
        {isNew ? <StatusPill label={t('parent.inbox.new')} tone="info" /> : null}
        {notice.announcement_type === 'marks' ? (
          <StatusPill label={t('parent.announce.filter.marks')} tone="info" />
        ) : null}
      </View>
      <Text style={styles.title} accessibilityRole="header">
        {notice.title}
      </Text>
      <Text style={styles.body}>{notice.body}</Text>
      <FileList files={notice.files} />
    </GlassCard>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  controls: { gap: spacing.md, marginBottom: spacing.md },
  count: { fontSize: typeScale.caption, fontFamily: fonts.semibold, color: colors.textMuted },
  feed: { gap: spacing.md },
  updating: { opacity: 0.6 },
  card: { gap: 6 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  meta: { flexShrink: 1, fontSize: typeScale.caption, fontFamily: fonts.semibold, color: colors.textMuted },
  title: { fontSize: typeScale.headline, lineHeight: 24, fontFamily: fonts.semibold, color: colors.text },
  body: { fontSize: typeScale.body, lineHeight: 23, fontFamily: fonts.regular, color: colors.text },
}));
