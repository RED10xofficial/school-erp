import { useTranslation } from 'react-i18next';

export function AuthLoadingPage() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface">
      <p className="text-sm text-muted-foreground">{t('auth.loading')}</p>
    </div>
  );
}
