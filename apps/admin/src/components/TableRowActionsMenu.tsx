import type { LucideIcon } from 'lucide-react';
import { MoreHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

export type TableRowAction = {
  id: string;
  label: string;
  icon: LucideIcon;
  onSelect: () => void;
  disabled?: boolean;
  destructive?: boolean;
};

type TableRowActionsMenuProps = {
  actions: TableRowAction[];
  triggerLabel: string;
  triggerTitle?: string;
  align?: 'start' | 'center' | 'end';
};

export function TableRowActionsMenu({
  actions,
  triggerLabel,
  triggerTitle,
  align = 'end',
}: TableRowActionsMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-9 shrink-0"
          title={triggerTitle ?? triggerLabel}
          aria-label={triggerLabel}
        >
          <MoreHorizontal className="size-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align}>
        {actions.map((action) => {
          const Icon = action.icon;
          return (
            <DropdownMenuItem
              key={action.id}
              disabled={action.disabled}
              className={cn(action.destructive && 'text-error focus:bg-error-muted focus:text-error')}
              onSelect={action.onSelect}
            >
              <Icon className="size-4 shrink-0" aria-hidden />
              {action.label}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
