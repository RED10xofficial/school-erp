import { useTranslation } from 'react-i18next';
import type { EmergencyContact } from '../lib/child-health-api';

/** In the order in which they should be called. */
export function EmergencyContacts({ contacts }: { contacts: EmergencyContact[] }) {
  const { t } = useTranslation();
  if (contacts.length === 0) return <span className="text-sm text-muted-foreground">{t('admin.health.contacts.none')}</span>;
  return (
    <ol className="flex flex-col gap-2 text-sm">
      {contacts.map((contact, index) => (
        <li key={index}>
          <span className="text-text">
            {index + 1}. {contact.name} ({contact.relation})
          </span>
          <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} className="block text-primary hover:underline">
            {contact.phone}
          </a>
        </li>
      ))}
    </ol>
  );
}
