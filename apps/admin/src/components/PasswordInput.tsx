import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input as ShadcnInput } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { FieldLabel } from './FieldLabel';

type PasswordInputProps = Omit<React.ComponentProps<typeof ShadcnInput>, 'type'> & {
  label: string;
  hint?: string;
  error?: string | null;
  highlighted?: boolean;
  shakeKey?: number;
};

export function PasswordInput({
  label,
  hint,
  error = null,
  highlighted = false,
  shakeKey = 0,
  id,
  className,
  required,
  ...props
}: PasswordInputProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const inputId = id ?? label.replace(/\s+/g, '-').toLowerCase();
  const invalid = Boolean(error) || highlighted;
  const describedBy =
    [hint ? `${inputId}-hint` : null, error ? `${inputId}-error` : null].filter(Boolean).join(' ') ||
    undefined;
  const toggleLabel = visible ? t('auth.password.hide') : t('auth.password.show');

  return (
    <div key={shakeKey} className={cn('flex w-full min-w-0 flex-col gap-2', shakeKey > 0 && 'field-shake')}>
      <FieldLabel htmlFor={inputId} label={label} required={required} />
      <div className="relative w-full min-w-0">
        <ShadcnInput
          id={inputId}
          type={visible ? 'text' : 'password'}
          className={cn('pr-11', invalid && 'border-error', className)}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          required={required}
          {...props}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute inset-y-0 right-0 min-h-0 size-[var(--spacing-touch)] border-0 bg-transparent text-muted-foreground hover:bg-transparent hover:text-text"
          onClick={() => setVisible((v) => !v)}
          title={toggleLabel}
          aria-label={toggleLabel}
          aria-pressed={visible}
        >
          {visible ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
        </Button>
      </div>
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
