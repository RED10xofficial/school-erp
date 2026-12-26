import { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  BookOpen,
  Bot,
  Bus,
  CalendarCheck,
  CalendarDays,
  CalendarSync,
  ClipboardList,
  DoorOpen,
  TriangleAlert,
  FileBadge,
  FileSpreadsheet,
  FileUp,
  FolderOpen,
  GraduationCap,
  Handshake,
  HeartPulse,
  LayoutDashboard,
  Megaphone,
  PanelLeft,
  PanelLeftClose,
  School,
  ShieldCheck,
  MessageSquareWarning,
  Siren,
  Sparkles,
  Table2,
  UserRoundCheck,
  Users,
  Wallet,
  WandSparkles,
  X,
} from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { MeUser } from '../lib/auth-api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { AppHeader } from './AppHeader';
import { BusAlertBar } from './BusAlertBar';
import { RouteTransition } from './RouteTransition';
import { setLocale } from '../i18n';

const SIDEBAR_STORAGE_KEY = 'classsync:admin-sidebar:v1';

type NavItem = { to: string; end?: boolean; key: string; icon: LucideIcon };

const NAV_GROUPS: Array<{ groupKey: string; items: NavItem[] }> = [
  {
    groupKey: 'roster.nav.group.overview',
    items: [
      { to: '/', end: true, key: 'roster.nav.dashboard', icon: LayoutDashboard },
      { to: '/admin/emergency', key: 'roster.nav.emergency', icon: Siren },
      { to: '/admin/safety', key: 'roster.nav.safety', icon: MessageSquareWarning },
      { to: '/admin/copilot', key: 'roster.nav.copilot', icon: WandSparkles },
    ],
  },
  {
    groupKey: 'roster.nav.group.people',
    items: [
      { to: '/admin/students', key: 'roster.nav.students', icon: GraduationCap },
      { to: '/admin/contacts', key: 'roster.nav.contacts', icon: Users },
      { to: '/admin/certificates', key: 'roster.nav.certificates', icon: FileBadge },
      { to: '/admin/documents', key: 'admin.documents.title', icon: FolderOpen },
      { to: '/admin/import', key: 'roster.nav.import', icon: FileUp },
      { to: '/admin/privacy', key: 'roster.nav.privacy', icon: ShieldCheck },
    ],
  },
  {
    groupKey: 'roster.nav.group.academics',
    items: [
      { to: '/admin/classes', key: 'roster.nav.classes', icon: School },
      { to: '/admin/school-year', key: 'roster.nav.schoolYear', icon: CalendarSync },
      { to: '/admin/subjects', key: 'roster.nav.subjects', icon: BookOpen },
      { to: '/admin/timetable', key: 'roster.nav.timetable', icon: Table2 },
      { to: '/admin/meetings', key: 'roster.nav.meetings', icon: Handshake },
      { to: '/admin/exams', key: 'roster.nav.exams', icon: FileSpreadsheet },
      { to: '/admin/attendance', key: 'roster.nav.attendance', icon: CalendarCheck },
      { to: '/admin/low-attendance', key: 'roster.nav.lowAttendance', icon: TriangleAlert },
      { to: '/admin/leave', key: 'roster.nav.leave', icon: ClipboardList },
      { to: '/admin/staff-leave', key: 'roster.nav.staffLeave', icon: UserRoundCheck },
      { to: '/admin/pickups', key: 'roster.nav.pickups', icon: DoorOpen },
      { to: '/admin/health', key: 'roster.nav.health', icon: HeartPulse },
      { to: '/admin/calendar', key: 'roster.nav.calendar', icon: CalendarDays },
      { to: '/admin/announcements', key: 'roster.nav.announcements', icon: Megaphone },
      { to: '/admin/services', key: 'roster.nav.services', icon: Sparkles },
      { to: '/admin/ai', key: 'roster.nav.ai', icon: Bot },
    ],
  },
  {
    groupKey: 'roster.nav.group.finance',
    items: [{ to: '/admin/fees', key: 'roster.nav.fees', icon: Wallet }],
  },
  {
    groupKey: 'roster.nav.group.transport',
    items: [{ to: '/admin/bus', key: 'roster.nav.bus', icon: Bus }],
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
  return cn(
    'flex min-h-touch items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors duration-fast ease-out-quart',
    collapsed && 'lg:justify-center lg:gap-0 lg:px-2',
    isActive
      ? 'bg-primary-foreground/12 font-medium text-primary-foreground'
      : 'text-primary-foreground/80 hover:bg-primary-foreground/10 hover:text-primary-foreground',
  );
}

function sidebarActionClass(active: boolean, collapsed: boolean) {
  return cn(
    'inline-flex min-h-touch items-center justify-center rounded-md px-3 text-sm font-medium transition-colors duration-fast ease-out-quart',
    collapsed ? 'lg:size-10 lg:px-0' : 'flex-1',
    active
      ? 'bg-primary-foreground text-primary'
      : 'border border-primary-foreground/30 text-primary-foreground hover:bg-primary-foreground/10',
  );
}

function NavItemLink({
  item,
  collapsed,
  label,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  label: string;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      title={collapsed ? label : undefined}
      onClick={onNavigate}
      className={({ isActive }) => navLinkClass(isActive, collapsed)}
    >
      <Icon className="size-5 shrink-0" aria-hidden />
      <span className={cn(collapsed && 'lg:hidden')}>{label}</span>
      {collapsed ? <span className="hidden lg:sr-only">{label}</span> : null}
    </NavLink>
  );
}

export function AppShell({ children, user, onLogout }: AppShellProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(readCollapsedPreference);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0');
    } catch {
      /* ponytail: private browsing — preference not persisted */
    }
  }, [collapsed]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileNavOpen]);

  useEffect(() => {
    if (!mobileNavOpen) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setMobileNavOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen]);

  const closeMobileNav = () => setMobileNavOpen(false);
  const sidebarExpanded = !collapsed;

  return (
    <div className="flex h-dvh max-h-dvh overflow-hidden bg-surface">
      {mobileNavOpen ? (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-scrim lg:hidden"
          aria-label={t('roster.nav.closeMenu')}
          onClick={closeMobileNav}
        />
      ) : null}

      <aside
        className={cn(
          'flex shrink-0 flex-col bg-primary motion-sidebar min-h-0',
          'fixed inset-y-0 left-0 z-40 w-60 max-w-64',
          'lg:static lg:z-auto lg:h-full lg:max-h-dvh lg:min-h-0 lg:max-w-none lg:translate-x-0 lg:shadow-none lg:transition-[width]',
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
          collapsed ? 'lg:w-16' : 'lg:w-60',
        )}
        aria-expanded={sidebarExpanded}
      >
        <div
          className={cn(
            'flex items-center justify-between border-b border-primary-foreground/15 px-4 py-5',
            collapsed && 'lg:flex-col lg:items-center lg:gap-2 lg:px-2 lg:py-4',
          )}
        >
          <span className={cn('text-lg font-semibold text-primary-foreground', collapsed && 'lg:hidden')}>
            {t('app.name')}
          </span>
          <School
            className={cn('hidden size-6 text-primary-foreground', collapsed && 'lg:block')}
            aria-hidden
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground lg:hidden"
            onClick={closeMobileNav}
            aria-label={t('roster.nav.closeMenu')}
          >
            <X className="size-5" aria-hidden />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="hidden text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground lg:inline-flex"
            onClick={() => setCollapsed((value) => !value)}
            aria-expanded={sidebarExpanded}
            title={collapsed ? t('roster.nav.expand') : t('roster.nav.collapse')}
            aria-label={collapsed ? t('roster.nav.expand') : t('roster.nav.collapse')}
          >
            {collapsed ? <PanelLeft className="size-5" /> : <PanelLeftClose className="size-5" />}
          </Button>
        </div>

        <nav className="flex flex-1 flex-col gap-6 overflow-y-auto px-2 py-4" aria-label={t('app.name')}>
          {NAV_GROUPS.map((group, groupIndex) => (
            <div key={group.groupKey}>
              {collapsed && groupIndex > 0 ? (
                <div className="mb-2 hidden border-t border-primary-foreground/15 lg:block" aria-hidden />
              ) : null}
              <p
                className={cn(
                  'px-3 pb-2 text-xs font-medium text-primary-foreground/65',
                  collapsed && 'lg:hidden',
                )}
              >
                {t(group.groupKey)}
              </p>
              <div className="flex flex-col gap-1">
                {group.items.map((item) => (
                  <NavItemLink
                    key={item.to}
                    item={item}
                    collapsed={collapsed}
                    label={t(item.key)}
                    onNavigate={closeMobileNav}
                  />
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="mt-auto border-t border-primary-foreground/15 px-2 py-4">
          <div className={cn('flex gap-2', collapsed && 'lg:flex-col lg:items-center')}>
            <Button
              type="button"
              variant="ghost"
              size="default"
              className={sidebarActionClass(i18n.language === 'en', collapsed)}
              onClick={() => setLocale('en')}
              aria-label={t('locale.en')}
            >
              EN
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="default"
              className={sidebarActionClass(i18n.language === 'ml', collapsed)}
              onClick={() => setLocale('ml')}
              aria-label={t('locale.ml')}
            >
              ML
            </Button>
          </div>
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:border focus:border-border focus:bg-surface-elevated focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-text"
        >
          {t('common.skipToContent')}
        </a>
        <AppHeader
          user={user}
          onLogout={onLogout}
          onProfile={() => navigate('/admin/profile')}
          onSettings={() => navigate('/admin/settings')}
          onOpenNav={() => setMobileNavOpen(true)}
        />
        <BusAlertBar />
        <main
          id="main-content"
          className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain p-4 pb-safe-main sm:p-6"
        >
          <RouteTransition>{children}</RouteTransition>
        </main>
      </div>
    </div>
  );
}
