import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { PageHeader, PageLayout, PageSurface } from '../components/PageLayout';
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
      <PageLayout>
        <PageHeader title={t(pageKey)} subtitle={t('shell.page.comingSoon')} />
        <PageSurface className="px-6 py-5">
          <p className="text-sm text-muted-foreground">{user.display_name}</p>
          <p className="mt-1 text-sm text-muted-foreground">{user.email}</p>
        </PageSurface>
      </PageLayout>
    </AppShell>
  );
}
