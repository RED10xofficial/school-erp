import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

type ErrorStateProps = {
  message: string;
  onRetry?: () => void;
};

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  const { t } = useTranslation();

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-error/40 bg-error-muted px-4 py-3 text-sm text-error"
      role="alert"
    >
      <p className="min-w-0 flex-1">{message}</p>
      {onRetry ? (
        <Button type="button" variant="secondary" size="sm" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      ) : null}
    </div>
  );
}
