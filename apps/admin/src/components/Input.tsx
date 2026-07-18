type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  hint?: string;
  error?: string | null;
  highlighted?: boolean;
  shakeKey?: number;
};

export function Input({
  label,
  hint,
  error = null,
  highlighted = false,
  shakeKey = 0,
  id,
  className = '',
  ...props
}: InputProps) {
  const inputId = id ?? label.replace(/\s+/g, '-').toLowerCase();
  const invalid = Boolean(error) || highlighted;
  const describedBy =
    [hint ? `${inputId}-hint` : null, error ? `${inputId}-error` : null].filter(Boolean).join(' ') ||
    undefined;

  return (
    <div key={shakeKey} className={`flex w-full min-w-0 flex-col gap-2 ${shakeKey > 0 ? 'field-shake' : ''}`}>
      <label htmlFor={inputId} className="text-sm font-medium text-text">
        {label}
      </label>
      <input
        id={inputId}
        className={`w-full min-w-0 min-h-[var(--spacing-touch)] rounded-md border-2 bg-surface-elevated px-3 text-base text-text placeholder:text-muted-foreground ${
          invalid ? 'border-error' : 'border-border'
        } ${className}`}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        {...props}
      />
      {error ? (
        <p id={`${inputId}-error`} className="text-sm text-error" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p id={`${inputId}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
