import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FieldSelect } from './FieldSelect';
import { Input } from './Input';
import { cn } from '@/lib/utils';
import type { ClassWithDivisions, StudentAdmin } from '../lib/roster-api';

const SUGGESTION_LIMIT = 10;
const MIN_QUERY_LENGTH = 2;

type StudentSearchFieldProps = {
  label: string;
  students: StudentAdmin[];
  value: string;
  onChange: (studentId: string) => void;
  classes?: ClassWithDivisions[];
  id?: string;
  placeholder?: string;
  hint?: string;
  emptyMessage?: string;
  required?: boolean;
  error?: string | null;
  highlighted?: boolean;
  shakeKey?: number;
};

export function StudentSearchField({
  label,
  students,
  value,
  onChange,
  classes,
  id,
  placeholder,
  hint,
  emptyMessage,
  required = true,
  error = null,
  highlighted = false,
  shakeKey = 0,
}: StudentSearchFieldProps) {
  const { t } = useTranslation();
  const fallbackId = useId();
  const inputId = id ?? label.replace(/\s+/g, '-').toLowerCase() ?? fallbackId;
  const listboxId = `${inputId}-listbox`;

  const [filterClassId, setFilterClassId] = useState('');
  const [filterDivisionId, setFilterDivisionId] = useState('');
  const [search, setSearch] = useState('');
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);

  const classNameById = useMemo(
    () => new Map(classes?.map((klass) => [klass.id, klass.name]) ?? []),
    [classes],
  );

  const divisionLabelById = useMemo(() => {
    const labels = new Map<string, string>();
    for (const klass of classes ?? []) {
      for (const division of klass.divisions) {
        labels.set(division.id, `${klass.name} · ${division.name}`);
      }
    }
    return labels;
  }, [classes]);

  const filterDivisionOptions = useMemo(() => {
    if (!classes?.length) return [];
    if (filterClassId) {
      const klass = classes.find((item) => item.id === filterClassId);
      return (klass?.divisions ?? []).map((division) => ({
        value: division.id,
        label: division.name,
      }));
    }
    return classes.flatMap((klass) =>
      klass.divisions.map((division) => ({
        value: division.id,
        label: `${klass.name} · ${division.name}`,
      })),
    );
  }, [classes, filterClassId]);

  const filteredStudents = useMemo(() => {
    return students.filter((student) => {
      if (filterClassId && student.class_id !== filterClassId) return false;
      if (filterDivisionId && student.division_id !== filterDivisionId) return false;
      return true;
    });
  }, [filterClassId, filterDivisionId, students]);

  const selected = useMemo(
    () => students.find((student) => student.id === value) ?? null,
    [students, value],
  );

  useEffect(() => {
    setSearch(selected?.name ?? '');
  }, [selected?.id, selected?.name]);

  useEffect(() => {
    if (selected && !filteredStudents.some((student) => student.id === selected.id)) {
      onChange('');
    }
  }, [filteredStudents, onChange, selected]);

  const suggestions = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (query.length < MIN_QUERY_LENGTH || selected) return [];
    return filteredStudents
      .filter(
        (student) =>
          student.name.toLowerCase().includes(query) ||
          student.admission_no.toLowerCase().includes(query),
      )
      .slice(0, SUGGESTION_LIMIT);
  }, [filteredStudents, search, selected]);

  const showSuggestions = suggestions.length > 0;
  const noMatches =
    search.trim().length >= MIN_QUERY_LENGTH && !selected && suggestions.length === 0;
  const filtersActive = Boolean(filterClassId || filterDivisionId);
  const rosterEmpty = students.length === 0;
  const filtersExcludeAll = !rosterEmpty && filteredStudents.length === 0;

  useEffect(() => {
    setActiveSuggestionIndex(-1);
  }, [suggestions]);

  function selectStudent(student: StudentAdmin) {
    setSearch(student.name);
    setActiveSuggestionIndex(-1);
    onChange(student.id);
  }

  function handleSearchChange(next: string) {
    setSearch(next);
    if (selected && next !== selected.name) {
      onChange('');
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!showSuggestions) {
      if (event.key === 'Escape') {
        setSearch('');
        setActiveSuggestionIndex(-1);
        if (value) onChange('');
      }
      return;
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setActiveSuggestionIndex((index) => (index + 1) % suggestions.length);
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActiveSuggestionIndex((index) =>
          index <= 0 ? suggestions.length - 1 : index - 1,
        );
        break;
      case 'Enter':
        event.preventDefault();
        if (activeSuggestionIndex >= 0) {
          selectStudent(suggestions[activeSuggestionIndex]!);
        }
        break;
      case 'Escape':
        event.preventDefault();
        setSearch(selected?.name ?? '');
        setActiveSuggestionIndex(-1);
        break;
    }
  }

  function studentScopeLabel(student: StudentAdmin) {
    const className = classNameById.get(student.class_id);
    const divisionName = divisionLabelById.get(student.division_id);
    if (divisionName) return divisionName;
    if (className) return className;
    return null;
  }

  const searchDisabled = rosterEmpty || filtersExcludeAll;
  const searchHint = rosterEmpty
    ? undefined
    : filtersExcludeAll
      ? t('admin.announce.studentFilterEmpty')
      : filtersActive
        ? t('admin.announce.studentFilterSearchHint')
        : (hint ?? t('admin.attendance.searchHint'));

  return (
    <div
      key={shakeKey}
      className={cn('flex w-full min-w-0 flex-col gap-3', shakeKey > 0 && 'field-shake')}
    >
      {classes?.length ? (
        <div className="flex flex-col gap-3">
          <FieldSelect
            label={t('admin.announce.field.class')}
            value={filterClassId}
            onChange={(next) => {
              setFilterClassId(next);
              setFilterDivisionId('');
            }}
            options={classes.map((klass) => ({ value: klass.id, label: klass.name }))}
            emptyMessage={t('admin.announce.noClasses')}
            required={false}
          />
          <FieldSelect
            label={t('admin.announce.field.division')}
            value={filterDivisionId}
            onChange={setFilterDivisionId}
            options={filterDivisionOptions}
            emptyMessage={t('admin.announce.noDivisions')}
            required={false}
          />
          <p className="text-sm text-muted-foreground">{t('admin.announce.studentFilterHint')}</p>
        </div>
      ) : null}

      <div className="relative flex w-full min-w-0 flex-col gap-2">
        <Input
          id={inputId}
          label={label}
          value={search}
          placeholder={
            searchDisabled
              ? (emptyMessage ?? t('admin.announce.noStudents'))
              : (placeholder ?? t('admin.attendance.searchPlaceholder'))
          }
          hint={searchHint}
          error={error}
          highlighted={highlighted}
          required={required}
          disabled={searchDisabled}
          role="combobox"
          aria-expanded={showSuggestions}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-haspopup="listbox"
          aria-activedescendant={
            activeSuggestionIndex >= 0
              ? `${listboxId}-option-${suggestions[activeSuggestionIndex]!.id}`
              : undefined
          }
          onKeyDown={handleKeyDown}
          onChange={(event) => handleSearchChange(event.target.value)}
        />
        {showSuggestions ? (
          <ul
            id={listboxId}
            className="absolute top-full z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-border bg-surface-elevated divide-y divide-border"
            role="listbox"
            aria-label={label}
          >
            {suggestions.map((student, index) => {
              const scope = studentScopeLabel(student);
              return (
                <li
                  key={student.id}
                  id={`${listboxId}-option-${student.id}`}
                  role="option"
                  aria-selected={index === activeSuggestionIndex}
                >
                  <button
                    type="button"
                    className={cn(
                      'flex w-full flex-col items-start gap-0.5 px-4 py-3 text-left hover:bg-muted',
                      index === activeSuggestionIndex && 'bg-muted',
                    )}
                    onMouseEnter={() => setActiveSuggestionIndex(index)}
                    onClick={() => selectStudent(student)}
                  >
                    <span className="font-medium text-text">{student.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {t('roster.students.admission')}: {student.admission_no}
                      {scope ? ` · ${scope}` : ''}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
        {noMatches && !error ? (
          <p className="text-sm text-muted-foreground" role="status">
            {t('admin.announce.noStudentMatches')}
          </p>
        ) : null}
      </div>
    </div>
  );
}
