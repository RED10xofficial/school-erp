import { NavLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { setLocale } from '../i18n';

const NAV = [
  { to: '/', end: true, key: 'roster.nav.dashboard' },
  { to: '/admin/students', end: false, key: 'roster.nav.students' },
  { to: '/admin/contacts', end: false, key: 'roster.nav.contacts' },
  { to: '/admin/classes', end: false, key: 'roster.nav.classes' },
  { to: '/admin/assignments', end: false, key: 'roster.nav.assignments' },
] as const;

type AppShellProps = {
  children: React.ReactNode;
  onLogout?: () => void;
};

function navClass({ isActive }: { isActive: boolean }) {
  return `block rounded-md px-3 py-2 text-sm ${
    isActive ? 'bg-primary-muted font-medium text-primary' : 'text-text hover:bg-muted'
  }`;
}

export function AppShell({ children, onLogout }: AppShellProps) {
  const { t, i18n } = useTranslation();

  return (
    <div className="min-h-screen bg-surface">
      <header className="border-b border-border bg-surface-elevated px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <span className="text-lg font-semibold text-text">{t('app.name')}</span>
          <div className="flex items-center gap-2">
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
            {onLogout ? (
              <Button variant="ghost" onClick={onLogout}>
                {t('auth.logout')}
              </Button>
            ) : null}
          </div>
        </div>
      </header>
      <div className="mx-auto flex max-w-5xl gap-6 p-6">
        <aside className="hidden min-w-48 rounded-[var(--radius-card)] border border-border bg-surface-elevated p-4 md:block md:w-60">
          <nav className="flex flex-col gap-1">
            {NAV.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={navClass}>
                {t(item.key)}
              </NavLink>
            ))}
          </nav>
        </aside>
        <main className="flex-1">{children}</main>
      </div>
    </div>
  );
}
