import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { Card } from '../components/Card';
import type { MeUser } from '../lib/auth-api';

type AccountPageProps = {
  user: MeUser;
  onLogout: () => void;
  pageKey: 'shell.page.profile' | 'shell.page.settings';
};

export function AccountPage({ user, onLogout, pageKey }: AccountPageProps) {
  const { t } = useTranslation();

  return (
    <AppShell user={user} onLogout={onLogout}>
      <Card>
        <h1 className="text-lg font-semibold text-text">{t(pageKey)}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t('shell.page.comingSoon')}</p>
      </Card>
    </AppShell>
  );
}
