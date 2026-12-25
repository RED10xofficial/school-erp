import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { certificatesApi, saveError, type CertificateRow, type PrintLanguage } from '../lib/certificates-api';
import { printHtml } from '../lib/print-html';

/** F42 — one entry of the register: print it, or withdraw it after a mistake. */
export function CertificateDetailPanel({
  row,
  onClose,
  onSaved,
}: {
  row: CertificateRow;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [withdrawing, setWithdrawing] = useState(false);
  const [reason, setReason] = useState('');
  const [noReason, setNoReason] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function print(language: PrintLanguage) {
    setBusy(true);
    setError(null);
    const res = await certificatesApi.page(row.id, language);
    setBusy(false);
    if (res.ok) printHtml(res.body.html);
    else setError(t('admin.certificates.error.print'));
  }

  async function withdraw() {
    setNoReason(!reason.trim());
    if (!reason.trim()) return;
    setBusy(true);
    setError(null);
    const res = await certificatesApi.withdraw(row.id, reason.trim());
    setBusy(false);
    if (res.ok) return onSaved();
    setError(t(saveError(res.body.error?.code)));
  }

  const day = (iso: string) =>
    new Date(iso).toLocaleDateString(i18n.language, { dateStyle: 'medium', timeZone: 'Asia/Kolkata' });
  const details: [label: string, value: string | null][] = [
    [t('admin.pickups.col.child'), [row.student_name, row.class_label, row.admission_no].filter(Boolean).join(' · ')],
    [t('admin.certificates.col.number'), row.number],
    [t('admin.certificates.col.askedBy'), row.asked_by ?? t('admin.certificates.byOffice')],
    [t('certificates.field.purpose'), row.purpose],
    [
      t('admin.staffLeave.status'),
      t(`certificates.status.${row.status}`) + (row.closed_at ? `, ${day(row.closed_at)}` : ''),
    ],
    [t(row.status === 'issued' ? 'admin.certificates.note' : 'admin.certificates.reason'), row.reply],
  ];

  return (
    <SidePanel
      title={t(`certificates.type.${row.type}`)}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3">
          {error ? <ErrorState message={error} /> : null}
          <SidePanelFooter>
            {withdrawing ? (
              <>
                <Button variant="ghost" onClick={() => setWithdrawing(false)}>
                  {t('admin.certificates.back')}
                </Button>
                <Button variant="destructive" disabled={busy} onClick={() => void withdraw()}>
                  {t('admin.certificates.withdraw')}
                </Button>
              </>
            ) : row.status === 'issued' ? (
              <>
                <Button variant="secondary" disabled={busy} onClick={() => void print('ml')}>
                  {t('admin.certificates.printMl')}
                </Button>
                <Button disabled={busy} onClick={() => void print('en')}>
                  {t('admin.certificates.printEn')}
                </Button>
              </>
            ) : (
              <Button variant="ghost" onClick={onClose}>
                {t('common.close')}
              </Button>
            )}
          </SidePanelFooter>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <dl className="flex flex-col gap-3">
          {details.map(([label, value]) =>
            value ? (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="break-words text-text">{value}</dd>
              </div>
            ) : null,
          )}
        </dl>
        {row.status === 'issued' && !withdrawing ? (
          <>
            <p className="text-sm text-muted-foreground">{t('admin.certificates.signHint')}</p>
            <Button variant="ghost" className="self-start text-error" onClick={() => setWithdrawing(true)}>
              {t('admin.certificates.withdraw')}
            </Button>
          </>
        ) : null}
        {withdrawing ? (
          <>
            <p className="rounded-md bg-warning-muted p-3 text-sm text-warning">{t('admin.certificates.withdrawAsk')}</p>
            <Input
              label={t('admin.certificates.reason')}
              hint={t('admin.certificates.reasonHint')}
              value={reason}
              maxLength={200}
              error={noReason ? t('admin.certificates.error.reason') : null}
              onChange={(e) => (setReason(e.target.value), setNoReason(false))}
            />
          </>
        ) : null}
      </div>
    </SidePanel>
  );
}
