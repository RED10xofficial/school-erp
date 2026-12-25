import { useTranslation } from 'react-i18next';
import { formatInr } from '../lib/fees-api';
import type { ErasurePreview } from '../lib/privacy-api';

const DELETES = ['messages', 'leave', 'bus', 'services', 'announcements', 'cases'] as const;
const KEEPS = ['register', 'attendance', 'marks', 'fees', 'certificates', 'consents', 'requests', 'serious'] as const;

/** F31 — what an erasure deletes and keeps, shown before the office decides. */
export function ErasurePreviewSection({ preview }: { preview: ErasurePreview }) {
  const { t } = useTranslation();

  return (
    <>
      <section className="flex flex-col gap-2">
        <h3 className="font-medium">{t('admin.erasure.deletes')}</h3>
        <ul className="list-disc pl-5">
          {DELETES.map((key) => (
            <li key={key}>{t(`admin.erasure.delete.${key}`, { total: preview.deletes[key] })}</li>
          ))}
          <li>{t('admin.erasure.delete.other')}</li>
          {preview.guardians.map((g, index) => (
            <li key={index} className="break-words">
              {t(`admin.erasure.guardian.${g.outcome}`, { name: g.name })}
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-2">
        <h3 className="font-medium">{t('admin.erasure.keeps')}</h3>
        <ul className="list-disc pl-5">
          {KEEPS.map((key) => (
            <li key={key}>{t(`admin.erasure.keep.${key}`)}</li>
          ))}
        </ul>
      </section>
      {preview.outstanding_paise > 0 ? (
        <p className="rounded-md bg-warning-muted p-3 text-warning">
          {t('admin.erasure.unpaid', { amount: formatInr(preview.outstanding_paise) })}
        </p>
      ) : null}
    </>
  );
}
