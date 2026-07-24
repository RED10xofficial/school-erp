import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

type TablePaginationProps = {
  page: number;
  totalPages: number;
  totalItems: number;
  rangeFrom: number;
  rangeTo: number;
  onPageChange: (page: number) => void;
};

export function TablePagination({
  page,
  totalPages,
  totalItems,
  rangeFrom,
  rangeTo,
  onPageChange,
}: TablePaginationProps) {
  const { t } = useTranslation();

  if (totalItems === 0) return null;

  const previousLabel = t('roster.table.paginationPrevious');
  const nextLabel = t('roster.table.paginationNext');

  return (
    <div className="flex flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-muted-foreground">
        {t('roster.table.paginationSummary', { from: rangeFrom, to: rangeTo, total: totalItems })}
      </p>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 shrink-0"
          disabled={page <= 1}
          title={previousLabel}
          aria-label={previousLabel}
          onClick={() => onPageChange(page - 1)}
        >
          <ChevronLeft className="size-4" aria-hidden />
        </Button>
        <span className="min-w-24 text-center text-sm text-muted-foreground">
          {t('roster.table.paginationPage', { page, totalPages })}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 shrink-0"
          disabled={page >= totalPages}
          title={nextLabel}
          aria-label={nextLabel}
          onClick={() => onPageChange(page + 1)}
        >
          <ChevronRight className="size-4" aria-hidden />
        </Button>
      </div>
    </div>
  );
}
