import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { NoticeReceipt, OfficeNotice } from '../../api/announcements';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { FileList } from '../../ui/files/FileList';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { Notice } from '../../ui/layout/Notice';
import { StatusPill } from '../../ui/layout/StatusPill';

type OfficeNoticeCardProps = {
  notice: OfficeNotice;
  meta: string;
  /** Tells the school it was opened, or confirmed. */
  onSave: (id: string, acknowledge: boolean) => Promise<NoticeReceipt>;
};

/** F38 — a school notice. Opening it tells the office it was read; some ask for a confirmation. */
export function OfficeNoticeCard({ notice, meta, onSave }: OfficeNoticeCardProps) {
  const { t } = useTranslation();
  const styles = useStyles();
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<NoticeReceipt | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // Older notices, and older servers, have no receipt: nothing is recorded, so nothing to open.
  const receipt = notice.receipt ? (saved ?? notice.receipt) : null;
  const waiting = receipt != null && !!notice.needs_ack && !receipt.acknowledged_at;
  const expanded = open || receipt == null;

  async function save(acknowledge: boolean) {
    setSaved(await onSave(notice.id, acknowledge));
  }

  function toggle() {
    setOpen(!open);
    // Not worth an error on screen: it is sent again the next time the notice is opened.
    if (!open && !receipt?.read_at) save(false).catch(() => undefined);
  }

  async function confirm() {
    setBusy(true);
    setFailed(false);
    await save(true).catch(() => setFailed(true));
    setBusy(false);
  }

  const text = (
    <>
      <View style={styles.metaRow}>
        <Text style={styles.meta}>{meta}</Text>
        <View style={styles.pills}>
          {notice.pinned ? <StatusPill label={t('announce.pinned')} tone="neutral" /> : null}
          {waiting ? (
            <StatusPill label={t('announce.toConfirm')} tone="warning" />
          ) : receipt && !receipt.read_at ? (
            <StatusPill label={t('announce.new')} tone="info" />
          ) : null}
        </View>
      </View>
      <Text style={styles.title}>{notice.title}</Text>
      <Text style={styles.body} numberOfLines={expanded ? undefined : 2}>
        {notice.body}
      </Text>
      {!expanded && notice.files?.length ? (
        <Text style={styles.hint}>{t('files.count', { count: notice.files.length })}</Text>
      ) : null}
      {receipt ? <Text style={styles.link}>{t(open ? 'announce.close' : 'announce.open')}</Text> : null}
    </>
  );

  return (
    <GlassCard padding="lg" contentStyle={styles.card}>
      {receipt ? (
        <GlassPressable
          onPress={toggle}
          style={styles.text}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
        >
          {text}
        </GlassPressable>
      ) : (
        <View style={styles.text}>{text}</View>
      )}
      {expanded ? <FileList files={notice.files} /> : null}
      {open && waiting ? (
        <View style={styles.confirm}>
          <Text style={styles.hint}>{t('announce.confirmHint')}</Text>
          {failed ? <Notice message={t('announce.error.confirm')} /> : null}
          <GlassButton
            onPress={() => void confirm()}
            loading={busy}
            accessibilityLabel={`${t('announce.confirm')}. ${notice.title}`}
          >
            {t('announce.confirm')}
          </GlassButton>
        </View>
      ) : null}
      {receipt?.acknowledged_at ? <StatusPill label={t('announce.confirmed')} tone="success" /> : null}
    </GlassCard>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  card: { gap: spacing.md },
  text: { gap: 6 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  meta: { flexShrink: 1, fontSize: typeScale.caption, fontFamily: fonts.semibold, color: colors.textMuted },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  title: { fontSize: typeScale.headline, lineHeight: 24, fontFamily: fonts.semibold, color: colors.text },
  body: { fontSize: typeScale.body, lineHeight: 23, fontFamily: fonts.regular, color: colors.text },
  link: { fontSize: typeScale.link, fontFamily: fonts.semibold, color: colors.primaryAccent },
  confirm: { gap: spacing.sm },
  hint: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
}));
