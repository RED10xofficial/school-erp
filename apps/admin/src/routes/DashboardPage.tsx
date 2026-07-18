import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { Card } from '../components/Card';
import type { MeUser } from '../lib/auth-api';

type DashboardPageProps = {
  user: MeUser;
  onLogout: () => void;
};

export function DashboardPage({ user, onLogout }: DashboardPageProps) {
  const { t } = useTranslation();

  return (
    <AppShell user={user} onLogout={onLogout}>
      <Card>
        <p className="text-base leading-relaxed text-text">
          {t('foundation.ready')} — {user.display_name}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">{user.email}</p>
      </Card>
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
