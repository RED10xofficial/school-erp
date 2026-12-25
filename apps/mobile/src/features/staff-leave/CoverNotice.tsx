import { useTranslation } from 'react-i18next';

import { Notice } from '../../ui/layout/Notice';
import { useCovers } from './useStaffLeave';

/** F40 — on the teacher's home page on a day with something to take over. */
export function CoverNotice() {
  const { t } = useTranslation();
  const { data } = useCovers();
  const rows = data?.data.filter((c) => c.date === data.today) ?? [];
  if (rows.length === 0) return null;
  const lines = rows.map((c) =>
    c.kind === 'register'
      ? `${t('teacher.covers.register')}, ${c.class_label}`
      : `${c.start} ${c.subject_name}, ${c.class_label}`,
  );
  return (
    <Notice
      tone="warning"
      title={t('teacher.covers.today')}
      message={[...lines, t('teacher.covers.where')].join('\n')}
    />
  );
}
