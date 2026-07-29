import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassPanel } from '../components/GlassPanel';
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
          <Text
            style={[
              styles.badgeText,
              published ? styles.badgeTextPublished : styles.badgeTextDraft,
            ]}
          >
            {published ? t('teacher.marks.published') : t('teacher.marks.draft')}
          </Text>
        </View>
      </View>
      <TextInput
        style={styles.score}
        value={draft.score}
        onChangeText={(score) => onChange({ ...draft, score })}
        keyboardType="decimal-pad"
        placeholder={t('teacher.marks.scorePlaceholder')}
        placeholderTextColor={colors.profileSheetMuted}
        accessibilityLabel={t('teacher.marks.scorePlaceholder')}
      />
      <TextInput
        style={styles.feedback}
        value={draft.feedback}
        onChangeText={(feedback) => onChange({ ...draft, feedback })}
        placeholder={t('teacher.marks.feedbackPlaceholder')}
        placeholderTextColor={colors.profileSheetMuted}
        accessibilityLabel={t('teacher.marks.feedbackPlaceholder')}
        multiline
      />
      <Pressable
        onPress={onSave}
        disabled={saving}
        accessibilityRole="button"
        style={styles.saveRow}
      >
        <Text style={styles.save}>
          {saving ? t('teacher.marks.saving') : t('teacher.marks.saveDraft')}
        </Text>
      </Pressable>
    </GlassPanel>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, gap: spacing.sm },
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
    color: colors.profileSheetText,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
  },
  badgeDraft: { backgroundColor: colors.warningOnDarkBg },
  badgePublished: { backgroundColor: colors.successOnDarkBg },
  badgeText: { fontSize: typeScale.caption, fontFamily: fonts.semibold },
  badgeTextDraft: { color: colors.warningOnDark },
  badgeTextPublished: { color: colors.successOnDark },
  score: {
    minHeight: touch.min,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
    fontVariant: ['tabular-nums'],
  },
  feedback: {
    minHeight: touch.comfort,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.profileSheetText,
  },
  saveRow: { minHeight: touch.min, justifyContent: 'center' },
  save: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryOnDark,
  },
});
