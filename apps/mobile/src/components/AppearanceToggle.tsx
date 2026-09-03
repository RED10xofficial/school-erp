import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { type Appearance } from '../lib/appearance-parse';
import { useAppTheme } from '../theme/ThemeProvider';
import { radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

const OPTIONS: Appearance[] = ['light', 'dark'];

/** Light / dark appearance segmented control for settings (F17 AC 1). */
export function AppearanceToggle() {
  const { t } = useTranslation();
  const { appearance, colors, glass, setAppearance } = useAppTheme();

  return (
    <View style={styles.stack}>
      <Text style={[styles.label, { color: colors.text }]}>{t('appearance.title')}</Text>
      <View
        style={[
          styles.group,
          {
            backgroundColor: glass.fieldFill,
            borderColor: glass.chromeBorder,
          },
        ]}
        accessibilityRole="tablist"
        accessibilityLabel={t('appearance.title')}
      >
        {OPTIONS.map((option) => {
          const selected = appearance === option;
          return (
            <Pressable
              key={option}
              style={({ pressed }) => [
                styles.btn,
                selected ? { backgroundColor: colors.primaryAccent } : null,
                pressed && !selected ? styles.btnPressed : null,
              ]}
              onPress={() => void setAppearance(option)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={t(`appearance.${option}`)}
            >
              <Text
                style={[
                  styles.btnText,
                  { color: selected ? colors.primaryForeground : colors.textMuted },
                ]}
              >
                {t(`appearance.${option}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.sm },
  label: {
    fontSize: typeScale.input,
    fontFamily: fonts.semibold,
  },
  group: {
    flexDirection: 'row',
    gap: spacing.sm / 2,
    padding: spacing.sm / 2,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  btn: {
    flex: 1,
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  btnPressed: { opacity: 0.85 },
  btnText: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
  },
});
