import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { formStyles } from '../theme/formStyles';
import { colors, radius, spacing, type as typeScale } from '../theme/tokens';

type WrongModeBannerProps = {
  onSwitchMode: () => void;
};

export function WrongModeBanner({ onSwitchMode }: WrongModeBannerProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Text style={styles.text}>{t('mode.wrongMode.banner')}</Text>
      <Pressable
        style={formStyles.primaryButton}
        onPress={onSwitchMode}
        accessibilityRole="button"
        accessibilityLabel={t('mode.wrongMode.switch')}
      >
        <Text style={formStyles.primaryButtonText}>{t('mode.wrongMode.switch')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    gap: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.warning,
    backgroundColor: colors.warningMuted,
    padding: spacing.md,
  },
  text: { fontSize: typeScale.link, lineHeight: 20, color: colors.text },
});
