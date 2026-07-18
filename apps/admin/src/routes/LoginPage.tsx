import { FormEvent, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '../components/AuthLayout';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { PasswordInput } from '../components/PasswordInput';
import { useValidatedForm } from '../hooks/useValidatedForm';
import { login, type MeUser } from '../lib/auth-api';

type LoginPageProps = {
  onSuccess: (user: MeUser) => void | Promise<void>;
};

export function LoginPage({ onSuccess }: LoginPageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const validation = useValidatedForm();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  function validateClient() {
    const errors: Record<string, string> = {};
    if (!identifier.trim()) {
      errors.identifier = t('auth.validation.identifierRequired');
    }
    if (!password) {
      errors.password = t('auth.validation.passwordRequired');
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
      const result = await login(identifier.trim(), password);
      if (!result.ok) {
        const code = result.body.error?.code;
        const message =
          code === 'WRONG_CLIENT'
            ? t('auth.error.useMobileApp')
            : result.status === 401 || result.status === 403
              ? t('auth.error.invalidCredentials')
              : (result.body.error?.message ?? t('auth.error.generic'));
        validation.setFormError(message, ['identifier', 'password']);
        return;
      }
      await onSuccess(result.body.user);
      navigate('/', { replace: true });
    } catch {
      validation.setFormError(t('auth.error.generic'), ['identifier', 'password']);
    } finally {
      setLoading(false);
    }
  }

  function onFieldChange(field: 'identifier' | 'password', value: string) {
    if (field === 'identifier') setIdentifier(value);
    else setPassword(value);
    if (validation.isInvalid(field)) validation.clearField(field);
    if (validation.formError) validation.clearFormError();
  }

  return (
    <AuthLayout title={t('auth.login.title')}>
      {/* AC 1–2, 5: login form */}
      <form className="flex w-full min-w-0 flex-col gap-4" onSubmit={handleSubmit} noValidate>
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <Input
          label={t('auth.login.identifier')}
          name="identifier"
          type="text"
          autoComplete="username"
          placeholder={t('auth.login.identifierPlaceholder')}
          value={identifier}
          error={validation.fieldError('identifier')}
          highlighted={validation.isHighlighted('identifier')}
          shakeKey={validation.shakeKey('identifier')}
          onChange={(e) => onFieldChange('identifier', e.target.value)}
        />
        <PasswordInput
          label={t('auth.login.password')}
          name="password"
          autoComplete="current-password"
          placeholder={t('auth.login.passwordPlaceholder')}
          value={password}
          error={validation.fieldError('password')}
          highlighted={validation.isHighlighted('password')}
          shakeKey={validation.shakeKey('password')}
          onChange={(e) => onFieldChange('password', e.target.value)}
        />
        <Button type="submit" className="w-full" disabled={loading}>
          {t('auth.login.submit')}
        </Button>
        <Link to="/forgot-password" className="text-center text-sm text-primary">
          {t('auth.login.forgot')}
        </Link>
      </form>
    </AuthLayout>
  );
}
