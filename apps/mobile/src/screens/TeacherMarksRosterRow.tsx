import { StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import { GlassSurface } from '../components/GlassSurface';
import type { MarksEntry } from '../lib/api';
import { colors, glass, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type DraftFields = { score: string; feedback: string };

type TeacherMarksRosterRowProps = {
  entry: MarksEntry;
  draft: DraftFields;
  saving: boolean;
  onChange: (next: DraftFields) => void;
  onSave: () => void;
};

export function TeacherMarksRosterRow({
  entry,
  draft,
  saving,
  onChange,
  onSave,
}: TeacherMarksRosterRowProps) {
  const { t } = useTranslation();
  const published = entry.status === 'published';

  return (
    <GlassPanel style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.name}>{entry.student_display_name ?? entry.student_id}</Text>
        <View style={[styles.badge, published ? styles.badgePublished : styles.badgeDraft]}>
          <Text style={[styles.badgeText, published ? styles.badgeTextPublished : styles.badgeTextDraft]}>
            {published ? t('teacher.marks.published') : t('teacher.marks.draft')}
          </Text>
        </View>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>{t('teacher.marks.scorePlaceholder')}</Text>
        <GlassSurface variant="field" borderRadius={radius.lg} liquid={false} tinted={false}>
          <TextInput
            style={styles.input}
            value={draft.score}
            onChangeText={(score) => onChange({ ...draft, score })}
            keyboardType="decimal-pad"
            placeholder={t('teacher.marks.scorePlaceholder')}
            placeholderTextColor={colors.fieldPlaceholder}
            accessibilityLabel={t('teacher.marks.scorePlaceholder')}
          />
        </GlassSurface>
      </View>

      <View style={styles.fieldGroup}>
        <Text style={styles.label}>{t('teacher.marks.feedbackPlaceholder')}</Text>
        <GlassSurface variant="field" borderRadius={radius.lg} liquid={false} tinted={false} style={styles.feedbackSurface}>
          <TextInput
            style={[styles.input, styles.feedbackInput]}
            value={draft.feedback}
            onChangeText={(feedback) => onChange({ ...draft, feedback })}
            placeholder={t('teacher.marks.feedbackPlaceholder')}
            placeholderTextColor={colors.fieldPlaceholder}
            accessibilityLabel={t('teacher.marks.feedbackPlaceholder')}
            multiline
            textAlignVertical="top"
          />
        </GlassSurface>
      </View>

      <GlassPressable
        haptic="light"
        onPress={onSave}
        disabled={saving}
        accessibilityRole="button"
        accessibilityLabel={t('teacher.marks.saveDraft')}
      >
        <View style={styles.saveBtn}>
          <Text style={styles.saveLabel}>
            {saving ? t('teacher.marks.saving') : t('teacher.marks.saveDraft')}
          </Text>
        </View>
      </GlassPressable>
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.lg, gap: spacing.md },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  name: {
    flex: 1,
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  badge: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  badgeDraft: { backgroundColor: colors.warningMuted },
  badgePublished: { backgroundColor: colors.successMuted },
  badgeText: { fontSize: typeScale.caption, fontFamily: fonts.semibold },
  badgeTextDraft: { color: colors.warning },
  badgeTextPublished: { color: colors.success },
  fieldGroup: { gap: spacing.sm },
  label: {
    fontFamily: fonts.semibold,
    color: colors.primaryBrand,
    fontSize: typeScale.link,
  },
  input: {
    flex: 1,
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    minHeight: touch.comfort,
    fontVariant: ['tabular-nums'],
  },
  feedbackSurface: { minHeight: 88 },
  feedbackInput: {
    minHeight: 88,
    paddingTop: spacing.md,
    fontVariant: [],
  },
  saveBtn: {
    minHeight: touch.comfort,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  saveLabel: {
    fontSize: typeScale.button,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
});
