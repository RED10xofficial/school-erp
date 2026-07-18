import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '../components/AuthLayout';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { useValidatedForm } from '../hooks/useValidatedForm';
import { forgotPassword } from '../lib/auth-api';

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [identifier, setIdentifier] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    if (!identifier.trim()) {
      validation.applyFieldErrors({
        identifier: t('auth.validation.identifierRequired'),
      });
      return;
    }

    setLoading(true);
    try {
      const result = await forgotPassword(identifier.trim());
      if (!result.ok && result.status !== 202) {
        validation.setFormError(t('auth.error.generic'), ['identifier']);
        return;
      }
      setSent(true);
    } catch {
      validation.setFormError(t('auth.error.generic'), ['identifier']);
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout title={t('auth.forgot.title')}>
      {/* AC 4, 8: forgot-password flow */}
      {sent ? (
        <p className="text-center text-sm leading-relaxed text-text">{t('auth.forgot.success')}</p>
      ) : (
        <form className="flex w-full min-w-0 flex-col gap-4" onSubmit={handleSubmit} noValidate>
          {validation.formError ? <ErrorState message={validation.formError} /> : null}
          <Input
            label={t('auth.forgot.identifier')}
            name="identifier"
            type="text"
            autoComplete="username"
            placeholder={t('auth.forgot.identifierPlaceholder')}
            value={identifier}
            error={validation.fieldError('identifier')}
            highlighted={validation.isHighlighted('identifier')}
            shakeKey={validation.shakeKey('identifier')}
            onChange={(e) => {
              setIdentifier(e.target.value);
              if (validation.isInvalid('identifier')) validation.clearField('identifier');
              if (validation.formError) validation.clearFormError();
            }}
          />
          <Button type="submit" className="w-full" disabled={loading}>
            {t('auth.forgot.submit')}
          </Button>
        </form>
      )}
      <Link to="/login" className="text-center text-sm text-primary">
        {t('auth.forgot.back')}
      </Link>
    </AuthLayout>
  );
}
