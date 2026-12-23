import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { PageSurface } from '../components/PageLayout';
import { useValidatedForm } from '../hooks/useValidatedForm';
import { privacyApi, type PrivacyContact } from '../lib/privacy-api';

/** F28 — who parents can ask about their data. Shown inside the privacy notice in the app. */
export function PrivacyContactForm({ initial }: { initial: PrivacyContact | null }) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [contact, setContact] = useState<PrivacyContact>(initial ?? { name: '', email: '', phone: '' });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    validation.clear();
    setSaved(false);
    const next = { name: contact.name.trim(), email: contact.email.trim(), phone: contact.phone.trim() };
    const valid = validation.validateFields([
      { key: 'name', value: next.name, message: t('admin.privacy.contact.error.name') },
      {
        key: 'phone',
        value: next.phone,
        test: (v) => (v === '' ? next.email !== '' : /^\+?[\d\s-]{6,20}$/.test(v)),
        message: t(next.phone ? 'admin.privacy.contact.error.phone' : 'admin.privacy.contact.error.reach'),
      },
      {
        key: 'email',
        value: next.email,
        test: (v) => v === '' || /^\S+@\S+\.\S+$/.test(v),
        message: t('admin.privacy.contact.error.email'),
      },
    ]);
    if (!valid) return;
    setSaving(true);
    const res = await privacyApi.saveContact(next).catch(() => null);
    setSaving(false);
    if (!res?.ok) {
      validation.setFormError(t('admin.privacy.contact.error.save'));
      return;
    }
    setContact(res.body.contact);
    setSaved(true);
  }

  const field = (key: keyof PrivacyContact, type: string) => (
    <Input
      id={`privacy-${key}`}
      type={type}
      label={t(`admin.privacy.contact.${key}`)}
      value={contact[key]}
      maxLength={key === 'email' ? 120 : key === 'name' ? 80 : 20}
      onChange={(event) => {
        setContact((prev) => ({ ...prev, [key]: event.target.value }));
        setSaved(false);
        validation.clearField(key);
        validation.clearFormError();
      }}
      error={validation.fieldError(key)}
      highlighted={validation.isHighlighted(key)}
      shakeKey={validation.shakeKey(key)}
      required={key === 'name'}
    />
  );

  return (
    <PageSurface className="p-6">
      <form className="flex flex-col gap-4" noValidate onSubmit={(event) => void handleSubmit(event)}>
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-medium text-text">{t('admin.privacy.contact.title')}</h2>
          <p className="text-sm text-muted-foreground">{t('admin.privacy.contact.hint')}</p>
        </div>
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <div className="grid gap-4 md:grid-cols-3">
          {field('name', 'text')}
          {field('phone', 'tel')}
          {field('email', 'email')}
        </div>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={saving}>
            {t('roster.save')}
          </Button>
          <p role="status" className="text-sm text-muted-foreground">
            {saved ? t('admin.privacy.contact.saved') : ''}
          </p>
        </div>
      </form>
    </PageSurface>
  );
}
