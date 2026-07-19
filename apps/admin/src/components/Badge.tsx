type BadgeProps = {
  children: React.ReactNode;
  tone?: 'default' | 'success' | 'warning' | 'error' | 'blocked' | 'muted';
};

export function Badge({ children, tone = 'default' }: BadgeProps) {
  const tones = {
    default: 'bg-secondary text-secondary-foreground',
    success: 'bg-success-muted text-success',
    warning: 'bg-warning-muted text-warning',
    error: 'bg-error-muted text-error',
    blocked: 'bg-blocked-muted text-blocked',
    muted: 'bg-muted text-muted-foreground',
  };
  return (
    <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}
