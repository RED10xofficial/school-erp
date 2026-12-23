import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { ParentPrivacyView } from '../../api/privacy';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { LanguageSwitcher } from '../../ui/brand/LanguageSwitcher';
import { GlassCard } from '../../ui/glass/GlassCard';

/**
 * F28 — the privacy notice in the reader's language. Changing its meaning needs a new
 * PRIVACY_NOTICE_VERSION in the API, so guardians are asked again.
 */
export function PrivacyNotice({ contact }: { contact: ParentPrivacyView['contact'] }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const sections = [
    { title: t('parent.privacy.notice.what.title'), body: t('parent.privacy.notice.what.body') },
    { title: t('parent.privacy.notice.why.title'), body: t('parent.privacy.notice.why.body') },
    { title: t('parent.privacy.notice.who.title'), body: t('parent.privacy.notice.who.body') },
    { title: t('parent.privacy.notice.rights.title'), body: t('parent.privacy.notice.rights.body') },
    {
      title: t('parent.privacy.notice.contact.title'),
      body: contact
        ? [contact.name, contact.phone, contact.email].filter(Boolean).join('\n')
        : t('parent.privacy.notice.contact.none'),
    },
  ];

  return (
    <GlassCard padding="lg" contentStyle={styles.card}>
      <View style={styles.language}>
        <LanguageSwitcher />
      </View>
      <Text style={styles.body}>{t('parent.privacy.notice.intro')}</Text>
      {sections.map((section) => (
        <View key={section.title} style={styles.section}>
          <Text style={styles.title} accessibilityRole="header">
            {section.title}
          </Text>
          <Text style={styles.body} selectable>
            {section.body}
          </Text>
        </View>
      ))}
    </GlassCard>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  card: { gap: spacing.md },
  language: { alignSelf: 'flex-start' },
  section: { gap: 4 },
  title: { fontSize: typeScale.body, fontFamily: fonts.semibold, color: colors.text },
  body: { fontSize: typeScale.body, lineHeight: 22, fontFamily: fonts.regular, color: colors.text },
}));
