import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Material } from '../../api/homework';
import { formatDateLabel, schoolDay } from '../../lib/dates';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { FileList } from '../../ui/files/FileList';
import { GlassCard } from '../../ui/glass/GlassCard';
import { StatusPill } from '../../ui/layout/StatusPill';

const NEW_MS = 7 * 24 * 60 * 60 * 1000;

/** F59 — one set of notes or worksheets. `children` are the actions of the teacher. */
export function MaterialCard({ item, children }: { item: Material; children?: ReactNode }) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const isNew = Date.now() - Date.parse(item.added_at) < NEW_MS;
  return (
    <GlassCard padding="lg" contentStyle={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        {item.title}
      </Text>
      {isNew ? <StatusPill label={t('materials.new')} tone="info" /> : null}
      {item.note ? <Text style={styles.body}>{item.note}</Text> : null}
      <FileList files={item.files} />
      <Text style={styles.meta}>
        {t('materials.added', { date: formatDateLabel(schoolDay(item.added_at), i18n.language) })}
      </Text>
      {children}
    </GlassCard>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  card: { gap: spacing.sm },
  title: { fontSize: typeScale.headline, fontFamily: fonts.semibold, color: colors.text },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
  meta: { fontSize: typeScale.link, lineHeight: 20, fontFamily: fonts.regular, color: colors.textMuted },
}));
