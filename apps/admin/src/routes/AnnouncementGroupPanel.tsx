import { FormEvent, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { Input } from '../components/Input';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { useValidatedForm } from '../hooks/useValidatedForm';
import {
  announcementGroupsApi,
  GROUP_MEMBERS_MAX,
  GROUP_NAME_MAX,
  type AnnouncementGroup,
} from '../lib/announcement-groups-api';
import type { ClassWithDivisions, StudentAdmin } from '../lib/roster-api';
import { matchesTableSearch } from '../lib/table-search';

type AnnouncementGroupPanelProps = {
  group: AnnouncementGroup | null;
  classes: ClassWithDivisions[];
  students: StudentAdmin[];
  onClose: () => void;
  onSaved: () => void;
};

/** F23 — name a group and tick its students. */
export function AnnouncementGroupPanel({
  group,
  classes,
  students,
  onClose,
  onSaved,
}: AnnouncementGroupPanelProps) {
  const { t } = useTranslation();
  const validation = useValidatedForm();
  const [name, setName] = useState(group?.name ?? '');
  const [selected, setSelected] = useState(() => new Set(group?.student_ids));
  const [divisionId, setDivisionId] = useState('');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);

  const divisions = useMemo(
    () => classes.flatMap((c) => c.divisions.map((d) => ({ value: d.id, label: `${c.name} · ${d.name}` }))),
    [classes],
  );
  const shown = useMemo(
    () =>
      students
        .filter(
          (s) =>
            (!divisionId || s.division_id === divisionId) && matchesTableSearch(search, s.name, s.admission_no),
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [divisionId, search, students],
  );
  const allShownSelected = shown.length > 0 && shown.every((s) => selected.has(s.id));

  function setMembers(ids: string[], include: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (include) next.add(id);
        else next.delete(id);
      }
      return next;
    });
    validation.clearField('members');
    validation.clearFormError();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    validation.clear();
    const valid = validation.validateFields([
      { key: 'name', value: name, message: t('admin.announce.groups.error.name') },
      {
        key: 'members',
        value: String(selected.size),
        test: () => selected.size > 0 && selected.size <= GROUP_MEMBERS_MAX,
        message: t('admin.announce.groups.error.members', { max: String(GROUP_MEMBERS_MAX) }),
      },
    ]);
    if (!valid) return;

    setSaving(true);
    const input = { name: name.trim(), student_ids: [...selected] };
    const res = await (group
      ? announcementGroupsApi.update(group.id, input)
      : announcementGroupsApi.create(input)
    ).catch(() => null);
    setSaving(false);
    if (res?.ok) {
      onSaved();
      return;
    }
    if (res?.body.error?.code === 'NAME_TAKEN') {
      validation.applyFieldErrors({ name: t('admin.announce.groups.error.nameTaken') });
      return;
    }
    validation.setFormError(t('admin.announce.groups.error.save'));
  }

  return (
    <SidePanel
      title={group ? t('admin.announce.groups.edit') : t('admin.announce.groups.add')}
      onClose={onClose}
      footer={
        <SidePanelFooter>
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('roster.cancel')}
          </Button>
          <Button type="submit" form="announcement-group-form" disabled={saving}>
            {t('roster.save')}
          </Button>
        </SidePanelFooter>
      }
    >
      <form
        id="announcement-group-form"
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => void handleSubmit(event)}
      >
        {validation.formError ? <ErrorState message={validation.formError} /> : null}
        <Input
          id="group-name"
          label={t('admin.announce.groups.name')}
          hint={t('admin.announce.groups.nameHint')}
          value={name}
          maxLength={GROUP_NAME_MAX}
          onChange={(event) => {
            setName(event.target.value);
            validation.clearField('name');
            validation.clearFormError();
          }}
          error={validation.fieldError('name')}
          highlighted={validation.isHighlighted('name')}
          shakeKey={validation.shakeKey('name')}
          required
        />
        <FieldSelect
          label={t('admin.announce.field.division')}
          value={divisionId}
          onChange={setDivisionId}
          options={divisions}
          placeholder={t('admin.announce.groups.allDivisions')}
          emptyMessage={t('admin.announce.noClasses')}
          required={false}
        />
        <Input
          id="group-search"
          label={t('admin.announce.groups.search')}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          // Enter here should filter, not save a half-finished group.
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.preventDefault();
          }}
        />
        <fieldset className="flex flex-col gap-2" aria-describedby="group-members-status">
          <legend className="mb-2 text-sm font-medium text-text">{t('admin.announce.groups.members')}</legend>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p id="group-members-status" role="status" className="text-sm text-muted-foreground">
              {t('admin.announce.groups.selected', { count: selected.size })}
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={shown.length === 0}
              onClick={() =>
                setMembers(
                  shown.map((s) => s.id),
                  !allShownSelected,
                )
              }
            >
              {allShownSelected ? t('admin.announce.groups.clearShown') : t('admin.announce.groups.selectShown')}
            </Button>
          </div>
          {validation.fieldError('members') ? (
            <p className="text-sm text-error" role="alert">
              {validation.fieldError('members')}
            </p>
          ) : null}
          <div className="max-h-80 divide-y divide-border overflow-y-auto rounded-md border border-border">
            {shown.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted-foreground">
                {students.length === 0 ? t('admin.announce.noStudents') : t('admin.announce.noStudentMatches')}
              </p>
            ) : (
              shown.map((student) => (
                <label key={student.id} className="flex cursor-pointer items-center gap-3 px-4 py-2 hover:bg-muted">
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 rounded border-border"
                    checked={selected.has(student.id)}
                    onChange={(event) => setMembers([student.id], event.target.checked)}
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-sm text-text">{student.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {[student.admission_no, divisions.find((d) => d.value === student.division_id)?.label]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                </label>
              ))
            )}
          </div>
        </fieldset>
      </form>
    </SidePanel>
  );
}
