import { useTranslation } from 'react-i18next';
import type { MoveCounts } from '../lib/school-year-api';

export function SchoolYearCounts({ counts }: { counts: MoveCounts }) {
  const { t } = useTranslation();
  return (
    <dl className="grid grid-cols-3 gap-4">
      {(['moving', 'staying', 'leaving'] as const).map((key) => (
        <div key={key}>
          <dt className="text-sm text-muted-foreground">{t(`admin.schoolYear.count.${key}`)}</dt>
          <dd className="mt-1 text-2xl font-semibold tabular-nums text-text">{counts[key]}</dd>
        </div>
      ))}
    </dl>
  );
}
