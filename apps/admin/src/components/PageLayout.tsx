import { Button } from './Button';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { SortDirection } from '@/lib/table-sort';

type PageLayoutProps = {
  children: React.ReactNode;
};

export function PageLayout({ children }: PageLayoutProps) {
  return <div className="flex w-full max-w-none flex-col gap-6">{children}</div>;
}

type PageHeaderProps = {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
};

export function PageHeader({ title, subtitle, action }: PageHeaderProps) {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-balance text-xl font-semibold text-text">{title}</h1>
        {subtitle ? (
          <p className="text-pretty text-sm leading-normal text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      {action ? (
        <div className="w-full shrink-0 sm:w-auto [&_button]:w-full sm:[&_button]:w-auto">{action}</div>
      ) : null}
    </header>
  );
}

export function EmptyDataIllustration({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn('size-24 shrink-0 text-muted-foreground', className)}
      aria-hidden
    >
      <rect x="16" y="24" width="88" height="64" rx="8" className="stroke-current opacity-25" strokeWidth="2" />
      <path d="M28 24V18C28 14.6863 30.6863 12 34 12H86C89.3137 12 92 14.6863 92 18V24" className="stroke-current opacity-25" strokeWidth="2" />
      <path d="M34 52H86M34 64H72M34 76H58" className="stroke-current opacity-20" strokeWidth="2" strokeLinecap="round" />
      <circle cx="84" cy="76" r="12" className="fill-primary-muted stroke-current opacity-40" strokeWidth="2" />
      <path d="M84 70V82M78 76H90" className="stroke-current opacity-50" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

type TableEmptyRowProps = {
  colSpan: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function TableEmptyRow({ colSpan, message, actionLabel, onAction }: TableEmptyRowProps) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-16">
        <div className="flex flex-col items-center justify-center gap-4 text-center">
          <EmptyDataIllustration />
          <p className="text-sm text-muted-foreground">{message}</p>
          {actionLabel && onAction ? <Button onClick={onAction}>{actionLabel}</Button> : null}
        </div>
      </td>
    </tr>
  );
}

function skeletonWidthForColumn(columnIndex: number, columnCount: number) {
  if (columnCount === 1) return 'w-2/5';
  if (columnIndex === 0) return 'w-3/5';
  if (columnIndex === columnCount - 1) return 'w-20';
  return 'w-2/5';
}

export function TableSkeletonRows({ columns, rows = 6 }: { columns: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, rowIndex) => (
        <tr key={rowIndex}>
          {Array.from({ length: columns }, (_, columnIndex) => (
            <td key={columnIndex} className="px-4 py-3">
              <Skeleton className={cn('h-4', skeletonWidthForColumn(columnIndex, columns))} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function DataTable({
  children,
  footer,
  className,
}: {
  children: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
}) {
  return (
    <PageSurface className={cn('overflow-hidden', className)}>
      <div className="overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch]">
        <table className="min-w-full text-base tabular-nums leading-normal [&_tbody_tr]:border-t [&_tbody_tr]:border-border">
          {children}
        </table>
      </div>
      {footer}
    </PageSurface>
  );
}

type PageEmptyProps = {
  message: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function PageEmpty({ message, actionLabel, onAction }: PageEmptyProps) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-md border border-dashed border-border px-6 py-12 text-center">
      <EmptyDataIllustration />
      <p className="text-sm text-muted-foreground">{message}</p>
      {actionLabel && onAction ? <Button onClick={onAction}>{actionLabel}</Button> : null}
    </div>
  );
}

export function PageSurface({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('rounded-md border border-border bg-surface-elevated', className)}>{children}</div>
  );
}

export function TableHead({ children, className }: { children: React.ReactNode; className?: string }) {
  return <thead className={cn('bg-surface-sunken text-left', className)}>{children}</thead>;
}

export function TableHeadCell({ children, className, ...props }: React.ComponentProps<'th'>) {
  return (
    <th scope="col" className={cn('px-4 py-3 text-sm font-medium text-text', className)} {...props}>
      {children}
    </th>
  );
}

type SortableTableHeadCellProps = {
  label: string;
  sortKey: string;
  activeSortKey: string;
  sortDirection: SortDirection;
  onSort: (key: string) => void;
  className?: string;
};

export function SortableTableHeadCell({
  label,
  sortKey,
  activeSortKey,
  sortDirection,
  onSort,
  className,
}: SortableTableHeadCellProps) {
  return (
    <th
      scope="col"
      aria-sort={
        activeSortKey === sortKey
          ? sortDirection === 'asc'
            ? 'ascending'
            : 'descending'
          : 'none'
      }
      className={cn('px-4 py-3 text-sm font-medium text-text', className)}
    >
      <TableSortButton
        label={label}
        sortKey={sortKey}
        activeSortKey={activeSortKey}
        sortDirection={sortDirection}
        onSort={onSort}
      />
    </th>
  );
}

type TableSortButtonProps = {
  label: string;
  sortKey: string;
  activeSortKey: string;
  sortDirection: SortDirection;
  onSort: (key: string) => void;
};

function TableSortButton({
  label,
  sortKey,
  activeSortKey,
  sortDirection,
  onSort,
}: TableSortButtonProps) {
  const isActive = activeSortKey === sortKey;
  const SortIcon = !isActive ? ArrowUpDown : sortDirection === 'asc' ? ArrowUp : ArrowDown;

  return (
    <button
      type="button"
      onClick={() => onSort(sortKey)}
      className="inline-flex max-w-full items-center gap-1.5 rounded-sm text-left hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span>{label}</span>
      <SortIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </button>
  );
}

type TableSortControlsProps = {
  label: string;
  options: { key: string; label: string }[];
  sortKey: string;
  sortDirection: SortDirection;
  onSort: (key: string) => void;
};

export function TableSortControls({
  label,
  options,
  sortKey,
  sortDirection,
  onSort,
}: TableSortControlsProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground">{label}</span>
      {options.map((option) => (
        <TableSortButton
          key={option.key}
          label={option.label}
          sortKey={option.key}
          activeSortKey={sortKey}
          sortDirection={sortDirection}
          onSort={onSort}
        />
      ))}
    </div>
  );
}
