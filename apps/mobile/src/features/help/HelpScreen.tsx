import { useState } from 'react';
import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { LanguageSwitcher } from '../../ui/brand/LanguageSwitcher';
import { GlassButton } from '../../ui/glass/GlassButton';
import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { ChevronRightIcon } from '../../ui/icons/TabIcons';
import { ListGroup } from '../../ui/layout/ListGroup';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import type { HelpTopic } from './help-topics';

type HelpScreenProps<T extends HelpTopic> = {
  topics: readonly T[];
  onBack: () => void;
  onOpen?: (topic: T) => void;
  /** Parents can write to the office in the app. */
  onWriteOffice?: () => void;
};

/** F50 — short answers in the app's language, with a button to the page each one is about. */
export function HelpScreen<T extends HelpTopic>({ topics, onBack, onOpen, onWriteOffice }: HelpScreenProps<T>) {
  const { t } = useTranslation();
  const styles = useStyles();
  const { colors } = useAppTheme();
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <Screen tabBar={false}>
      <View style={styles.language}>
        <LanguageSwitcher />
      </View>
      <ScreenHeader title={t('help.title')} subtitle={t('help.subtitle')} onBack={onBack} />
      <ListGroup inset={false}>
        {topics.map((topic) => {
          const open = openId === topic.id;
          return (
            <View key={topic.id}>
              <GlassPressable
                haptic="light"
                onPress={() => setOpenId(open ? null : topic.id)}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                style={styles.question}
              >
                <Text style={styles.questionText}>{t(`help.${topic.id}.q`)}</Text>
                <View style={open ? styles.arrowOpen : styles.arrow}>
                  <ChevronRightIcon color={colors.textMuted} size={18} />
                </View>
              </GlassPressable>
              {open ? (
                <View style={styles.answer}>
                  <Text style={styles.answerText}>{t(`help.${topic.id}.a`)}</Text>
                  {onOpen && (topic.tab || topic.page) ? (
                    <GlassButton size="sm" variant="secondary" onPress={() => onOpen(topic)}>
                      {t('help.open')}
                    </GlassButton>
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </ListGroup>
      <GlassCard padding="lg" contentStyle={styles.more}>
        <Text style={styles.questionText} accessibilityRole="header">
          {t('help.more.title')}
        </Text>
        <Text style={styles.answerText}>{t(onWriteOffice ? 'help.more.parent' : 'help.more.office')}</Text>
        {onWriteOffice ? (
          <GlassButton size="sm" variant="secondary" onPress={onWriteOffice}>
            {t('help.more.parentAction')}
          </GlassButton>
        ) : null}
      </GlassCard>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  language: { alignItems: 'flex-end' },
  question: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  questionText: { flex: 1, fontSize: typeScale.body + 1, lineHeight: 23, fontFamily: fonts.semibold, color: colors.text },
  arrow: { transform: [{ rotate: '90deg' }] },
  arrowOpen: { transform: [{ rotate: '-90deg' }] },
  answer: { gap: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.md, alignItems: 'flex-start' },
  answerText: { fontSize: typeScale.body, lineHeight: 23, fontFamily: fonts.regular, color: colors.text },
  more: { gap: spacing.sm, alignItems: 'flex-start' },
}));
