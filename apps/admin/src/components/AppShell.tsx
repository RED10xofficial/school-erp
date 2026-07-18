import { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  PanelLeft,
  PanelLeftClose,
  School,
  Users,
} from 'lucide-react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { MeUser } from '../lib/auth-api';
import { AppHeader } from './AppHeader';
import { setLocale } from '../i18n';

const SIDEBAR_STORAGE_KEY = 'classsync:admin-sidebar:v1';

type NavItem = { to: string; end?: boolean; key: string; icon: LucideIcon };

const NAV_GROUPS: Array<{ groupKey: string; items: NavItem[] }> = [
  {
    groupKey: 'roster.nav.group.overview',
    items: [{ to: '/', end: true, key: 'roster.nav.dashboard', icon: LayoutDashboard }],
  },
  {
    groupKey: 'roster.nav.group.people',
    items: [
      { to: '/admin/students', key: 'roster.nav.students', icon: GraduationCap },
      { to: '/admin/contacts', key: 'roster.nav.contacts', icon: Users },
    ],
  },
  {
    groupKey: 'roster.nav.group.academics',
    items: [
      { to: '/admin/classes', key: 'roster.nav.classes', icon: School },
      { to: '/admin/assignments', key: 'roster.nav.assignments', icon: ClipboardList },
    ],
  },
];

type AppShellProps = {
  children: React.ReactNode;
  user: MeUser;
  onLogout: () => void;
};

function readCollapsedPreference(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function navLinkClass(isActive: boolean, collapsed: boolean) {
  return [
    'flex items-center rounded-md py-2 text-sm transition-colors',
    collapsed ? 'justify-center px-2' : 'gap-3 px-3',
    isActive
      ? 'bg-primary-foreground/15 font-semibold text-primary-foreground'
      : 'text-primary-foreground/80 hover:bg-primary-foreground/10 hover:text-primary-foreground',
  ].join(' ');
}

function sidebarActionClass(active: boolean, collapsed: boolean) {
  return [
    'inline-flex min-h-[var(--spacing-touch)] items-center justify-center rounded-md text-sm font-medium transition-colors',
    collapsed ? 'size-10 px-0' : 'flex-1 px-3',
    active
      ? 'bg-primary-foreground text-primary'
      : 'border border-primary-foreground/30 text-primary-foreground hover:bg-primary-foreground/10',
  ].join(' ');
}

function NavItemLink({
  item,
  collapsed,
  label,
}: {
  item: NavItem;
  collapsed: boolean;
  label: string;
}) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      title={collapsed ? label : undefined}
      aria-label={collapsed ? label : undefined}
      className={({ isActive }) => navLinkClass(isActive, collapsed)}
    >
      <Icon className="size-5 shrink-0" aria-hidden />
      {!collapsed ? <span>{label}</span> : null}
    </NavLink>
  );
}

export function AppShell({ children, user, onLogout }: AppShellProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(readCollapsedPreference);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0');
    } catch {
      /* ponytail: private browsing — preference not persisted */
    }
  }, [collapsed]);

  return (
    <div className="flex min-h-screen bg-surface">
      <aside
        className={`flex shrink-0 flex-col bg-primary transition-all duration-200 ${collapsed ? 'w-16' : 'w-60'}`}
        aria-expanded={!collapsed}
      >
        <div
          className={`flex border-b border-primary-foreground/15 ${collapsed ? 'flex-col items-center gap-2 px-2 py-4' : 'items-center justify-between px-4 py-5'}`}
        >
          {collapsed ? (
            <School className="size-6 text-primary-foreground" aria-hidden />
          ) : (
            <span className="text-lg font-semibold text-primary-foreground">{t('app.name')}</span>
          )}
          <button
            type="button"
            className="rounded-md p-2 text-primary-foreground transition-colors hover:bg-primary-foreground/10"
            onClick={() => setCollapsed((value) => !value)}
            aria-expanded={!collapsed}
            title={collapsed ? t('roster.nav.expand') : t('roster.nav.collapse')}
            aria-label={collapsed ? t('roster.nav.expand') : t('roster.nav.collapse')}
          >
            {collapsed ? <PanelLeft className="size-5" /> : <PanelLeftClose className="size-5" />}
          </button>
        </div>

        <nav className="flex flex-1 flex-col gap-6 overflow-y-auto px-2 py-4" aria-label={t('app.name')}>
          {NAV_GROUPS.map((group, groupIndex) => (
            <div key={group.groupKey}>
              {collapsed && groupIndex > 0 ? (
                <div className="mb-2 border-t border-primary-foreground/15" aria-hidden />
              ) : null}
              {!collapsed ? (
                <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wide text-primary-foreground/60">
                  {t(group.groupKey)}
                </p>
              ) : null}
              <div className="flex flex-col gap-1">
                {group.items.map((item) => (
                  <NavItemLink
                    key={item.to}
                    item={item}
                    collapsed={collapsed}
                    label={t(item.key)}
                  />
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="mt-auto border-t border-primary-foreground/15 px-2 py-4">
          <div className={`flex ${collapsed ? 'flex-col items-center gap-2' : 'gap-2'}`}>
            <button
              type="button"
              className={sidebarActionClass(i18n.language === 'en', collapsed)}
              onClick={() => setLocale('en')}
              aria-label={t('locale.en')}
            >
              EN
            </button>
            <button
              type="button"
              className={sidebarActionClass(i18n.language === 'ml', collapsed)}
              onClick={() => setLocale('ml')}
              aria-label={t('locale.ml')}
            >
              ML
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader
          user={user}
          onLogout={onLogout}
          onProfile={() => navigate('/admin/profile')}
          onSettings={() => navigate('/admin/settings')}
        />
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
