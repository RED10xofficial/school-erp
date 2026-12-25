import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldLabel } from '../components/FieldLabel';
import type { EmergencyText } from '../lib/emergency-api';

/** The same message in both languages. One may stay empty. */
export function EmergencyTextFields({ text, onChange }: { text: EmergencyText; onChange: (text: EmergencyText) => void }) {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <div className="grid gap-4 md:grid-cols-2">
        {(['en', 'ml'] as const).map((language) => (
          <div key={language} className="flex flex-col gap-2">
            <FieldLabel htmlFor={`${id}-${language}`} label={t(`admin.emergency.text.${language}`)} />
            <textarea
              id={`${id}-${language}`}
              lang={language}
              className="min-h-28 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              value={text[language]}
              onChange={(event) => onChange({ ...text, [language]: event.target.value })}
              maxLength={600}
            />
          </div>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">{t('admin.emergency.text.hint')}</p>
    </div>
  );
}
