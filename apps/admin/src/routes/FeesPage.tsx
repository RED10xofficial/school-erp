import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Ban, Banknote, Eye, Megaphone, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { DatePickerField } from '../components/DatePickerField';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect, FieldSelectItem } from '../components/FieldSelect';
import { Input } from '../components/Input';
import {
  DataTable,
  PageHeader,
  PageLayout,
  PageSurface,
  TableEmptyRow,
  TableHead,
  TableHeadCell,
  TableSkeletonRows,
} from '../components/PageLayout';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { StudentSearchField } from '../components/StudentSearchField';
import { TablePagination } from '../components/TablePagination';
import { TableRowActionsMenu } from '../components/TableRowActionsMenu';
import { TableSearch } from '../components/TableSearch';
import { useTablePagination, DEFAULT_TABLE_PAGE_SIZE } from '../hooks/useTablePagination';
import { useValidatedForm } from '../hooks/useValidatedForm';
import type { AnnounceComposePreset } from '../lib/announcements-display';
import type { MeUser } from '../lib/auth-api';
import {
  feesApi,
  formatInr,
  parseRupeesToPaise,
  statusTone,
  type AdminFeeDue,
  type AdminFeeDueDetail,
  type AdminFeesPage,
  type FeeDueStatus,
} from '../lib/fees-api';
import { apiErrorMessage, rosterApi, type ClassWithDivisions, type StudentAdmin } from '../lib/roster-api';
import { matchesTableSearch } from '../lib/table-search';

type FeesPageProps = { user: MeUser; onLogout: () => void };
type StatusFilter = 'unpaid' | 'all' | FeeDueStatus;
type Panel =
  | { kind: 'create' }
  | { kind: 'cash'; due: AdminFeeDue }
  | { kind: 'fine'; due: AdminFeeDue }
  | { kind: 'detail'; due: AdminFeeDue }
  | null;

