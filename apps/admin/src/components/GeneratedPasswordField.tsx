import { useCallback, useId, useState } from 'react';
import { Check, Copy, Eye, EyeOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button as UiButton } from '@/components/ui/button';
import { Input as ShadcnInput } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { FieldLabel } from './FieldLabel';
import { Button } from './Button';
import { Modal } from './Modal';
import { generateSecurePassword } from '../lib/generate-password';

type GeneratedPasswordFieldProps = {
  label: string;
  value: string;
  onChange: (password: string) => void;
  required?: boolean;
  placeholder?: string;
  error?: string | null;
  highlighted?: boolean;
  shakeKey?: number;
};

export function GeneratedPasswordField({
  label,
  value,
  onChange,
  required,
  placeholder,
  error = null,
  highlighted = false,
  shakeKey = 0,
}: GeneratedPasswordFieldProps) {
  const { t } = useTranslation();
  const inputId = useId();
  const invalid = Boolean(error) || highlighted;
  const [visible, setVisible] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const toggleLabel = visible ? t('auth.password.hide') : t('auth.password.show');

  const openGenerator = useCallback(() => {
    setDraft(generateSecurePassword());
    setCopied(false);
    setModalOpen(true);
  }, []);

  const regenerate = useCallback(() => {
    setDraft(generateSecurePassword());
    setCopied(false);
  }, []);

  const copyDraft = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(draft);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }, [draft]);

  const useDraft = useCallback(() => {
    onChange(draft);
    setModalOpen(false);
  }, [draft, onChange]);

  return (
    <>
      <div key={shakeKey} className={cn('flex flex-col gap-2', shakeKey > 0 && 'field-shake')}>
        <div className="flex w-full min-w-0 flex-col gap-2">
          <FieldLabel htmlFor={inputId} label={label} required={required} />
          <div className="relative w-full min-w-0">
            <ShadcnInput
              id={inputId}
              type={visible ? 'text' : 'password'}
              value={value}
              readOnly
              required={required}
              placeholder={placeholder}
              aria-readonly="true"
              aria-invalid={invalid || undefined}
              aria-describedby={error ? `${inputId}-error` : undefined}
              autoComplete="new-password"
              className={cn('pr-11', invalid && 'border-error')}
            />
            <UiButton
              type="button"
              variant="ghost"
              size="icon"
              disabled={!value}
              className="absolute inset-y-0 right-0 min-h-0 size-[var(--spacing-touch)] border-0 bg-transparent text-muted-foreground hover:bg-transparent hover:text-text disabled:opacity-40"
              onClick={() => setVisible((v) => !v)}
              title={toggleLabel}
              aria-label={toggleLabel}
              aria-pressed={visible}
            >
              {visible ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
            </UiButton>
          </div>
          {error ? (
            <p id={`${inputId}-error`} className="text-sm text-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
        <Button type="button" variant="ghost" onClick={openGenerator}>
          {value ? t('roster.contacts.regeneratePassword') : t('roster.contacts.generatePassword')}
        </Button>
      </div>
      {modalOpen ? (
        <Modal title={t('roster.contacts.passwordModalTitle')} onClose={() => setModalOpen(false)}>
          <div className="flex flex-col gap-4">
            <p className="text-sm text-muted-foreground">{t('roster.contacts.passwordModalHint')}</p>
            <div className="flex min-w-0 items-stretch overflow-hidden rounded-md border border-border bg-muted">
              <code className="min-w-0 flex-1 break-all px-3 py-2 font-mono text-sm text-text">{draft}</code>
              <UiButton
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 rounded-none border-0 border-l border-border bg-transparent text-muted-foreground hover:bg-surface-elevated hover:text-text"
                onClick={() => void copyDraft()}
                title={copied ? t('roster.contacts.passwordCopied') : t('roster.contacts.copyPassword')}
                aria-label={copied ? t('roster.contacts.passwordCopied') : t('roster.contacts.copyPassword')}
              >
                {copied ? <Check className="size-5" aria-hidden /> : <Copy className="size-5" aria-hidden />}
              </UiButton>
            </div>
            <div className="flex items-center justify-between gap-2">
              <Button type="button" variant="ghost" onClick={regenerate}>
                {t('roster.contacts.generateNewPassword')}
              </Button>
              <Button type="button" onClick={useDraft}>
                {t('roster.contacts.usePassword')}
              </Button>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
