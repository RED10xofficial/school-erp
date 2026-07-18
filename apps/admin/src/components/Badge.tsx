type BadgeProps = {
  children: React.ReactNode;
  tone?: 'default' | 'warning' | 'muted';
};

export function Badge({ children, tone = 'default' }: BadgeProps) {
  const tones = {
    default: 'bg-secondary text-secondary-foreground',
    warning: 'bg-warning-muted text-warning',
    muted: 'bg-muted text-muted-foreground',
  };
  return (
    <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}
