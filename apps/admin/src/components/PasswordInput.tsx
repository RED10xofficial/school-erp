import { useState } from 'react';
import { useTranslation } from 'react-i18next';

type PasswordInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> & {
  label: string;
  hint?: string;
  error?: string | null;
  highlighted?: boolean;
  shakeKey?: number;
};

function EyeIcon({ hidden }: { hidden: boolean }) {
  if (hidden) {
    return (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M3 3l18 18M10.58 10.58A2 2 0 0 0 12 15a2 2 0 0 0 1.42-.58M9.88 4.24A10.94 10.94 0 0 1 12 4c5 0 9.27 3.11 11 8-1.02 2.79-2.85 5.08-5.17 6.53M6.11 6.11C4.06 7.55 2.57 9.61 1.73 12c1.73 4.89 6 8 10.27 8 1.55 0 3.03-.35 4.36-.99"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.75" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  );
}

export function PasswordInput({
  label,
  hint,
  error = null,
  highlighted = false,
  shakeKey = 0,
  id,
  className = '',
  ...props
}: PasswordInputProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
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
      <div className="relative w-full min-w-0">
        <input
          id={inputId}
          type={visible ? 'text' : 'password'}
          className={`w-full min-w-0 min-h-[var(--spacing-touch)] rounded-md border-2 bg-surface-elevated py-0 pl-3 pr-11 text-base text-text placeholder:text-muted-foreground ${
            invalid ? 'border-error' : 'border-border'
          } ${className}`}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          {...props}
        />
        <button
          type="button"
          className="absolute inset-y-0 right-0 flex min-w-[var(--spacing-touch)] items-center justify-center text-muted-foreground hover:text-text"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t('auth.password.hide') : t('auth.password.show')}
          aria-pressed={visible}
        >
          <EyeIcon hidden={visible} />
        </button>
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
