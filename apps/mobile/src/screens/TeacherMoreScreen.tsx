import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { GlassPressable } from '../components/GlassPressable';
import { GlassPanel } from '../components/GlassPanel';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, glass, radius, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type TeacherMoreScreenProps = {
  onOpenAnnouncements: () => void;
  onOpenMarks: () => void;
};

export function TeacherMoreScreen({ onOpenAnnouncements, onOpenMarks }: TeacherMoreScreenProps) {
  const { t } = useTranslation();

  return (
    <View style={[styles.root, glassScrollInsets({ tabBar: true, logout: false })]}>
      <Text style={styles.title}>{t('teacher.more.title')}</Text>
      <GlassPressable haptic="light" onPress={onOpenAnnouncements} accessibilityRole="button">
        <GlassPanel style={styles.row}>
          <Text style={styles.rowLabel}>{t('teacher.announce.title')}</Text>
          <Text style={styles.chevron}>›</Text>
        </GlassPanel>
      </GlassPressable>
      {/* AC-1 / AC-3: marks entry from More hub */}
      <GlassPressable haptic="light" onPress={onOpenMarks} accessibilityRole="button">
        <GlassPanel style={styles.row}>
          <Text style={styles.rowLabel}>{t('teacher.marks.title')}</Text>
          <Text style={styles.chevron}>›</Text>
        </GlassPanel>
      </GlassPressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, gap: spacing.md },
  title: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
  },
  rowLabel: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  chevron: {
    fontSize: typeScale.title,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
  },
});
