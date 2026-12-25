import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { setLocale } from '../../i18n';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

/** EN / ML toggle for the auth screens and the privacy notice. */
export function LanguageSwitcher() {
  const styles = useStyles();
  const { i18n, t } = useTranslation();

  return (
    <View style={styles.group} accessibilityRole="tablist" accessibilityLabel={t('locale.group')}>
      {(['en', 'ml'] as const).map((code) => {
        const selected = i18n.language === code;
        return (
          <Pressable
            key={code}
            style={({ pressed }) => [
              styles.btn,
              selected ? styles.btnActive : null,
              pressed && !selected ? styles.btnPressed : null,
            ]}
            onPress={() => setLocale(code)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={t(`locale.${code}`)}
          >
            <Text style={[styles.btnText, selected ? styles.btnTextActive : null]}>
              {code.toUpperCase()}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  group: {
    flexDirection: 'row',
    gap: spacing.sm / 2,
    padding: spacing.sm / 2,
    borderRadius: radius.lg,
    backgroundColor: glass.fieldFill,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
  },
  btn: {
    minWidth: touch.min,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  btnActive: { backgroundColor: colors.accentFill },
  btnPressed: { opacity: 0.85 },
  btnText: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.textMuted,
  },
  btnTextActive: { color: colors.primaryForeground },
}));