/** F14 — school fee ledger: dues and fines per student, cash payments, online payments. */
export function FeesPage({ user, onLogout }: FeesPageProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [page, setPage] = useState<AdminFeesPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('unpaid');
  const [panel, setPanel] = useState<Panel>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await feesApi.list();
    setLoading(false);
    if (!res.ok) {
      setError(t('admin.fees.error.load'));
      return;
    }
    setPage(res.body);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = useMemo(() => page?.data ?? [], [page]);
  const filtered = useMemo(
    () =>
      rows
        .filter((row) => {
          if (statusFilter === 'all') return true;
          if (statusFilter === 'unpaid') return row.status === 'open' || row.status === 'partial';
          return row.status === statusFilter;
        })
        .filter((row) => matchesTableSearch(search, row.student_name, row.admission_no, row.title, row.class_label)),
    [rows, search, statusFilter],
  );
  const pagination = useTablePagination(filtered, DEFAULT_TABLE_PAGE_SIZE, search, statusFilter);

  /** F25 — opens the announcement form with "overdue fees" picked; the office edits and publishes. */
  function openFeeReminder() {
    const compose: AnnounceComposePreset = {
      audience: 'fee_overdue',
      title: t('admin.fees.reminder.title'),
      body: t('admin.fees.reminder.body'),
    };
    navigate('/admin/announcements', { state: { compose } });
  }

  async function handleCancel(due: AdminFeeDue) {
    if (!window.confirm(t('admin.fees.confirmCancel', { title: due.title, name: due.student_name }))) return;
    const res = await feesApi.cancel(due.id);
    if (!res.ok) {
      setError(
        res.body.error?.code === 'HAS_PAYMENTS'
          ? t('admin.fees.error.hasPayments')
          : apiErrorMessage(res.body, t('admin.fees.error.save')),
      );
      return;
    }
    await load();
  }

  const closeAndReload = async () => {
    setPanel(null);
    await load();
  };

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('admin.fees.title')}
          subtitle={t('admin.fees.subtitle')}
          action={
            <div className="flex flex-wrap gap-2">
              {filtered.some((due) => due.days_overdue > 0) ? (
                <Button variant="secondary" onClick={openFeeReminder}>
                  <Megaphone className="size-4" aria-hidden />
                  {t('admin.fees.reminder.send')}
                </Button>
              ) : null}
              <Button onClick={() => setPanel({ kind: 'create' })}>
                <Plus className="size-4" aria-hidden />
                {t('admin.fees.add')}
              </Button>
            </div>
          }
        />
        {error ? <ErrorState message={error} onRetry={load} /> : null}

        {page ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <SummaryTile label={t('admin.fees.summary.outstanding')} value={formatInr(page.totals.outstanding_paise)} />
            <SummaryTile label={t('admin.fees.summary.collected')} value={formatInr(page.totals.paid_paise)} />
            <SummaryTile label={t('admin.fees.summary.openDues')} value={String(page.totals.open_count)} />
          </div>
        ) : null}

        {page ? (
          <p
            role="note"
            className="rounded-md border border-warning/40 bg-warning-muted px-4 py-3 text-sm text-warning"
          >
            {page.online_payment.available
              ? t('admin.fees.gateway.dummy')
              : t('admin.fees.gateway.off')}
          </p>
        ) : null}

        {page && page.refunds_pending.length > 0 ? (
          <PageSurface className="border-error/40 px-4 py-3">
            <p className="text-sm font-medium text-error">
              {t('admin.fees.refunds.title', { count: page.refunds_pending.length })}
            </p>
            <ul className="mt-2 space-y-1 text-sm text-text">
              {page.refunds_pending.map((r) => {
                const due = rows.find((d) => d.id === r.due_id);
                return (
                  <li key={r.order_id}>
                    {t('admin.fees.refunds.row', {
                      amount: formatInr(r.refund_paise),
                      name: due?.student_name ?? r.student_id,
                      title: due?.title ?? '',
                      ref: r.payment_ref ?? r.order_id,
                    })}
                  </li>
                );
              })}
            </ul>
          </PageSurface>
        ) : null}

        {!loading ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <TableSearch
                value={search}
                onChange={setSearch}
                label={t('roster.table.searchLabel')}
                placeholder={t('admin.fees.searchPlaceholder')}
              />
            </div>
            <FieldSelect
              label={t('admin.fees.filter.status')}
              value={statusFilter}
              onChange={(value) => setStatusFilter(value as StatusFilter)}
              required={false}
              className="sm:w-52"
            >
              <FieldSelectItem value="unpaid">{t('admin.fees.filter.unpaid')}</FieldSelectItem>
              <FieldSelectItem value="all">{t('admin.fees.filter.all')}</FieldSelectItem>
              <FieldSelectItem value="open">{t('admin.fees.status.open')}</FieldSelectItem>
              <FieldSelectItem value="partial">{t('admin.fees.status.partial')}</FieldSelectItem>
              <FieldSelectItem value="paid">{t('admin.fees.status.paid')}</FieldSelectItem>
              <FieldSelectItem value="cancelled">{t('admin.fees.status.cancelled')}</FieldSelectItem>
            </FieldSelect>
          </div>
        ) : null}

        <DataTable
          footer={
            <TablePagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              totalItems={pagination.totalItems}
              rangeFrom={pagination.rangeFrom}
              rangeTo={pagination.rangeTo}
              onPageChange={pagination.setPage}
            />
          }
        >
          <TableHead>
            <tr>
              <TableHeadCell>{t('admin.fees.col.student')}</TableHeadCell>
              <TableHeadCell>{t('admin.fees.col.title')}</TableHeadCell>
              <TableHeadCell className="text-right">{t('admin.fees.col.total')}</TableHeadCell>
              <TableHeadCell className="text-right">{t('admin.fees.col.paid')}</TableHeadCell>
              <TableHeadCell className="text-right">{t('admin.fees.col.remaining')}</TableHeadCell>
              <TableHeadCell>{t('admin.fees.col.dueDate')}</TableHeadCell>
              <TableHeadCell>{t('admin.fees.col.status')}</TableHeadCell>
              <TableHeadCell className="text-center">{t('roster.students.actions')}</TableHeadCell>
            </tr>
          </TableHead>
          <tbody>
            {loading ? (
              <TableSkeletonRows columns={8} rows={5} />
            ) : rows.length === 0 ? (
              <TableEmptyRow
                colSpan={8}
                message={t('admin.fees.empty')}
                actionLabel={t('admin.fees.add')}
                onAction={() => setPanel({ kind: 'create' })}
              />
            ) : filtered.length === 0 ? (
              <TableEmptyRow colSpan={8} message={t('roster.table.noMatches')} />
            ) : (
              pagination.pageItems.map((due) => {
                const settled = due.status === 'paid' || due.status === 'cancelled';
                return (
                  <tr key={due.id}>
                    <td className="px-4 py-3">
                      <div className="text-text">{due.student_name}</div>
                      <div className="text-sm text-text-muted">
                        {[due.admission_no, due.class_label].filter(Boolean).join(' · ')}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-text">
                      {due.title}
                      {due.source_type === 'service' ? (
                        <span className="ml-2">
                          <Badge tone="muted">{t('admin.fees.source.service')}</Badge>
                        </span>
                      ) : null}
                      {due.fine_paise > 0 ? (
                        <div className="text-sm text-text-muted">
                          {t(due.late_fee_applied ? 'admin.fees.includesLateFee' : 'admin.fees.includesFine', {
                            amount: formatInr(due.fine_paise),
                          })}
                        </div>
                      ) : due.late_fee_paise && due.remaining_paise > 0 ? (
                        <div className="text-sm text-text-muted">
                          {t('admin.fees.lateFeeAfter', { amount: formatInr(due.late_fee_paise) })}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-right text-text">{formatInr(due.total_paise)}</td>
                    <td className="px-4 py-3 text-right text-text-muted">{formatInr(due.amount_paid_paise)}</td>
                    <td className="px-4 py-3 text-right font-medium text-text">{formatInr(due.remaining_paise)}</td>
                    <td className="px-4 py-3 text-text-muted">{due.due_date ?? '—'}</td>
                    <td className="px-4 py-3">
                      <Badge tone={statusTone(due.status)}>{t(`admin.fees.status.${due.status}`)}</Badge>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <TableRowActionsMenu
                        triggerLabel={t('roster.table.openActionsFor', { name: `${due.student_name} — ${due.title}` })}
                        triggerTitle={t('roster.table.openActions')}
                        actions={[
                          {
                            id: 'detail',
                            label: t('admin.fees.action.detail'),
                            icon: Eye,
                            onSelect: () => setPanel({ kind: 'detail', due }),
                          },
                          {
                            id: 'cash',
                            label: t('admin.fees.action.cash'),
                            icon: Banknote,
                            disabled: settled,
                            onSelect: () => setPanel({ kind: 'cash', due }),
                          },
                          {
                            id: 'fine',
                            label: t('admin.fees.action.fine'),
                            icon: Plus,
                            disabled: due.status === 'cancelled',
                            onSelect: () => setPanel({ kind: 'fine', due }),
                          },
                          {
                            id: 'cancel',
                            label: t('admin.fees.action.cancel'),
                            icon: Ban,
                            destructive: true,
                            disabled: settled || due.amount_paid_paise > 0,
                            onSelect: () => void handleCancel(due),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </DataTable>
      </PageLayout>

      {panel?.kind === 'create' ? <CreateDuePanel onClose={() => setPanel(null)} onSaved={closeAndReload} /> : null}
      {panel?.kind === 'cash' ? (
        <CashPanel due={panel.due} onClose={() => setPanel(null)} onSaved={closeAndReload} />
      ) : null}
      {panel?.kind === 'fine' ? (
        <FinePanel due={panel.due} onClose={() => setPanel(null)} onSaved={closeAndReload} />
      ) : null}
      {panel?.kind === 'detail' ? <DetailPanel due={panel.due} onClose={() => setPanel(null)} /> : null}
    </AppShell>
  );
}

function SummaryTile({ label, value }: { label: string; value: string }) {
  return (
    <PageSurface className="px-4 py-3">
      <div className="text-sm text-text-muted">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums text-text">{value}</div>
    </PageSurface>
  );
}

function PanelFooter({ onClose, formId, saving }: { onClose: () => void; formId: string; saving: boolean }) {
  const { t } = useTranslation();
  return (
    <SidePanelFooter>
      <Button type="button" variant="ghost" onClick={onClose}>
        {t('roster.cancel')}
      </Button>
      <Button type="submit" form={formId} disabled={saving}>
        {t('roster.save')}
      </Button>
    </SidePanelFooter>
  );
}

function CreateDuePanel({ onClose, onSaved }: { onClose: () => void; onSaved: () => Promise<void> }) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [students, setStudents] = useState<StudentAdmin[]>([]);
  const [classes, setClasses] = useState<ClassWithDivisions[]>([]);
  const [studentId, setStudentId] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [lateFee, setLateFee] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      const [s, c] = await Promise.all([rosterApi.listStudents(), rosterApi.listClasses()]);
      if (s.ok) setStudents(s.body.items);
      if (c.ok) setClasses(c.body.items);
    })();
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    const paise = parseRupeesToPaise(amount);
    const errors: Record<string, string> = {};
    if (!studentId) errors.studentId = t('form.validation.required');
    if (!title.trim()) errors.title = t('form.validation.required');
    if (paise == null) errors.amount = t('admin.fees.validation.amount');
    const latePaise = lateFee.trim() ? parseRupeesToPaise(lateFee) : null;
    if (lateFee.trim() && latePaise == null) errors.lateFee = t('admin.fees.validation.amount');
    else if (latePaise != null && !dueDate) errors.lateFee = t('admin.fees.validation.lateFeeNeedsDate');
    if (Object.keys(errors).length > 0) {
      validation.applyFieldErrors(errors);
      return;
    }
    setSaving(true);
    const res = await feesApi.create({
      student_id: studentId,
      title: title.trim(),
      amount_paise: paise!,
      due_date: dueDate || null,
      late_fee_paise: latePaise,
    });
    setSaving(false);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('admin.fees.error.save')));
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel title={t('admin.fees.add')} onClose={onClose} footer={<PanelFooter onClose={onClose} formId="fee-due-form" saving={saving} />}>
      <form id="fee-due-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <StudentSearchField
          id="fee-student"
          label={t('admin.fees.field.student')}
          students={students}
          classes={classes}
          value={studentId}
          onChange={(value) => {
            setStudentId(value);
            validation.clearField('studentId');
          }}
          error={validation.fieldError('studentId')}
          highlighted={validation.isHighlighted('studentId')}
          shakeKey={validation.shakeKey('studentId')}
          required
        />
        <Input
          label={t('admin.fees.field.title')}
          placeholder={t('admin.fees.field.titleHint')}
          value={title}
          maxLength={120}
          onChange={(e) => setTitle(e.target.value)}
          error={validation.fieldError('title')}
          required
        />
        <Input
          label={t('admin.fees.field.amount')}
          value={amount}
          inputMode="decimal"
          placeholder="2500"
          onChange={(e) => setAmount(e.target.value)}
          error={validation.fieldError('amount')}
          required
        />
        <DatePickerField label={t('admin.fees.field.dueDate')} value={dueDate} onChange={setDueDate} />
        <Input
          label={t('admin.fees.field.lateFee')}
          hint={t('admin.fees.field.lateFeeHint')}
          value={lateFee}
          inputMode="decimal"
          placeholder="100"
          onChange={(e) => setLateFee(e.target.value)}
          error={validation.fieldError('lateFee')}
        />
      </form>
    </SidePanel>
  );
}

function CashPanel({ due, onClose, onSaved }: { due: AdminFeeDue; onClose: () => void; onSaved: () => Promise<void> }) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [amount, setAmount] = useState(String(due.remaining_paise / 100));
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  // One key per open panel: a double-clicked Save records the payment once.
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    const paise = parseRupeesToPaise(amount);
    if (paise == null) {
      validation.applyFieldErrors({ amount: t('admin.fees.validation.amount') });
      return;
    }
    if (paise > due.remaining_paise) {
      validation.applyFieldErrors({
        amount: t('admin.fees.validation.overpay', { amount: formatInr(due.remaining_paise) }),
      });
      return;
    }
    setSaving(true);
    const res = await feesApi.recordCash(due.id, { amount_paise: paise, note: note.trim() || undefined }, idempotencyKey);
    setSaving(false);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('admin.fees.error.save')));
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel title={t('admin.fees.action.cash')} onClose={onClose} footer={<PanelFooter onClose={onClose} formId="fee-cash-form" saving={saving} />}>
      <form id="fee-cash-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <p className="text-sm text-text-muted">
          {t('admin.fees.cash.context', {
            name: due.student_name,
            title: due.title,
            amount: formatInr(due.remaining_paise),
          })}
        </p>
        <Input
          label={t('admin.fees.field.amountReceived')}
          value={amount}
          inputMode="decimal"
          onChange={(e) => setAmount(e.target.value)}
          error={validation.fieldError('amount')}
          required
        />
        <Input
          label={t('admin.fees.field.note')}
          placeholder={t('admin.fees.field.noteHint')}
          value={note}
          maxLength={300}
          onChange={(e) => setNote(e.target.value)}
        />
      </form>
    </SidePanel>
  );
}

