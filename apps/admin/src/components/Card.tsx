type CardProps = { children: React.ReactNode; className?: string };

export function Card({ children, className = '' }: CardProps) {
  return (
    <div
      className={`rounded-card border border-border bg-surface-elevated p-6 ${className}`}
    >
      {children}
    </div>
  );
}
