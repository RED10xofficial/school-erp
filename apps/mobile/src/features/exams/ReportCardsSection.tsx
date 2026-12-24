import { useTranslation } from 'react-i18next';

import { getReportCardsMobile, type ReportCard } from '../../api/exams';
import { callConsentedList } from '../../api/http';
import { parentKeys } from '../../api/query-keys';
import { useRefreshableQuery } from '../../api/useRefreshableQuery';
import { ListGroup } from '../../ui/layout/ListGroup';
import { ListRow } from '../../ui/layout/ListRow';
import { Notice } from '../../ui/layout/Notice';
import { Section } from '../../ui/layout/Section';

type Props = { studentId: string; onOpen: (card: ReportCard) => void };

/** F37 — report cards the principal has approved. Nothing when there are none. */
export function ReportCardsSection({ studentId, onOpen }: Props) {
  const { t } = useTranslation();
  const { data, error } = useRefreshableQuery({
    queryKey: parentKeys.reportCards(studentId),
    queryFn: () => callConsentedList<ReportCard>(getReportCardsMobile),
  });
  if (error) return <Notice message={t('parent.reportCards.error.load')} />;
  if (!data?.items.length) return null;

  return (
    <Section title={t('parent.reportCards.title')}>
      <ListGroup inset={false}>
        {data.items.map((card) => (
          <ListRow
            key={`${card.exam_id}-${card.division_id}`}
            title={card.exam_name}
            subtitle={[card.class_label, card.school_year, card.percent === null ? '' : `${card.percent}%`]
              .filter(Boolean)
              .join(', ')}
            onPress={() => onOpen(card)}
          />
        ))}
      </ListGroup>
    </Section>
  );
}
