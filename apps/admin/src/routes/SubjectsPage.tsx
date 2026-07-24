import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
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
import { TableSearch } from '../components/TableSearch';
import { TableRowActionsMenu } from '../components/TableRowActionsMenu';
import { matchesTableSearch } from '../lib/table-search';
import { sortTableRows } from '../lib/table-sort';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { useTableSort } from '../hooks/useTableSort';
import { useTablePagination, DEFAULT_TABLE_PAGE_SIZE } from '../hooks/useTablePagination';
import { TablePagination } from '../components/TablePagination';
import { useValidatedForm } from '../hooks/useValidatedForm';
import { apiErrorMessage, rosterApi, type Subject } from '../lib/roster-api';

type SubjectsPageProps = { user: MeUser; onLogout: () => void };

export function SubjectsPage({ user, onLogout }: SubjectsPageProps) {
  const { t } = useTranslation();
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [editSubject, setEditSubject] = useState<Subject | null>(null);
  const [search, setSearch] = useState('');
  const { sortKey, sortDirection, toggleSort } = useTableSort<'name'>('name');

  const filteredSubjects = useMemo(
    () => subjects.filter((subject) => matchesTableSearch(search, subject.name)),
    [search, subjects],
  );

  const sortedSubjects = useMemo(
    () => sortTableRows(filteredSubjects, sortKey, sortDirection, (subject) => subject.name),
    [filteredSubjects, sortDirection, sortKey],
  );

  const pagination = useTablePagination(sortedSubjects, DEFAULT_TABLE_PAGE_SIZE, search, sortKey, sortDirection);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await rosterApi.listSubjects();
    if (!res.ok) {
      setError(t('roster.error.load'));
      setLoading(false);
      return;
    }
    setSubjects(res.body.items);
    setLoading(false);
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleRemove(subject: Subject) {
    if (!window.confirm(t('roster.subjects.confirmRemove', { name: subject.name }))) return;
    const res = await rosterApi.deleteSubject(subject.id);
    if (!res.ok) {
      const fallback =
        res.body.error?.code === 'SUBJECT_IN_USE'
          ? t('roster.subjects.inUse')
          : t('roster.error.action');
      setError(apiErrorMessage(res.body, fallback));
      return;
    }
    await load();
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('roster.subjects.title')}
          subtitle={t('roster.subjects.subtitle')}
          action={<Button onClick={() => setShowCreate(true)}>{t('roster.subjects.add')}</Button>}
        />
        {error ? <ErrorState message={error} onRetry={load} /> : null}
        {!loading && subjects.length > 0 ? (
          <TableSearch
            value={search}
            onChange={setSearch}
            label={t('roster.table.searchLabel')}
            placeholder={t('roster.subjects.searchPlaceholder')}
          />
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
              <SortableTableHeadCell
                label={t('roster.classes.name')}
                sortKey="name"
                activeSortKey={sortKey}
                sortDirection={sortDirection}
                onSort={() => toggleSort('name')}
              />
              <TableHeadCell className="text-center">{t('roster.students.actions')}</TableHeadCell>
            </tr>
          </TableHead>
          <tbody>
            {loading ? (
              <TableSkeletonRows columns={2} rows={5} />
            ) : subjects.length === 0 ? (
              <TableEmptyRow
                colSpan={2}
                message={t('roster.subjects.empty')}
                actionLabel={t('roster.subjects.add')}
                onAction={() => setShowCreate(true)}
              />
            ) : filteredSubjects.length === 0 ? (
              <TableEmptyRow colSpan={2} message={t('roster.table.noMatches')} />
            ) : (
              pagination.pageItems.map((subject) => (
                <tr key={subject.id}>
                  <td className="px-4 py-3 text-text">{subject.name}</td>
                  <td className="px-4 py-3 text-center">
                    <TableRowActionsMenu
                      triggerLabel={t('roster.table.openActionsFor', { name: subject.name })}
                      triggerTitle={t('roster.table.openActions')}
                      actions={[
                        {
                          id: 'edit',
                          label: t('roster.subjects.edit'),
                          icon: Pencil,
                          onSelect: () => setEditSubject(subject),
                        },
                        {
                          id: 'remove',
                          label: t('roster.subjects.remove'),
                          icon: Trash2,
                          destructive: true,
                          onSelect: () => void handleRemove(subject),
                        },
                      ]}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </DataTable>
      </PageLayout>

      {showCreate ? (
        <SubjectPanel
          onClose={() => setShowCreate(false)}
          onSaved={async () => {
            setShowCreate(false);
            await load();
          }}
          onError={(message) => setError(message)}
        />
      ) : null}

      {editSubject ? (
        <SubjectPanel
          subject={editSubject}
          onClose={() => setEditSubject(null)}
          onSaved={async () => {
            setEditSubject(null);
            await load();
          }}
          onError={(message) => setError(message)}
        />
      ) : null}
    </AppShell>
  );
}

function SubjectPanel({
  subject,
  onClose,
  onSaved,
  onError,
}: {
  subject?: Subject;
  onClose: () => void;
  onSaved: () => Promise<void>;
  onError: (message: string) => void;
}) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [name, setName] = useState(subject?.name ?? '');
  const [saving, setSaving] = useState(false);
  const isEdit = subject !== undefined;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    validation.clear();
    if (!validation.validateFields([{ key: 'name', value: name, message: t('form.validation.required') }])) {
      return;
    }

    setSaving(true);
    const res = isEdit
      ? await rosterApi.updateSubject(subject.id, name.trim())
      : await rosterApi.createSubject(name.trim());
    setSaving(false);
    if (!res.ok) {
      const message = apiErrorMessage(res.body, t('roster.error.action'));
      validation.setFormError(message);
      onError(message);
      return;
    }
    await onSaved();
  }

  return (
    <SidePanel
      title={isEdit ? t('roster.subjects.edit') : t('roster.subjects.add')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button variant="ghost" type="button" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="subject-form" disabled={saving}>
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form id="subject-form" className="flex flex-col gap-4" noValidate onSubmit={(e) => void handleSubmit(e)}>
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <Input
          label={t('roster.classes.name')}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (validation.isInvalid('name')) validation.clearField('name');
            if (validation.formError) validation.clearFormError();
          }}
          error={validation.fieldError('name')}
          highlighted={validation.isHighlighted('name')}
          shakeKey={validation.shakeKey('name')}
          required
        />
      </form>
    </SidePanel>
  );
}
