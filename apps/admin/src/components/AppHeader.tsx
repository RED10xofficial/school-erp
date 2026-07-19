import { useState } from 'react';
import { ChevronDown, LogOut, Menu, Settings, User } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { MeUser } from '../lib/auth-api';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

type AppHeaderProps = {
  user: MeUser;
  onLogout: () => void;
  onProfile?: () => void;
  onSettings?: () => void;
  onOpenNav?: () => void;
};

function userInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

export function AppHeader({ user, onLogout, onProfile, onSettings, onOpenNav }: AppHeaderProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-border bg-surface-elevated px-4 sm:px-6">
      {onOpenNav ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="lg:hidden"
          onClick={onOpenNav}
          aria-label={t('roster.nav.openMenu')}
        >
          <Menu className="size-5" aria-hidden />
        </Button>
      ) : null}
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            className={cn(
              'ml-auto h-auto min-h-[var(--spacing-touch)] gap-3 px-2 py-1 hover:bg-muted',
              !onOpenNav && 'ml-0',
            )}
            aria-label={t('shell.menu.account', { name: user.display_name })}
          >
            <span
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-muted text-sm font-semibold text-primary"
              aria-hidden
            >
              {userInitials(user.display_name)}
            </span>
            <span className="hidden min-w-0 max-w-48 text-left sm:block">
              <span className="block break-words text-sm font-semibold text-text">{user.display_name}</span>
              <span className="block break-words text-xs leading-normal text-muted-foreground">{user.email}</span>
            </span>
            <ChevronDown
              className={cn(
                'size-4 shrink-0 text-muted-foreground transition-transform duration-[var(--duration-fast)] ease-[var(--ease-out-quart)]',
                open && 'rotate-180',
              )}
              aria-hidden
            />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onSelect={() => {
              setOpen(false);
              onProfile?.();
            }}
          >
            <User className="size-4 shrink-0" aria-hidden />
            {t('shell.menu.profile')}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setOpen(false);
              onSettings?.();
            }}
          >
            <Settings className="size-4 shrink-0" aria-hidden />
            {t('shell.menu.settings')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-error focus:bg-error-muted focus:text-error"
            onSelect={() => {
              setOpen(false);
              onLogout();
            }}
          >
            <LogOut className="size-4 shrink-0" aria-hidden />
            {t('auth.logout')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
