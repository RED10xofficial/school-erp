import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import type { MeUser } from '../lib/auth-api';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { Input } from '../components/Input';
import {
  DataTable,
  PageHeader,
  PageLayout,
  SortableTableHeadCell,
  TableEmptyRow,
  TableHead,
  TableHeadCell,
  TableSkeletonRows,
} from '../components/PageLayout';
import { TableRowActionsMenu } from '../components/TableRowActionsMenu';
import { sortTableRows } from '../lib/table-sort';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { useTableSort } from '../hooks/useTableSort';
import { useValidatedForm } from '../hooks/useValidatedForm';
import { apiErrorMessage } from '../lib/roster-api';
import { examsApi, type DefinedExam } from '../lib/exams-api';

type ExamsPageProps = { user: MeUser; onLogout: () => void };

export function ExamsPage({ user, onLogout }: ExamsPageProps) {
  const { t } = useTranslation();
  const [rows, setRows] = useState<DefinedExam[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [editExam, setEditExam] = useState<DefinedExam | null>(null);
  const { sortKey, sortDirection, toggleSort } = useTableSort<'sort_order'>('sort_order');

  const sorted = useMemo(
    () =>
      sortTableRows(rows, sortKey, sortDirection, (row) =>
        String(row.sort_order).padStart(6, '0') + row.name,
      ),
    [rows, sortDirection, sortKey],
  );
  /** Server order (sort_order, then name): what teachers and parents see. */
  const ordered = useMemo(
    () => [...rows].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name)),
    [rows],
  );
  const [moving, setMoving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await examsApi.list();
    if (!res.ok) {
      setError(t('admin.exams.error.load'));
      setLoading(false);
      return;
    }
    setRows(res.body.data);
    setLoading(false);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleRemove(exam: DefinedExam) {
    if (!window.confirm(t('admin.exams.confirmRemove', { name: exam.name }))) return;
    const res = await examsApi.remove(exam.id);
    if (!res.ok) {
      setError(
        res.body.error?.code === 'EXAM_IN_USE'
          ? t('admin.exams.error.inUse', { name: exam.name })
          : apiErrorMessage(res.body, t('admin.exams.error.remove')),
      );
      return;
    }
    await load();
  }

  /** Reorder: renumber the whole list 0..n-1 with the exam swapped one place up or down. */
  async function handleMove(exam: DefinedExam, delta: -1 | 1) {
    const index = ordered.findIndex((e) => e.id === exam.id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= ordered.length) return;
    const next = [...ordered];
    [next[index], next[target]] = [next[target]!, next[index]!];
    setMoving(true);
    setError(null);
    const changed = next
      .map((e, i) => ({ exam: e, sort_order: i }))
      .filter(({ exam: e, sort_order }) => e.sort_order !== sort_order);
    for (const { exam: e, sort_order } of changed) {
      const res = await examsApi.update(e.id, { sort_order });
      if (!res.ok) {
        setError(apiErrorMessage(res.body, t('admin.exams.error.save')));
        break;
      }
    }
    setMoving(false);
    await load();
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('admin.exams.title')}
          subtitle={t('admin.exams.subtitle')}
          action={<Button onClick={() => setShowCreate(true)}>{t('admin.exams.add')}</Button>}
        />
        {error ? <ErrorState message={error} onRetry={load} /> : null}
        <DataTable>
          <TableHead>
            <tr>
              <SortableTableHeadCell
                label={t('admin.exams.col.order')}
                sortKey="sort_order"
                activeSortKey={sortKey}
                sortDirection={sortDirection}
                onSort={() => toggleSort('sort_order')}
              />
              <TableHeadCell>{t('admin.exams.col.name')}</TableHeadCell>
              <TableHeadCell>{t('admin.exams.col.year')}</TableHeadCell>
              <TableHeadCell className="text-center">{t('roster.students.actions')}</TableHeadCell>
            </tr>
          </TableHead>
          <tbody>
            {loading ? (
              <TableSkeletonRows columns={4} rows={4} />
            ) : rows.length === 0 ? (
              <TableEmptyRow
                colSpan={4}
                message={t('admin.exams.empty')}
                actionLabel={t('admin.exams.add')}
                onAction={() => setShowCreate(true)}
              />
            ) : (
              sorted.map((exam) => {
                const position = ordered.findIndex((e) => e.id === exam.id);
                return (
                <tr key={exam.id}>
                  <td className="px-4 py-3 text-text tabular-nums">{exam.sort_order}</td>
                  <td className="px-4 py-3 text-text">
                    <span className="font-medium">{exam.name}</span>
                    <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                      <Link to={`/admin/exams/${exam.id}/timetable`} className="whitespace-nowrap font-medium text-primary underline-offset-4 hover:underline">
                        {t('admin.exams.timetable')}
                      </Link>
                      <Link to={`/admin/exams/${exam.id}/report-cards`} className="whitespace-nowrap font-medium text-primary underline-offset-4 hover:underline">
                        {t('admin.reportCards.title')}
                      </Link>
                    </span>
                  </td>
                  <td className="px-4 py-3 text-text-muted">{exam.school_year}</td>
                  <td className="px-4 py-3 text-center">
                    <TableRowActionsMenu
                      triggerLabel={t('roster.table.openActionsFor', { name: exam.name })}
                      triggerTitle={t('roster.table.openActions')}
                      actions={[
                        {
                          id: 'move-up',
                          label: t('admin.exams.moveUp'),
                          icon: ArrowUp,
                          disabled: moving || position <= 0,
                          onSelect: () => void handleMove(exam, -1),
                        },
                        {
                          id: 'move-down',
                          label: t('admin.exams.moveDown'),
                          icon: ArrowDown,
                          disabled: moving || position >= ordered.length - 1,
                          onSelect: () => void handleMove(exam, 1),
                        },
                        {
                          id: 'edit',
                          label: t('admin.exams.edit'),
                          icon: Pencil,
                          onSelect: () => setEditExam(exam),
                        },
                        {
                          id: 'remove',
                          label: t('admin.exams.remove'),
                          icon: Trash2,
                          destructive: true,
                          onSelect: () => void handleRemove(exam),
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

      {showCreate ? (
        <ExamPanel
          onClose={() => setShowCreate(false)}
          onSaved={async () => {
            setShowCreate(false);
            await load();
          }}
          onError={(message) => setError(message)}
        />
      ) : null}
      {editExam ? (
        <ExamPanel
          exam={editExam}
          onClose={() => setEditExam(null)}
          onSaved={async () => {
            setEditExam(null);
            await load();
          }}
          onError={(message) => setError(message)}
        />
      ) : null}
    </AppShell>
  );
}

function ExamPanel({
  exam,
  onClose,
  onSaved,
  onError,
}: {
  exam?: DefinedExam;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [name, setName] = useState(exam?.name ?? '');
  const [sortOrder, setSortOrder] = useState(
    exam?.sort_order != null ? String(exam.sort_order) : '',
  );
  const [saving, setSaving] = useState(false);
  const isEdit = exam !== undefined;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    if (!validation.validateFields([{ key: 'name', value: name, message: t('form.validation.required') }])) {
      return;
    }
    const orderParsed = sortOrder.trim() === '' ? undefined : Number(sortOrder);
    if (
      orderParsed !== undefined &&
      (!Number.isInteger(orderParsed) || orderParsed < 0 || orderParsed > 9999)
    ) {
      validation.applyFieldErrors({ sortOrder: t('admin.exams.error.order') });
      return;
    }
    setSaving(true);
    const res = isEdit
      ? await examsApi.update(exam.id, {
          name: name.trim(),
          ...(orderParsed !== undefined ? { sort_order: orderParsed } : {}),
        })
      : await examsApi.create({
          name: name.trim(),
          ...(orderParsed !== undefined ? { sort_order: orderParsed } : {}),
        });
    setSaving(false);
    if (!res.ok) {
      if (res.body.error?.code === 'DUPLICATE_NAME') {
        validation.applyFieldErrors({ name: t('admin.exams.error.duplicate') });
        return;
      }
      onError(apiErrorMessage(res.body, t('admin.exams.error.save')));
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel
      title={isEdit ? t('admin.exams.edit') : t('admin.exams.add')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="exam-panel-form" disabled={saving}>
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id="exam-panel-form" noValidate onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <Input
          label={t('admin.exams.field.name')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={validation.fieldError('name')}
          required
        />
        <Input
          label={t('admin.exams.field.order')}
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value)}
          error={validation.fieldError('sortOrder')}
          inputMode="numeric"
          placeholder={t('admin.exams.field.orderHint')}
        />
      </form>
    </SidePanel>
  );
}
