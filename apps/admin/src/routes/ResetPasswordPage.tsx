import { FormEvent, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '../components/AuthLayout';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { PasswordInput } from '../components/PasswordInput';
import { useValidatedForm } from '../hooks/useValidatedForm';
import { resetPassword } from '../lib/auth-api';

export function ResetPasswordPage() {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [params] = useSearchParams();
  const token = useMemo(() => params.get('token')?.trim() ?? '', [params]);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  function validateClient() {
    const errors: Record<string, string> = {};
    if (!password || password.length < 8) {
      errors.password = t('auth.validation.passwordMin');
    }
    if (!confirm) {
      errors.confirm = t('auth.validation.confirmRequired');
    } else if (password !== confirm) {
      errors.confirm = t('auth.error.mismatch');
    }
    return errors;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    const errors = validateClient();
    if (Object.keys(errors).length > 0) {
      validation.applyFieldErrors(errors);
      return;
    }

    setLoading(true);
    try {
      const result = await resetPassword(token, password);
      if (!result.ok) {
        const message =
          result.status === 422
            ? t('auth.error.resetInvalid')
            : result.body.error?.message ?? t('auth.error.generic');
        validation.setFormError(message, ['password', 'confirm']);
        return;
      }
      setDone(true);
    } catch {
      validation.setFormError(t('auth.error.generic'), ['password', 'confirm']);
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <AuthLayout title={t('auth.reset.title')}>
        <ErrorState message={t('auth.reset.missingToken')} />
        <Link to="/login" className="text-center text-sm text-primary">
          {t('auth.reset.back')}
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title={t('auth.reset.title')}>
      {/* AC 4, 8: reset-password with token */}
      {done ? (
        <p className="text-center text-sm leading-relaxed text-text">{t('auth.reset.success')}</p>
      ) : (
        <form className="flex w-full min-w-0 flex-col gap-4" onSubmit={handleSubmit} noValidate>
          {validation.formError ? <ErrorState message={validation.formError} /> : null}
          <PasswordInput
            label={t('auth.reset.password')}
            name="password"
            autoComplete="new-password"
            placeholder={t('auth.reset.passwordPlaceholder')}
            value={password}
            error={validation.fieldError('password')}
            highlighted={validation.isHighlighted('password')}
            shakeKey={validation.shakeKey('password')}
            onChange={(e) => {
              setPassword(e.target.value);
              if (validation.isInvalid('password')) validation.clearField('password');
              if (validation.formError) validation.clearFormError();
            }}
          />
          <PasswordInput
            label={t('auth.reset.confirm')}
            name="confirm"
            autoComplete="new-password"
            placeholder={t('auth.reset.confirmPlaceholder')}
            value={confirm}
            error={validation.fieldError('confirm')}
            highlighted={validation.isHighlighted('confirm')}
            shakeKey={validation.shakeKey('confirm')}
            onChange={(e) => {
              setConfirm(e.target.value);
              if (validation.isInvalid('confirm')) validation.clearField('confirm');
              if (validation.formError) validation.clearFormError();
            }}
          />
          <Button type="submit" className="w-full" disabled={loading}>
            {t('auth.reset.submit')}
          </Button>
        </form>
      )}
      <Link to="/login" className="text-center text-sm text-primary">
        {t('auth.reset.back')}
      </Link>
    </AuthLayout>
  );
}
