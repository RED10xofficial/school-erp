import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { PageHeader, PageLayout, PageSurface } from '../components/PageLayout';
import type { MeUser } from '../lib/auth-api';

type DashboardPageProps = {
  user: MeUser;
  onLogout: () => void;
};

export function DashboardPage({ user, onLogout }: DashboardPageProps) {
  const { t } = useTranslation();

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader title={t('roster.nav.dashboard')} subtitle={t('dashboard.subtitle')} />
        <PageSurface className="px-6 py-5">
          <p className="text-base leading-relaxed text-text">
            {t('foundation.ready')} — {user.display_name}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">{user.email}</p>
        </PageSurface>
      </PageLayout>
    </AppShell>
  );
}

export function AuthLoadingPage() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-screen items-center justify-center bg-surface">
      <p className="text-sm text-muted-foreground">{t('auth.loading')}</p>
    </div>
  );
}
