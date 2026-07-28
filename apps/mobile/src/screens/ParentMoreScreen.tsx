import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { formStyles } from '../theme/formStyles';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, glass, radius, spacing, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type ParentMoreScreenProps = {
  onLogout: () => void;
};

export function ParentMoreScreen({ onLogout }: ParentMoreScreenProps) {
  const { t } = useTranslation();

  return (
    <View style={[styles.root, glassScrollInsets({ tabBar: true, logout: false })]}>
      <Text style={styles.title}>{t('parent.tab.more')}</Text>
      <View style={styles.card}>
        <Text style={styles.hint}>{t('shell.page.comingSoon')}</Text>
      </View>
      <Pressable
        style={({ pressed }) => [
          formStyles.secondaryButton,
          pressed && formStyles.secondaryButtonPressed,
        ]}
        onPress={onLogout}
        accessibilityRole="button"
        accessibilityLabel={t('auth.logout')}
      >
        <Text style={formStyles.secondaryButtonText}>{t('auth.logout')}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    gap: spacing.md,
  },
  title: {
    fontSize: typeScale.title,
    fontFamily: fonts.semibold,
    color: colors.profileSheetText,
  },
  card: {
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
    backgroundColor: glass.panelFill,
  },
  hint: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.profileSheetMuted,
  },
});
