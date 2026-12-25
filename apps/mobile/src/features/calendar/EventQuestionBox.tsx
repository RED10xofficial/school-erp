import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { CalendarEvent } from '../../api/calendar';
import { formatDateLabel } from '../../lib/dates';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { spacing, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../../ui/glass/GlassButton';
import { currentAnswer } from './event-news';

/** F43 — in the event's card: the question, the family's answer, and the way to give or change it. */
export function EventQuestionBox({ event, onAnswer }: { event: CalendarEvent; onAnswer: (event: CalendarEvent) => void }) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const { question } = event;
  if (!question || event.cancelled) return null;
  const locale = i18n.language === 'ml' ? 'ml-IN' : 'en-GB';
  const reply = currentAnswer(event);
  return (
    <View style={styles.box}>
      <Text style={styles.question}>{t(`calendar.question.kind.${question.kind}`)}</Text>
      <Text style={styles.text}>
        {reply
          ? t(reply.mine ? 'parent.events.mine' : 'parent.events.otherGuardian', { answer: t(`calendar.answer.${reply.answer}`) })
          : t('calendar.answer.none')}
      </Text>
      <Text style={styles.text}>
        {question.open
          ? t('calendar.question.answerBy', { date: formatDateLabel(question.answer_by, locale) })
          : t('parent.events.closed')}
      </Text>
      {question.open ? (
        <GlassButton variant={reply ? 'secondary' : 'primary'} onPress={() => onAnswer(event)}>
          {t(reply ? 'parent.events.change' : 'parent.events.answer')}
        </GlassButton>
      ) : null}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  box: { gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.fieldBorder },
  question: { fontFamily: fonts.semibold, fontSize: typeScale.body, color: colors.text },
  text: { fontFamily: fonts.regular, fontSize: typeScale.link, lineHeight: 20, color: colors.textMuted },
}));