function FinePanel({ due, onClose, onSaved }: { due: AdminFeeDue; onClose: () => void; onSaved: () => Promise<void> }) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    const paise = parseRupeesToPaise(amount);
    if (paise == null) {
      validation.applyFieldErrors({ amount: t('admin.fees.validation.amount') });
      return;
    }
    setSaving(true);
    const res = await feesApi.addFine(due.id, { amount_paise: paise, reason: reason.trim() || undefined });
    setSaving(false);
    if (!res.ok) {
      validation.setFormError(apiErrorMessage(res.body, t('admin.fees.error.save')));
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel title={t('admin.fees.action.fine')} onClose={onClose} footer={<PanelFooter onClose={onClose} formId="fee-fine-form" saving={saving} />}>
      <form id="fee-fine-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <p className="text-sm text-text-muted">
          {t('admin.fees.fine.context', { name: due.student_name, title: due.title })}
        </p>
        <Input
          label={t('admin.fees.field.fineAmount')}
          value={amount}
          inputMode="decimal"
          onChange={(e) => setAmount(e.target.value)}
          error={validation.fieldError('amount')}
          required
        />
        <Input
          label={t('admin.fees.field.reason')}
          placeholder={t('admin.fees.field.reasonHint')}
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
        />
      </form>
    </SidePanel>
  );
}

