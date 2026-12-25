import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { StudentSearchField } from '../components/StudentSearchField';
import {
  CERTIFICATE_TYPES,
  certificatesApi,
  DATE_FIELDS,
  saveError,
  type CertificateDraft,
  type CertificateRow,
  type CertificateType,
} from '../lib/certificates-api';
import { formatInr } from '../lib/fees-api';
import { rosterApi, type StudentAdmin } from '../lib/roster-api';

/** F42 — answer a parent's request, or issue a certificate the office was asked for in person. */
export function CertificateIssuePanel({
  request,
  onClose,
  onSaved,
}: {
  request: CertificateRow | null;
  onClose: () => void;
  onSaved: (issuedId?: string) => void;
}) {
  const { t } = useTranslation();
  const [students, setStudents] = useState<StudentAdmin[]>([]);
  const [studentId, setStudentId] = useState(request?.student_id ?? '');
  const [type, setType] = useState<CertificateType>(request?.type ?? 'bonafide');
  const [draft, setDraft] = useState<CertificateDraft | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [leftOut, setLeftOut] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [refusing, setRefusing] = useState(false);
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (request) return;
    void rosterApi.listStudents({ left: true }).then((res) => {
      if (res.ok) setStudents(res.body.items);
      else setError(t('admin.certificates.error.load'));
    });
  }, [request, t]);

  useEffect(() => {
    setDraft(null);
    setChecked(false);
    if (!studentId) return;
    let current = true;
    void certificatesApi.draft(studentId, type, request?.fee_year).then((res) => {
      if (!current) return;
      if (!res.ok) return setError(t('admin.certificates.error.load'));
      setError(null);
      setDraft(res.body);
      setLeftOut([]);
      setFields({ ...res.body.fields, ...(request?.purpose ? { purpose: request.purpose } : {}) });
    });
    return () => {
      current = false;
    };
  }, [studentId, type, request, t]);

  /** Only the payments change; what the office already typed stays. */
  async function changeYear(year: string) {
    const res = await certificatesApi.draft(studentId, type, year);
    if (!res.ok) return setError(t('admin.certificates.error.load'));
    setError(null);
    setDraft(res.body);
    setLeftOut([]);
  }

  async function issue() {
    if (!draft) return;
    setChecked(true);
    if (draft.required.some((name) => !fields[name]?.trim())) return setError(t(saveError('MISSING_FIELDS')));
    setSaving(true);
    setError(null);
    const res = await certificatesApi.issue({
      request_id: request?.id ?? null,
      student_id: studentId,
      type,
      fields,
      fee_year: draft.fee_year,
      due_ids: draft.fees.map((f) => f.due_id).filter((id) => !leftOut.includes(id)),
      note: note.trim(),
    });
    setSaving(false);
    if (res.ok) return onSaved(res.body.id);
    setError(t(saveError(res.body.error?.code)));
  }

  async function refuse() {
    if (!request) return;
    setChecked(true);
    if (!note.trim()) return;
    setSaving(true);
    setError(null);
    const res = await certificatesApi.refuse(request.id, note.trim());
    setSaving(false);
    if (res.ok) return onSaved();
    setError(t(saveError(res.body.error?.code)));
  }

  const cannotIssue = type === 'bonafide' && draft?.has_left === true;
  const warnings = draft
    ? [
        ...(cannotIssue ? [t(saveError('HAS_LEFT'))] : []),
        ...(type === 'transfer' && draft.unpaid_paise > 0
          ? [t('admin.certificates.warn.unpaid', { amount: formatInr(draft.unpaid_paise) })]
          : []),
        ...(type === 'transfer' && !draft.has_left ? [t('admin.certificates.warn.stillHere')] : []),
        ...(type === 'transfer' && draft.bus ? [t('admin.certificates.warn.bus')] : []),
        ...(draft.earlier.length > 0
          ? [t('admin.certificates.warn.earlier', { numbers: draft.earlier.join(', ') })]
          : []),
        ...(type === 'fee' && draft.fees.length === 0 ? [t('admin.certificates.warn.noPayments')] : []),
        ...(draft.school_name ? [] : [t('admin.certificates.warn.noSchool')]),
      ]
    : [];

  function switchRefusing(next: boolean) {
    setRefusing(next);
    setChecked(false);
    setError(null);
  }

  return (
    <SidePanel
      title={t(request ? 'admin.certificates.answerTitle' : 'admin.certificates.new')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-3">
          {error ? <ErrorState message={error} /> : null}
          <SidePanelFooter>
            {refusing ? (
              <>
                <Button variant="ghost" onClick={() => switchRefusing(false)}>
                  {t('admin.certificates.back')}
                </Button>
                <Button variant="destructive" disabled={saving} onClick={() => void refuse()}>
                  {t('admin.certificates.refuse')}
                </Button>
              </>
            ) : (
              <>
                {request ? (
                  <Button variant="ghost" onClick={() => switchRefusing(true)}>
                    {t('admin.certificates.refuse')}
                  </Button>
                ) : (
                  <Button variant="ghost" onClick={onClose}>
                    {t('roster.cancel')}
                  </Button>
                )}
                <Button disabled={saving || !draft || cannotIssue} onClick={() => void issue()}>
                  {t('admin.certificates.issue')}
                </Button>
              </>
            )}
          </SidePanelFooter>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        {request ? (
          <div className="flex flex-col gap-1 text-text">
            <p className="font-medium">{t(`certificates.type.${request.type}`)}</p>
            <p>{[request.student_name, request.class_label, request.admission_no].filter(Boolean).join(' · ')}</p>
            <p className="text-sm text-muted-foreground">
              {t('admin.certificates.col.askedBy')}: {request.asked_by}
            </p>
            {request.purpose ? (
              <p className="text-sm text-muted-foreground">
                {t('certificates.field.purpose')}: {request.purpose}
              </p>
            ) : null}
          </div>
        ) : (
          <>
            <FieldSelect
              label={t('admin.certificates.col.certificate')}
              value={type}
              onChange={(value) => setType(value as CertificateType)}
              options={CERTIFICATE_TYPES.map((value) => ({ value, label: t(`certificates.type.${value}`) }))}
            />
            <StudentSearchField
              id="certificate-student"
              label={t('admin.pickups.col.child')}
              hint={t('admin.certificates.studentHint')}
              students={students}
              value={studentId}
              onChange={setStudentId}
            />
          </>
        )}
        {refusing ? (
          <Input
            label={t('admin.certificates.reason')}
            hint={t('admin.certificates.reasonHint')}
            value={note}
            maxLength={200}
            error={checked && !note.trim() ? t('admin.certificates.error.reason') : null}
            onChange={(e) => setNote(e.target.value)}
          />
        ) : draft ? (
          <>
            {warnings.length > 0 ? (
              <ul className="flex flex-col gap-2 rounded-md bg-warning-muted p-3 text-sm text-warning">
                {warnings.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            ) : null}
            <p className="text-sm text-muted-foreground">{t('admin.certificates.checkHint')}</p>
            {Object.keys(draft.fields).map((name) => (
              <Input
                key={name}
                id={`certificate-${name}`}
                type={DATE_FIELDS.includes(name) ? 'date' : 'text'}
                label={t(`certificates.field.${name}`)}
                required={draft.required.includes(name)}
                value={fields[name] ?? ''}
                maxLength={200}
                error={
                  checked && draft.required.includes(name) && !fields[name]?.trim()
                    ? t('admin.certificates.error.field')
                    : null
                }
                onChange={(e) => setFields((prev) => ({ ...prev, [name]: e.target.value }))}
              />
            ))}
            {type === 'fee' ? (
              <>
                <FieldSelect
                  label={t('certificates.feeYear')}
                  value={draft.fee_year ?? ''}
                  onChange={(year) => void changeYear(year)}
                  options={draft.fee_years.map((year) => ({ value: year, label: year }))}
                />
                {draft.fees.length > 0 ? (
                  <fieldset className="flex flex-col gap-1">
                    <legend className="mb-2 text-sm font-medium text-text">{t('admin.certificates.fees')}</legend>
                    {draft.fees.map((fee) => (
                      <label key={fee.due_id} className="flex min-h-9 items-center gap-3 text-sm text-text">
                        <input
                          type="checkbox"
                          className="size-4 shrink-0 accent-primary"
                          checked={!leftOut.includes(fee.due_id)}
                          onChange={(e) =>
                            setLeftOut((prev) =>
                              e.target.checked ? prev.filter((id) => id !== fee.due_id) : [...prev, fee.due_id],
                            )
                          }
                        />
                        <span className="min-w-0 flex-1 break-words">{fee.title}</span>
                        <span className="tabular-nums">{formatInr(fee.paise)}</span>
                      </label>
                    ))}
                  </fieldset>
                ) : null}
              </>
            ) : null}
            <Input
              label={t('admin.certificates.note')}
              hint={t('admin.certificates.noteHint')}
              value={note}
              maxLength={200}
              onChange={(e) => setNote(e.target.value)}
            />
          </>
        ) : null}
      </div>
    </SidePanel>
  );
}
