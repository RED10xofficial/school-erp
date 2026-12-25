import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { saveParentReceiptMobile, type AnnouncementTypeFilter, type NoticeReceipt } from '../../api/announcements';
import { callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { parentKeys } from '../../api/query-keys';
import { useParentInbox } from '../../api/useParentInbox';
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
import { SegmentedControl } from '../../ui/layout/SegmentedControl';
import { StatusPill } from '../../ui/layout/StatusPill';
import { OfficeNoticeCard } from './OfficeNoticeCard';

type ParentAnnouncementsScreenProps = {
  studentId: string;
  onBack?: () => void;
};

const SEARCH_MAX = 100;

/**
 * F21 — school notice board for the active child's class: newest first, keyword search,
 * All / General / Marks filter, and "Load more" paging (AC1–AC3). The home teaser opens it (AC4).
 */
export function ParentAnnouncementsScreen({ studentId, onBack }: ParentAnnouncementsScreenProps) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();

  const [type, setType] = useState<AnnouncementTypeFilter>('all');
  const [search, setSearch] = useState('');
  const q = useDebouncedValue(search.trim(), 300);
  const filtering = type !== 'all' || q.length > 0;

  const inbox = useParentInbox(studentId, type, q);
  const filterOptions = [
    { value: 'all' as const, label: t('parent.announce.filter.all') },
    { value: 'general' as const, label: t('parent.announce.filter.general') },
    { value: 'marks' as const, label: t('parent.announce.filter.marks') },
  ];

  async function saveReceipt(id: string, acknowledge: boolean) {
    const { receipt } = await callAuthed<{ receipt: NoticeReceipt }>((token) =>
      saveParentReceiptMobile(token, id, acknowledge),
    );
    // The card already shows it; the saved lists load again the next time they are opened.
    void queryClient.invalidateQueries({ queryKey: parentKeys.announcements(studentId), refetchType: 'none' });
    return receipt;
  }

  const metaOf = (row: { published_at: string; author_display_name: string }) =>
    formatDateLabel(schoolDay(row.published_at), i18n.language) +
    (row.author_display_name ? ` · ${row.author_display_name}` : '');

  const clearFilters = () => {
    setSearch('');
    setType('all');
  };

  return (
    <Screen refreshing={inbox.refreshing} onRefresh={inbox.refresh}>
      <ScreenHeader
        title={t('parent.announce.title')}
        subtitle={child.display_name}
        onBack={onBack}
        backLabel={t('parent.announce.back')}
      />
      {inbox.frozen ? null : (
        <View style={styles.controls}>
          <TextField
            label={t('parent.announce.search.label')}
            placeholder={t('parent.announce.search.placeholder')}
            value={search}
            onChangeText={setSearch}
            maxLength={SEARCH_MAX}
            returnKeyType="search"
            autoCorrect={false}
            clearButtonMode="while-editing"
          />
          <SegmentedControl options={filterOptions} value={type} onChange={setType} />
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
        errorMessage={t('parent.announce.error.load')}
        onRetry={inbox.refresh}
        frozen={inbox.frozen}
        frozenMessage={t('parent.announce.frozen')}
        empty={inbox.items.length === 0}
        emptyTitle={filtering ? t('parent.announce.noMatch') : t('parent.announce.empty')}
        emptyAction={filtering ? { label: t('parent.announce.clearFilters'), onPress: clearFilters } : undefined}
        emptyIcon={AnnouncementsTabIcon}
      >
        <View style={[styles.feed, inbox.updating && styles.updating]}>
          {inbox.items.map((row) => row.from_office ? (
            <OfficeNoticeCard key={row.id} notice={row} meta={metaOf(row)} onSave={saveReceipt} />
          ) : (
            <GlassCard key={row.id} padding="lg" contentStyle={styles.card}>
              <View style={styles.metaRow}>
                <Text style={styles.meta}>
                  {metaOf(row)}
                </Text>
                {row.announcement_type === 'marks' ? (
                  <StatusPill label={t('parent.announce.filter.marks')} tone="info" />
                ) : null}
              </View>
              <Text style={styles.title} accessibilityRole="header">
                {row.title}
              </Text>
              <Text style={styles.body}>{row.body}</Text>
              <FileList files={row.files} />
            </GlassCard>
          ))}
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
