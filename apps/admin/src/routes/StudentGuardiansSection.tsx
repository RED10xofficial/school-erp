import { FormEvent, useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect, FieldSelectItem } from '../components/FieldSelect';
import { DataTable, PageSurface, TableHead, TableHeadCell } from '../components/PageLayout';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { useValidatedForm } from '../hooks/useValidatedForm';
import {
  apiErrorMessage,
  rosterApi,
  type GuardianFlags,
  type LinkedContact,
  type StudentGuardian,
} from '../lib/roster-api';

type FlagKey = keyof GuardianFlags;
const FLAG_KEYS: FlagKey[] = ['is_fee_payer', 'can_pickup', 'is_restricted'];

/** A restricted guardian can't pay or pick up, and the primary guardian can't be restricted. */
function flagDisabled(guardian: Pick<StudentGuardian, 'is_primary_guardian' | 'is_restricted'>, key: FlagKey) {
  if (key === 'is_restricted') return guardian.is_primary_guardian;
  return guardian.is_restricted;
}

type StudentGuardiansSectionProps = {
  studentId: string;
  guardians: StudentGuardian[];
  onChanged: () => Promise<void>;
};

export function StudentGuardiansSection({ studentId, guardians, onChanged }: StudentGuardiansSectionProps) {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const [busyLinkId, setBusyLinkId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  async function toggle(guardian: StudentGuardian, key: FlagKey) {
    const next = !guardian[key];
    if (key === 'is_restricted' && next && !window.confirm(t('admin.guardians.confirmRestrict'))) return;
    setError(null);
    setBusyLinkId(guardian.link_id);
    const res = await rosterApi.updateGuardianFlags(guardian.link_id, { [key]: next });
    if (!res.ok) setError(apiErrorMessage(res.body, t('roster.error.action')));
    await onChanged();
    setBusyLinkId(null);
  }

  async function remove(guardian: StudentGuardian) {
    if (!window.confirm(t('admin.guardians.confirmRemove', { name: guardian.display_name }))) return;
    setError(null);
    setBusyLinkId(guardian.link_id);
    const res = await rosterApi.removeGuardian(guardian.link_id);
    if (!res.ok) setError(apiErrorMessage(res.body, t('roster.error.action')));
    await onChanged();
    setBusyLinkId(null);
  }

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-text text-balance">{t('admin.guardians.title')}</h2>
        <Button variant="ghost" size="sm" type="button" onClick={() => setAddOpen(true)}>
          <UserPlus className="size-4" aria-hidden />
          {t('admin.guardians.add')}
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">{t('admin.guardians.hint')}</p>
      {error ? <ErrorState message={error} /> : null}
      <PageSurface className="overflow-x-auto">
        <DataTable className="border-0 shadow-none">
          <TableHead>
            <tr>
              <TableHeadCell>{t('admin.guardians.col.guardian')}</TableHeadCell>
              {FLAG_KEYS.map((key) => (
                <TableHeadCell key={key}>{t(`admin.guardians.flag.${key}`)}</TableHeadCell>
              ))}
              <TableHeadCell>
                <span className="sr-only">{t('admin.guardians.col.actions')}</span>
              </TableHeadCell>
            </tr>
          </TableHead>
          <tbody>
            {guardians.map((g) => (
              <tr key={g.link_id} aria-busy={busyLinkId === g.link_id}>
                <td className="px-4 py-3 align-top">
                  <span className="flex flex-wrap items-center gap-2 text-text">
                    {g.display_name}
                    {g.is_primary_guardian ? (
                      <Badge tone="success">{t('admin.guardians.badge.primary')}</Badge>
                    ) : null}
                    {g.is_restricted ? <Badge tone="blocked">{t('admin.guardians.badge.restricted')}</Badge> : null}
                  </span>
                  <span className="block text-sm text-muted-foreground">{g.email}</span>
                  {g.phone ? <span className="block text-sm text-muted-foreground">{g.phone}</span> : null}
                </td>
                {FLAG_KEYS.map((key) => (
                  <td key={key} className="px-4 py-3 align-top">
                    <input
                      type="checkbox"
                      className="size-4 rounded border-border"
                      checked={g[key]}
                      disabled={busyLinkId != null || flagDisabled(g, key)}
                      aria-label={t(`admin.guardians.flagFor.${key}`, { name: g.display_name })}
                      onChange={() => void toggle(g, key)}
                    />
                  </td>
                ))}
                <td className="px-4 py-3 text-right align-top">
                  {g.is_primary_guardian ? null : (
                    <Button
                      variant="ghost"
                      size="sm"
                      type="button"
                      disabled={busyLinkId != null}
                      onClick={() => void remove(g)}
                    >
                      {t('admin.guardians.remove')}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </PageSurface>

      {addOpen ? (
        <AddGuardianPanel
          studentId={studentId}
          existingContactIds={guardians.map((g) => g.linked_contact_id)}
          onClose={() => setAddOpen(false)}
          onDone={async () => {
            setAddOpen(false);
            await onChanged();
          }}
        />
      ) : null}
    </section>
  );
}

type AddGuardianPanelProps = {
  studentId: string;
  existingContactIds: string[];
  onClose: () => void;
  onDone: () => Promise<void>;
};

function AddGuardianPanel({ studentId, existingContactIds, onClose, onDone }: AddGuardianPanelProps) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [contacts, setContacts] = useState<LinkedContact[]>([]);
  const [contactId, setContactId] = useState('');
  const [flags, setFlags] = useState<GuardianFlags>({
    is_fee_payer: false,
    can_pickup: false,
    is_restricted: false,
  });

  const existingKey = existingContactIds.join(',');
  useEffect(() => {
    const existing = new Set(existingKey.split(','));
    void rosterApi.listLinkedContacts().then((res) => {
      if (res.ok) setContacts(res.body.items.filter((c) => c.status === 'active' && !existing.has(c.id)));
    });
  }, [existingKey]);

  function setFlag(key: FlagKey, value: boolean) {
    setFlags((prev) => {
      const next = { ...prev, [key]: value };
      if (next.is_restricted) {
        next.is_fee_payer = false;
        next.can_pickup = false;
      }
      return next;
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    if (
      !validation.validateFields([
        { key: 'contactId', value: contactId, message: t('form.validation.required') },
      ])
    ) {
      return;
    }
    const res = await rosterApi.addGuardian({ student_id: studentId, linked_contact_id: contactId, ...flags });
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('roster.error.action')));
      return;
    }
    await onDone();
  }

  return (
    <SidePanel
      title={t('admin.guardians.add')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="student-add-guardian-form">
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form
        id="student-add-guardian-form"
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(e) => void onSubmit(e)}
      >
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <p className="text-sm text-muted-foreground">{t('admin.guardians.addHint')}</p>
        <FieldSelect
          label={t('roster.students.contact')}
          value={contactId}
          onChange={(v) => {
            setContactId(v);
            if (validation.isInvalid('contactId')) validation.clearField('contactId');
            if (validation.formError) validation.clearFormError();
          }}
          error={validation.fieldError('contactId')}
          highlighted={validation.isHighlighted('contactId')}
          shakeKey={validation.shakeKey('contactId')}
        >
          {contacts.map((c) => (
            <FieldSelectItem key={c.id} value={c.id}>
              {c.display_name}
            </FieldSelectItem>
          ))}
        </FieldSelect>
        <fieldset className="grid gap-2 rounded-md border border-border px-3 py-3">
          <legend className="px-1 text-sm text-muted-foreground">{t('admin.guardians.flagsLegend')}</legend>
          {FLAG_KEYS.map((key) => (
            <label key={key} className="flex items-center gap-2 text-sm text-text">
              <input
                type="checkbox"
                className="size-4 rounded border-border"
                checked={flags[key]}
                disabled={flagDisabled({ is_primary_guardian: false, is_restricted: flags.is_restricted }, key)}
                onChange={(e) => setFlag(key, e.target.checked)}
              />
              {t(`admin.guardians.flag.${key}`)}
            </label>
          ))}
        </fieldset>
      </form>
    </SidePanel>
  );
}
