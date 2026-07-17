import { useTranslation } from 'react-i18next';
import { AppShell } from './components/AppShell';
import { Card } from './components/Card';

export function App() {
  const { t } = useTranslation();

  return (
    <AppShell>
      <Card>
        <p className="text-base leading-relaxed text-text">{t('foundation.ready')}</p>
      </Card>
    </AppShell>
  );
}
