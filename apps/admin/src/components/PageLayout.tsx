import { Button } from './Button';

type PageLayoutProps = {
  children: React.ReactNode;
  wide?: boolean;
};

export function PageLayout({ children, wide = false }: PageLayoutProps) {
  return (
    <div className={`mx-auto flex w-full flex-col gap-6 ${wide ? 'max-w-5xl' : 'max-w-4xl'}`}>
      {children}
    </div>
  );
}

type PageHeaderProps = {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
};

export function PageHeader({ title, subtitle, action }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-xl font-semibold text-text">{title}</h1>
        {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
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
      <p className="text-sm text-muted-foreground">{message}</p>
      {actionLabel && onAction ? <Button onClick={onAction}>{actionLabel}</Button> : null}
    </div>
  );
}

export function PageSurface({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-md border border-border bg-surface-elevated ${className}`}>{children}</div>
  );
}
