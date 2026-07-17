type CardProps = { children: React.ReactNode; className?: string };

export function Card({ children, className = '' }: CardProps) {
  return (
    <div
      className={`rounded-[var(--radius-card)] border border-border bg-surface-elevated p-6 shadow-sm ${className}`}
    >
      {children}
    </div>
  );
}
