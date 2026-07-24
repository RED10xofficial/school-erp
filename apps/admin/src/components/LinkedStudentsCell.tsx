import { useTranslation } from 'react-i18next';
import { Badge } from './Badge';

/** Inline comma list up to this many names; beyond that, show +N more with full list on hover. */
const MAX_INLINE_STUDENT_NAMES = 2;

type LinkedStudentsCellProps = {
  names: string[];
};

export function LinkedStudentsCell({ names }: LinkedStudentsCellProps) {
  const { t } = useTranslation();

  if (names.length === 0) {
    return <span className="text-muted-foreground">—</span>;
  }

  const allNamesLabel = names.join(', ');

  if (names.length <= MAX_INLINE_STUDENT_NAMES) {
    return <span className="text-pretty text-muted-foreground">{allNamesLabel}</span>;
  }

  const inlineLabel = names.slice(0, MAX_INLINE_STUDENT_NAMES).join(', ');
  const hiddenCount = names.length - MAX_INLINE_STUDENT_NAMES;
  const moreLabel = t('roster.contacts.moreStudentsChip', { count: hiddenCount });

  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      <span className="text-pretty text-muted-foreground">{inlineLabel}</span>
      <span
        title={allNamesLabel}
        aria-label={t('roster.contacts.linkedStudentsAll', { names: allNamesLabel })}
      >
        <Badge tone="default">{moreLabel}</Badge>
      </span>
    </div>
  );
}
