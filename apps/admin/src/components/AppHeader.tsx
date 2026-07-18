import { useEffect, useId, useRef, useState } from 'react';
import { ChevronDown, LogOut, Settings, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { MeUser } from '../lib/auth-api';

type AppHeaderProps = {
  user: MeUser;
  onLogout: () => void;
  onProfile?: () => void;
  onSettings?: () => void;
};

function userInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

export function AppHeader({ user, onLogout, onProfile, onSettings }: AppHeaderProps) {
  const { t } = useTranslation();
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function menuItemClass(destructive = false) {
    return [
      'flex w-full items-center gap-3 px-4 py-2 text-left text-sm transition-colors',
      destructive
        ? 'text-error hover:bg-error-muted'
        : 'text-text hover:bg-muted',
    ].join(' ');
  }

  return (
    <header className="flex h-16 shrink-0 items-center justify-end border-b border-border bg-surface-elevated px-6">
      <div className="relative" ref={rootRef}>
        <button
          type="button"
          className="flex items-center gap-3 rounded-md px-2 py-1 transition-colors hover:bg-muted"
          aria-expanded={open}
          aria-haspopup="menu"
          aria-controls={menuId}
          onClick={() => setOpen((value) => !value)}
        >
          <span
            className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-muted text-sm font-semibold text-primary"
            aria-hidden
          >
            {userInitials(user.display_name)}
          </span>
          <span className="hidden min-w-0 text-left sm:block">
            <span className="block truncate text-sm font-semibold text-text">{user.display_name}</span>
            <span className="block truncate text-xs text-muted-foreground">{user.email}</span>
          </span>
          <ChevronDown
            className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden
          />
        </button>

        {open ? (
          <div
            id={menuId}
            role="menu"
            className="absolute right-0 z-20 mt-2 min-w-48 overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface-elevated py-1 shadow-sm"
          >
            <button
              type="button"
              role="menuitem"
              className={menuItemClass()}
              onClick={() => {
                setOpen(false);
                onProfile?.();
              }}
            >
              <User className="size-4 shrink-0" aria-hidden />
              {t('shell.menu.profile')}
            </button>
            <button
              type="button"
              role="menuitem"
              className={menuItemClass()}
              onClick={() => {
                setOpen(false);
                onSettings?.();
              }}
            >
              <Settings className="size-4 shrink-0" aria-hidden />
              {t('shell.menu.settings')}
            </button>
            <div className="my-1 border-t border-border" role="separator" />
            <button
              type="button"
              role="menuitem"
              className={menuItemClass(true)}
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
            >
              <LogOut className="size-4 shrink-0" aria-hidden />
              {t('auth.logout')}
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
}
