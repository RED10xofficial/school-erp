import { Input as ShadcnInput } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { FieldLabel } from './FieldLabel';

type InputProps = React.ComponentProps<typeof ShadcnInput> & {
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
  className,
  required,
  ...props
}: InputProps) {
  const inputId = id ?? label.replace(/\s+/g, '-').toLowerCase();
  const invalid = Boolean(error) || highlighted;
  const describedBy =
    [hint ? `${inputId}-hint` : null, error ? `${inputId}-error` : null].filter(Boolean).join(' ') ||
    undefined;

  return (
    <div key={shakeKey} className={cn('flex w-full min-w-0 flex-col gap-2', shakeKey > 0 && 'field-shake')}>
      <FieldLabel htmlFor={inputId} label={label} required={required} />
      <ShadcnInput
        id={inputId}
        className={cn(invalid && 'border-error', className)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        required={required}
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
