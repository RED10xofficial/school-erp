type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost';
};

export function Button({ variant = 'primary', className = '', ...props }: ButtonProps) {
  const base =
    'inline-flex min-h-[var(--spacing-touch)] items-center justify-center rounded-md px-4 text-sm font-medium';
  const variants = {
    primary: 'bg-primary text-primary-foreground',
    secondary: 'bg-secondary text-secondary-foreground',
    ghost: 'bg-transparent text-text border border-border',
  };
  return <button type="button" className={`${base} ${variants[variant]} ${className}`} {...props} />;
}
