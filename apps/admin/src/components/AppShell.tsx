import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { setLocale } from '../i18n';

type AppShellProps = { children: React.ReactNode };

export function AppShell({ children }: AppShellProps) {
  const { t, i18n } = useTranslation();

  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-border bg-surface-elevated px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <span className="text-lg font-semibold text-text">{t('app.name')}</span>
          <div className="flex gap-2">
            <Button
              variant={i18n.language === 'en' ? 'primary' : 'ghost'}
              onClick={() => setLocale('en')}
            >
              EN
            </Button>
            <Button
              variant={i18n.language === 'ml' ? 'primary' : 'ghost'}
              onClick={() => setLocale('ml')}
            >
              ML
            </Button>
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-5xl gap-6 p-6">
        <aside className="hidden min-w-48 rounded-[var(--radius-card)] border border-border bg-surface-elevated p-4 md:block md:w-60">
          <p className="text-sm text-muted-foreground">{/* ponytail: nav at F2+ */}</p>
        </aside>
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
