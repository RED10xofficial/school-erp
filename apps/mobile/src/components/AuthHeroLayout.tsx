import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setLocale } from '../i18n';
import { colors, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

type AuthHeroLayoutProps = {
  heroTitle: string;
  panelTitle: string;
  children: ReactNode;
};

export function AuthHeroLayout({ heroTitle, panelTitle, children }: AuthHeroLayoutProps) {
  const { i18n } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        bounces={false}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.hero, { paddingTop: insets.top + spacing.lg }]}>
          <View style={styles.heroOrbLarge} />
          <View style={styles.heroOrbSmall} />
          <View style={styles.langRow}>
            <View style={styles.langGroup} accessibilityRole="tablist">
              {(['en', 'ml'] as const).map((code) => (
                <Pressable
                  key={code}
                  style={[styles.langBtn, i18n.language === code ? styles.langBtnActive : null]}
                  onPress={() => setLocale(code)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: i18n.language === code }}
                >
                  <Text
                    style={[
                      styles.langBtnText,
                      i18n.language === code ? styles.langBtnTextActive : null,
                    ]}
                  >
                    {code.toUpperCase()}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <Text style={styles.heroTitle}>{heroTitle}</Text>
        </View>

        <View style={styles.panel}>
          <Text style={styles.panelTitle}>{panelTitle}</Text>
          <View style={styles.form}>{children}</View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.primary },
  scroll: { flexGrow: 1 },
  hero: {
    minHeight: 280,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl + spacing.lg,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  heroOrbLarge: {
    position: 'absolute',
    top: -40,
    right: -20,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: colors.primaryForeground,
    opacity: 0.07,
  },
  heroOrbSmall: {
    position: 'absolute',
    bottom: 60,
    left: -30,
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: colors.primaryForeground,
    opacity: 0.05,
  },
  langRow: { alignItems: 'flex-end', zIndex: 1 },
  langGroup: {
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: radius.md,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  langBtn: {
    minWidth: touch.min,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  langBtnActive: { backgroundColor: colors.primaryForeground },
  langBtnText: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.primaryForeground,
    opacity: 0.85,
  },
  langBtnTextActive: { color: colors.primary, opacity: 1 },
  heroTitle: {
    fontSize: 28,
    lineHeight: 38,
    fontFamily: fonts.semibold,
    color: colors.primaryForeground,
    maxWidth: 300,
    zIndex: 1,
  },
  panel: {
    flex: 1,
    marginTop: -spacing.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
    backgroundColor: colors.surfaceElevated,
    borderTopLeftRadius: radius.authPanel,
    borderTopRightRadius: radius.authPanel,
    ...Platform.select({
      ios: {
        shadowColor: colors.text,
        shadowOffset: { width: 0, height: -6 },
        shadowOpacity: 0.1,
        shadowRadius: 16,
      },
      android: { elevation: 10 },
    }),
  },
  panelTitle: {
    fontSize: 26,
    fontFamily: fonts.semibold,
    color: colors.text,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  form: { gap: spacing.lg },
});