function DetailPanel({ due, onClose }: { due: AdminFeeDue; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [detail, setDetail] = useState<AdminFeeDueDetail | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    void (async () => {
      const res = await feesApi.get(due.id);
      if (res.ok) setDetail(res.body);
      else setError(true);
    })();
  }, [due.id]);

  const when = (iso: string) =>
    new Date(iso).toLocaleString(i18n.language === 'ml' ? 'ml-IN' : 'en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

  return (
    <SidePanel title={`${due.student_name} — ${due.title}`} onClose={onClose}>
      {error ? <ErrorState message={t('admin.fees.error.load')} /> : null}
      {!detail && !error ? <p className="text-sm text-text-muted">{t('admin.fees.loading')}</p> : null}
      {detail ? (
        <div className="space-y-6">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <dt className="text-text-muted">{t('admin.fees.col.total')}</dt>
            <dd className="text-right text-text">{formatInr(detail.due.total_paise)}</dd>
            <dt className="text-text-muted">{t('admin.fees.col.paid')}</dt>
            <dd className="text-right text-text">{formatInr(detail.due.amount_paid_paise)}</dd>
            <dt className="text-text-muted">{t('admin.fees.col.remaining')}</dt>
            <dd className="text-right font-medium text-text">{formatInr(detail.due.remaining_paise)}</dd>
          </dl>
          <section>
            <h3 className="mb-2 text-sm font-semibold text-text">{t('admin.fees.detail.payments')}</h3>
            {detail.payments.length === 0 ? (
              <p className="text-sm text-text-muted">{t('admin.fees.detail.noPayments')}</p>
            ) : (
              <ul className="space-y-2">
                {detail.payments.map((p) => (
                  <li key={p.id} className="rounded-md border border-border px-3 py-2 text-sm">
                    <div className="flex justify-between gap-2">
                      <span className="font-medium text-text">{formatInr(p.amount_paise)}</span>
                      <Badge tone={p.channel === 'cash' ? 'default' : 'success'}>
                        {t(`admin.fees.channel.${p.channel}`)}
                      </Badge>
                    </div>
                    <div className="text-text-muted">{when(p.recorded_at)}</div>
                    {p.note ? <div className="text-text">{p.note}</div> : null}
                    {p.external_ref ? <div className="text-text-muted">{p.external_ref}</div> : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
          {detail.fines.length > 0 ? (
            <section>
              <h3 className="mb-2 text-sm font-semibold text-text">{t('admin.fees.detail.fines')}</h3>
              <ul className="space-y-2 text-sm">
                {detail.fines.map((f) => (
                  <li key={f.id} className="flex justify-between gap-2">
                    <span className="text-text">
                      {f.late_fee ? t('admin.fees.detail.lateFee') : (f.reason ?? t('admin.fees.detail.fine'))}
                    </span>
                    <span className="text-text">{formatInr(f.amount_paise)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}
    </SidePanel>
  );
}
