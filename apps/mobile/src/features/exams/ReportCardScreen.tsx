import { useState } from 'react';
import { Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { getReportCardPageMobile, type ReportCard } from '../../api/exams';
import { callAuthed } from '../../api/http';
import { sharePdf } from '../../lib/share-pdf';
import { useSelectedChild } from '../../providers/ActiveChildProvider';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';
import { GlassButton } from '../../ui/glass/GlassButton';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Screen } from '../../ui/layout/Screen';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { Section } from '../../ui/layout/Section';

/** F37 — one approved report card, and its PDF. */
export function ReportCardScreen({ card, onBack }: { card: ReportCard; onBack: () => void }) {
  const { t, i18n } = useTranslation();
  const styles = useStyles();
  const child = useSelectedChild();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const value = (text: string) => <Text style={styles.value}>{text}</Text>;

  async function openPdf() {
    setBusy(true);
    setFailed(false);
    try {
      const { html } = await callAuthed<{ html: string }>((token) =>
        getReportCardPageMobile(token, card.exam_id, card.division_id, i18n.language),
      );
      await sharePdf(html, [child.display_name, card.exam_name]);
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <Screen tabBar={false}>
      <ScreenHeader
        title={card.exam_name}
        subtitle={`${child.display_name}, ${card.class_label}, ${card.school_year}`}
        onBack={onBack}
      />
      {failed ? <Notice message={t('parent.reportCards.error.pdf')} /> : null}
      <Section
        title={t('parent.reportCards.marks')}
        footnote={card.subjects.some((s) => s.score === null) ? t('parent.reportCards.noMarkNote') : undefined}
      >
        <ListGroup inset={false}>
          {card.subjects.map((s) => (
            <ListRow
              key={s.subject_id}
              title={s.subject_name}
              subtitle={s.remark || undefined}
              trailing={value(s.score === null ? t('parent.reportCards.noMark') : `${s.score} / 100`)}
            />
          ))}
          {card.percent === null ? null : (
            <ListRow
              title={t('parent.reportCards.total')}
              subtitle={`${card.percent}%`}
              trailing={value(`${card.total} / ${card.out_of}`)}
            />
          )}
        </ListGroup>
      </Section>
      {card.attendance ? (
        <Section title={t('parent.reportCards.attendance')}>
          <ListGroup inset={false}>
            <ListRow
              title={`${card.attendance.percent}%`}
              subtitle={t('parent.reportCards.days', {
                present: card.attendance.present,
                marked: card.attendance.marked,
              })}
            />
          </ListGroup>
        </Section>
      ) : null}
      {card.grades?.length ? (
        <Section title={t('parent.reportCards.other')} footnote={t('parent.reportCards.otherNote')}>
          <ListGroup inset={false}>
            {card.grades.map((g) => (
              <ListRow
                key={g.area_id}
                title={g.name}
                trailing={value(g.grade ?? t('parent.reportCards.noGrade'))}
              />
            ))}
          </ListGroup>
        </Section>
      ) : null}
      <Notice tone="success" message={t('parent.reportCards.approvedBy', { name: card.approved_by_name })} />
      <GlassButton onPress={() => void openPdf()} loading={busy}>
        {t('parent.reportCards.pdf')}
      </GlassButton>
    </Screen>
  );
}

const useStyles = createThemedStyles(({ colors }) => ({
  value: {
    fontSize: typeScale.body,
    fontFamily: fonts.semibold,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
}));
