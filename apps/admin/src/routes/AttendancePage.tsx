import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarOff, Check, Clock, SlidersHorizontal, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '../components/AppShell';
import { Badge } from '../components/Badge';
import { ErrorState } from '../components/ErrorState';
import { FieldSelect } from '../components/FieldSelect';
import { DatePickerField } from '../components/DatePickerField';
import { Input } from '../components/Input';
import { DataTable, PageHeader, PageLayout, SortableTableHeadCell, TableEmptyRow, TableHead, TableHeadCell, TableSkeletonRows } from '../components/PageLayout';
import { TableRowActionsMenu } from '../components/TableRowActionsMenu';
import { SidePanel, SidePanelFooter } from '../components/SidePanel';
import { useTableSort } from '../hooks/useTableSort';
import { useTablePagination, DEFAULT_TABLE_PAGE_SIZE } from '../hooks/useTablePagination';
import { TablePagination } from '../components/TablePagination';
import { sortTableRows } from '../lib/table-sort';
import { Button } from '@/components/ui/button';
import { cn, todayLocalIso } from '@/lib/utils';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { MeUser } from '../lib/auth-api';
import {
  apiErrorMessage,
  attendanceApi,
  type AttendanceMarkStatus,
  type AttendanceStatus,
} from '../lib/attendance-api';
import { rosterApi, type ClassWithDivisions, type StudentAdmin } from '../lib/roster-api';

type AttendancePageProps = { user: MeUser; onLogout: () => void };

type Filters = {
  divisionId: string;
  fromDate: string;
  toDate: string;
  studentId: string | null;
};

type AttendanceTableRow = {
  rowKey: string;
  studentId: string;
  studentName: string;
  admissionNo: string;
  className: string;
  divisionName: string;
  divisionId: string;
  date: string;
  status: AttendanceStatus;
  /** HH:MM, when the child came late (F36). */
  lateAt: string | null;
  halfLeave: 'morning' | 'afternoon' | null;
  lastChangedBy: 'class_teacher' | 'substitute' | 'admin' | 'system' | null;
  editable: boolean;
};

type AttendanceSortKey = 'student' | 'date' | 'status' | 'changedBy';

function attendanceSortValue(row: AttendanceTableRow, key: AttendanceSortKey): string {
  switch (key) {
    case 'date':
      return row.date;
    case 'status':
      return row.status;
    case 'changedBy':
      return row.lastChangedBy ?? '';
    case 'student':
    default:
      return row.studentName;
  }
}

type OverrideTarget = {
  studentId: string;
  studentName: string;
  divisionId: string;
  date: string;
  currentStatus: AttendanceStatus;
  currentLateAt: string | null;
  nextStatus: MarkChoice;
};

/** Late is saved as present, with the time the child came. */
type MarkChoice = AttendanceMarkStatus | 'late';
const STATUS_OPTIONS: MarkChoice[] = ['present', 'late', 'absent', 'leave'];
const STUDENT_SEARCH_LISTBOX_ID = 'attendance-student-suggestions';

function timeNow() {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function todayIso() {
  return todayLocalIso();
}

function statusTone(status: AttendanceStatus): 'success' | 'error' | 'warning' | 'muted' {
  if (status === 'present') return 'success';
  if (status === 'absent') return 'error';
  if (status === 'leave') return 'warning';
  return 'muted';
}

function defaultFilters(): Filters {
  const today = todayIso();
  return {
    divisionId: '',
    fromDate: today,
    toDate: today,
    studentId: null,
  };
}

function dayStudentsToRows(
  date: string,
  className: string,
  divisionName: string,
  divisionId: string,
  students: Array<{
    student_id: string;
    display_name: string;
    status: AttendanceStatus;
    late_at: string | null;
    half_leave: 'morning' | 'afternoon' | null;
    last_changed_by: 'class_teacher' | 'substitute' | 'admin' | 'system' | null;
    editable: boolean;
  }>,
  studentById: Map<string, StudentAdmin>,
): AttendanceTableRow[] {
  return students.map((row) => {
    const student = studentById.get(row.student_id);
    return {
      rowKey: `${row.student_id}:${date}`,
      studentId: row.student_id,
      studentName: row.display_name,
      admissionNo: student?.admission_no ?? '',
      className,
      divisionName,
      divisionId,
      date,
      status: row.status,
      lateAt: row.late_at,
      halfLeave: row.half_leave,
      lastChangedBy: row.last_changed_by,
      editable: row.editable,
    };
  });
}

function filtersActive(filters: Filters, defaults: Filters) {
  return (
    filters.divisionId !== defaults.divisionId ||
    filters.studentId !== defaults.studentId ||
    filters.fromDate !== defaults.fromDate ||
    filters.toDate !== defaults.toDate
  );
}

function AttendanceStatusSelect({
  value,
  onChange,
  labels,
}: {
  value: MarkChoice;
  onChange: (value: MarkChoice) => void;
  labels: Record<MarkChoice, string>;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as MarkChoice)}>
      <SelectTrigger className="min-w-36">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {STATUS_OPTIONS.map((status) => (
          <SelectItem key={status} value={status}>
            {labels[status]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function statusActionIcon(status: MarkChoice) {
  if (status === 'present') return Check;
  if (status === 'late') return Clock;
  if (status === 'absent') return X;
  return CalendarOff;
}

export function AttendancePage({ user, onLogout }: AttendancePageProps) {
  const { t } = useTranslation();
  const [defaults] = useState(defaultFilters);
  const [classes, setClasses] = useState<ClassWithDivisions[]>([]);
  const [students, setStudents] = useState<StudentAdmin[]>([]);
  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [search, setSearch] = useState('');
  const { sortKey, sortDirection, toggleSort } = useTableSort<AttendanceSortKey>('student');
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const [rows, setRows] = useState<AttendanceTableRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loadingBootstrap, setLoadingBootstrap] = useState(true);
  const [loadingRows, setLoadingRows] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [override, setOverride] = useState<OverrideTarget | null>(null);
  const [reason, setReason] = useState('');
  const [lateAt, setLateAt] = useState('');
  const [overrideError, setOverrideError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [initialLoadDone, setInitialLoadDone] = useState(false);

  const statusLabels = useMemo(
    () => ({
      present: t('teacher.attendance.status.present'),
      absent: t('teacher.attendance.status.absent'),
      late: t('attendance.late'),
      leave: t('teacher.attendance.status.leave'),
      unmarked: t('teacher.attendance.status.unmarked'),
    }),
    [t],
  );

  const studentById = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

  const divisions = useMemo(() => {
    const out: { id: string; label: string }[] = [];
    for (const klass of classes) {
      for (const division of klass.divisions) {
        out.push({ id: division.id, label: `${klass.name} · ${division.name}` });
      }
    }
    return out;
  }, [classes]);

  const pinnedStudent = filters.studentId ? studentById.get(filters.studentId) ?? null : null;

  const studentSuggestions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (q.length < 2 || pinnedStudent) return [];
    return students
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          s.admission_no.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [pinnedStudent, search, students]);

  const showStudentSuggestions = studentSuggestions.length > 0;

  useEffect(() => {
    setActiveSuggestionIndex(-1);
  }, [studentSuggestions]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (row) =>
        row.studentName.toLowerCase().includes(q) ||
        row.admissionNo.toLowerCase().includes(q) ||
        row.className.toLowerCase().includes(q) ||
        row.divisionName.toLowerCase().includes(q) ||
        row.date.includes(q),
    );
  }, [rows, search]);

  const sortedFlatRows = useMemo(
    () =>
      sortTableRows(filteredRows, sortKey, sortDirection, (row, key) =>
        attendanceSortValue(row, key as AttendanceSortKey),
      ),
    [filteredRows, sortDirection, sortKey],
  );

  const pagination = useTablePagination(
    sortedFlatRows,
    DEFAULT_TABLE_PAGE_SIZE,
    search,
    sortKey,
    sortDirection,
    filters.divisionId,
    filters.fromDate,
    filters.toDate,
    filters.studentId,
  );

  const rowGroups = useMemo(() => {
    const map = new Map<string, AttendanceTableRow[]>();
    for (const row of pagination.pageItems) {
      const bucket = map.get(row.divisionId) ?? [];
      bucket.push(row);
      map.set(row.divisionId, bucket);
    }
    return [...map.entries()]
      .map(([divisionId, groupRows]) => ({
        key: divisionId,
        className: groupRows[0]!.className,
        divisionName: groupRows[0]!.divisionName,
        rows: groupRows,
      }))
      .sort((a, b) =>
        a.className === b.className
          ? a.divisionName.localeCompare(b.divisionName)
          : a.className.localeCompare(b.className),
      );
  }, [pagination.pageItems]);

  const showDateColumn = useMemo(() => {
    if (filteredRows.length > 0) {
      const dates = new Set(filteredRows.map((row) => row.date));
      return dates.size > 1;
    }
    return filters.fromDate !== filters.toDate;
  }, [filteredRows, filters.fromDate, filters.toDate]);

  const columnCount = showDateColumn ? 5 : 4;

  const activeFilters = filtersActive(filters, defaults);

  const loadBootstrap = useCallback(async () => {
    setLoadingBootstrap(true);
    setError(null);
    const [studentResult, classResult] = await Promise.all([
      rosterApi.listStudents(),
      rosterApi.listClasses(),
    ]);
    if (!studentResult.ok || !classResult.ok) {
      setError(t('admin.attendance.error.load'));
      setLoadingBootstrap(false);
      return;
    }
    setStudents(studentResult.body.items);
    setClasses(classResult.body.items);
    setLoadingBootstrap(false);
  }, [t]);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  const loadRows = useCallback(
    async (nextFilters: Filters = filters) => {
      setLoadingRows(true);
      setError(null);
      setSuccess(null);

      const applyRows = (nextRows: AttendanceTableRow[]) => {
        setRows(nextRows);
        setLoadingRows(false);
        setHasLoaded(true);
      };

      if (nextFilters.studentId) {
        const result = await attendanceApi.getStudentHistory(nextFilters.studentId, {
          from: nextFilters.fromDate,
          to: nextFilters.toDate,
        });
        if (!result.ok) {
          setError(t('admin.attendance.error.load'));
          setRows([]);
          setLoadingRows(false);
          setHasLoaded(true);
          return;
        }
        applyRows(
          result.body.items.map((row) => ({
            rowKey: `${nextFilters.studentId}:${row.date}`,
            studentId: nextFilters.studentId!,
            studentName: result.body.student.display_name,
            admissionNo: result.body.student.admission_no,
            className: result.body.student.class_name,
            divisionName: result.body.student.division_name,
            divisionId: result.body.student.division_id,
            date: row.date,
            status: row.status,
            lateAt: row.late_at,
            halfLeave: row.half_leave,
            lastChangedBy: row.last_changed_by,
            editable: row.editable,
          })),
        );
        return;
      }

      if (!nextFilters.divisionId) {
        if (nextFilters.fromDate === nextFilters.toDate) {
          const result = await attendanceApi.getSchoolDay(nextFilters.fromDate);
          if (!result.ok) {
            setError(t('admin.attendance.error.load'));
            setRows([]);
            setLoadingRows(false);
            setHasLoaded(true);
            return;
          }
          applyRows(
            result.body.groups.flatMap((group) =>
              dayStudentsToRows(
                result.body.date,
                group.class_name,
                group.division_name,
                group.division_id,
                group.students,
                studentById,
              ),
            ),
          );
          return;
        }

        const rangeResult = await attendanceApi.getSchoolRange({
          from: nextFilters.fromDate,
          to: nextFilters.toDate,
        });
        if (!rangeResult.ok) {
          setError(t('admin.attendance.error.load'));
          setRows([]);
          setLoadingRows(false);
          setHasLoaded(true);
          return;
        }
        applyRows(
          rangeResult.body.groups.flatMap((group) => {
            const studentNameById = new Map(
              group.students.map((student) => [student.student_id, student.display_name]),
            );
            return group.cells.map((cell) => {
              const student = studentById.get(cell.student_id);
              return {
                rowKey: `${cell.student_id}:${cell.date}`,
                studentId: cell.student_id,
                studentName: studentNameById.get(cell.student_id) ?? student?.name ?? '',
                admissionNo: student?.admission_no ?? '',
                className: group.class_name,
                divisionName: group.division_name,
                divisionId: group.division_id,
                date: cell.date,
                status: cell.status,
                lateAt: cell.late_at,
                halfLeave: cell.half_leave,
                lastChangedBy: cell.last_changed_by,
                editable: cell.editable,
              };
            });
          }),
        );
        return;
      }

      if (nextFilters.fromDate === nextFilters.toDate) {
        const result = await attendanceApi.getDay(nextFilters.divisionId, nextFilters.fromDate);
        if (!result.ok) {
          setError(t('admin.attendance.error.load'));
          setRows([]);
          setLoadingRows(false);
          setHasLoaded(true);
          return;
        }
        applyRows(
          dayStudentsToRows(
            result.body.date,
            result.body.class_division.class_name,
            result.body.class_division.division_name,
            result.body.class_division.division_id,
            result.body.students,
            studentById,
          ),
        );
        return;
      }

      const result = await attendanceApi.getDivisionRange(nextFilters.divisionId, {
        from: nextFilters.fromDate,
        to: nextFilters.toDate,
      });
      if (!result.ok) {
        setError(t('admin.attendance.error.load'));
        setRows([]);
        setLoadingRows(false);
        setHasLoaded(true);
        return;
      }
      const studentNameById = new Map(result.body.students.map((s) => [s.student_id, s.display_name]));
      applyRows(
        result.body.cells.map((cell) => {
          const student = studentById.get(cell.student_id);
          return {
            rowKey: `${cell.student_id}:${cell.date}`,
            studentId: cell.student_id,
            studentName: studentNameById.get(cell.student_id) ?? student?.name ?? '',
            admissionNo: student?.admission_no ?? '',
            className: result.body.class_division.class_name,
            divisionName: result.body.class_division.division_name,
            divisionId: result.body.class_division.division_id,
            date: cell.date,
            status: cell.status,
                lateAt: cell.late_at,
                halfLeave: cell.half_leave,
            lastChangedBy: cell.last_changed_by,
            editable: cell.editable,
          };
        }),
      );
    },
    [filters, studentById, t],
  );

  const retryLoad = useCallback(() => {
    if (students.length === 0 && classes.length === 0) {
      void loadBootstrap();
      return;
    }
    void loadRows(filters);
  }, [classes.length, filters, loadBootstrap, loadRows, students.length]);

  useEffect(() => {
    if (loadingBootstrap || initialLoadDone) return;
    setInitialLoadDone(true);
    void loadRows(defaults);
  }, [defaults, initialLoadDone, loadBootstrap, loadRows]);

  function pinStudent(student: StudentAdmin) {
    const nextFilters = { ...filters, studentId: student.id, divisionId: '' };
    setSearch(student.name);
    setActiveSuggestionIndex(-1);
    setFilters(nextFilters);
    setFiltersOpen(false);
    void loadRows(nextFilters);
  }

  function handleStudentSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!showStudentSuggestions) {
      if (event.key === 'Escape') {
        setSearch('');
        setActiveSuggestionIndex(-1);
      }
      return;
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        setActiveSuggestionIndex((index) => (index + 1) % studentSuggestions.length);
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActiveSuggestionIndex((index) =>
          index <= 0 ? studentSuggestions.length - 1 : index - 1,
        );
        break;
      case 'Enter':
        event.preventDefault();
        if (activeSuggestionIndex >= 0) {
          pinStudent(studentSuggestions[activeSuggestionIndex]!);
        }
        break;
      case 'Escape':
        event.preventDefault();
        setActiveSuggestionIndex(-1);
        setSearch(pinnedStudent?.name ?? '');
        break;
      default:
        break;
    }
  }

  function applyFilters() {
    setFiltersOpen(false);
    void loadRows(filters);
  }

  function clearFilters() {
    const next = defaultFilters();
    setFilters(next);
    setSearch('');
    setError(null);
    setSuccess(null);
    void loadRows(next);
  }

  function statusText(status: AttendanceStatus, late: string | null) {
    return late ? t('attendance.lateAt', { time: late }) : statusLabels[status];
  }

  function openOverride(row: AttendanceTableRow, nextStatus: MarkChoice) {
    setOverride({
      studentId: row.studentId,
      studentName: row.studentName,
      divisionId: row.divisionId,
      date: row.date,
      currentStatus: row.status,
      currentLateAt: row.lateAt,
      nextStatus,
    });
    setLateAt(row.lateAt ?? (row.date === todayIso() ? timeNow() : ''));
    setOverrideError(null);
    setReason('');
  }

  async function confirmOverride() {
    if (!override) return;
    const late = override.nextStatus === 'late';
    if (late && !lateAt) {
      setOverrideError(t('admin.attendance.error.lateTime'));
      return;
    }
    setSubmitting(true);
    setOverrideError(null);
    const result = await attendanceApi.override({
      student_id: override.studentId,
      division_id: override.divisionId,
      date: override.date,
      status: override.nextStatus === 'late' ? 'present' : override.nextStatus,
      late_at: late ? lateAt : null,
      reason: reason.trim() || undefined,
    });
    setSubmitting(false);
    if (!result.ok) {
      setOverrideError(
        result.body.error?.code === 'LATE_FUTURE'
          ? t('attendance.error.lateFuture')
          : apiErrorMessage(result.body, t('admin.attendance.error.override')),
      );
      return;
    }
    setSuccess(t('admin.attendance.success'));
    setOverride(null);
    setReason('');
    await loadRows(filters);
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <PageHeader
          title={t('admin.attendance.title')}
          subtitle={t('admin.attendance.subtitle')}
        />

        <div className="flex w-full flex-col gap-4">
          <div className="flex w-full flex-col gap-3 lg:flex-row lg:items-end">
            <div className="relative min-w-0 flex-1">
              <Input
                label={t('admin.attendance.searchLabel')}
                placeholder={t('admin.attendance.searchPlaceholder')}
                value={search}
                role="combobox"
                aria-expanded={showStudentSuggestions}
                aria-controls={STUDENT_SEARCH_LISTBOX_ID}
                aria-autocomplete="list"
                aria-haspopup="listbox"
                aria-activedescendant={
                  activeSuggestionIndex >= 0
                    ? `${STUDENT_SEARCH_LISTBOX_ID}-option-${studentSuggestions[activeSuggestionIndex]!.id}`
                    : undefined
                }
                onKeyDown={handleStudentSearchKeyDown}
                onChange={(e) => {
                  setSearch(e.target.value);
                  if (pinnedStudent && e.target.value !== pinnedStudent.name) {
                    setFilters((prev) => ({ ...prev, studentId: null }));
                  }
                }}
              />
              {showStudentSuggestions ? (
                <ul
                  id={STUDENT_SEARCH_LISTBOX_ID}
                  className="absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-md border border-border bg-surface-elevated divide-y divide-border"
                  role="listbox"
                  aria-label={t('admin.attendance.searchLabel')}
                >
                  {studentSuggestions.map((student, index) => (
                    <li
                      key={student.id}
                      id={`${STUDENT_SEARCH_LISTBOX_ID}-option-${student.id}`}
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
                        onClick={() => pinStudent(student)}
                      >
                        <span className="font-medium text-text">{student.name}</span>
                        <span className="text-sm text-muted-foreground">
                          {t('roster.students.admission')}: {student.admission_no}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <Button
              type="button"
              variant="secondary"
              className="relative w-full shrink-0 sm:w-auto lg:mb-0"
              title={t('admin.attendance.openFilters')}
              aria-label={
                activeFilters
                  ? t('admin.attendance.filtersActive')
                  : t('admin.attendance.openFilters')
              }
              onClick={() => setFiltersOpen(true)}
            >
              <SlidersHorizontal className="size-4" aria-hidden />
              {activeFilters ? (
                <span
                  className="absolute top-2 right-2 size-2 rounded-full bg-primary"
                  aria-hidden
                />
              ) : null}
            </Button>
          </div>

          {pinnedStudent ? (
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>{t('admin.attendance.selectedStudent')}:</span>
              <Badge tone="default">{pinnedStudent.name}</Badge>
              <Button
                type="button"
                variant="ghost"
                className="h-auto px-2 py-1 text-sm"
                onClick={() => {
                  const nextFilters = { ...filters, studentId: null };
                  setFilters(nextFilters);
                  setSearch('');
                  void loadRows(nextFilters);
                }}
              >
                {t('admin.attendance.clearStudent')}
              </Button>
            </div>
          ) : null}

          {error ? <ErrorState message={error} onRetry={retryLoad} /> : null}
          {success ? (
            <p
              className="rounded-md border border-success/40 bg-success-muted px-4 py-3 text-sm text-success"
              role="status"
              aria-live="polite"
            >
              {success}
            </p>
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
                  label={t('admin.attendance.column.student')}
                  sortKey="student"
                  activeSortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={(key) => toggleSort(key as AttendanceSortKey)}
                />
                {showDateColumn ? (
                  <SortableTableHeadCell
                    label={t('admin.attendance.date')}
                    sortKey="date"
                    activeSortKey={sortKey}
                    sortDirection={sortDirection}
                    onSort={(key) => toggleSort(key as AttendanceSortKey)}
                  />
                ) : null}
                <SortableTableHeadCell
                  label={t('admin.attendance.statusColumn')}
                  sortKey="status"
                  activeSortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={(key) => toggleSort(key as AttendanceSortKey)}
                />
                <SortableTableHeadCell
                  label={t('admin.attendance.changedBy')}
                  sortKey="changedBy"
                  activeSortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={(key) => toggleSort(key as AttendanceSortKey)}
                />
                <TableHeadCell className="text-center">{t('roster.students.actions')}</TableHeadCell>
              </tr>
            </TableHead>
            <tbody>
              {loadingBootstrap || loadingRows ? (
                <TableSkeletonRows columns={columnCount} />
              ) : filteredRows.length === 0 ? (
                <TableEmptyRow
                  colSpan={columnCount}
                  message={
                    !hasLoaded ? t('admin.attendance.tableEmpty') : t('admin.attendance.noMatches')
                  }
                />
              ) : (
                rowGroups.map((group) => (
                  <Fragment key={group.key}>
                    <tr className="bg-surface-sunken">
                      <td colSpan={columnCount} className="px-4 py-2 font-semibold text-text">
                        {group.className} · {group.divisionName}
                      </td>
                    </tr>
                    {group.rows.map((row) => (
                        <tr key={row.rowKey}>
                          <td className="px-4 py-3">
                            <p className="font-medium text-text">{row.studentName}</p>
                            {row.admissionNo ? (
                              <p className="font-mono text-xs tabular-nums text-muted-foreground">
                                {t('roster.students.admission')}: {row.admissionNo}
                              </p>
                            ) : null}
                          </td>
                          {showDateColumn ? (
                            <td className="px-4 py-3 whitespace-nowrap">{row.date}</td>
                          ) : null}
                          <td className="px-4 py-3">
                            <Badge tone={row.lateAt ? 'warning' : statusTone(row.status)}>
                              {statusText(row.status, row.lateAt)}
                            </Badge>
                            {row.halfLeave ? (
                              <p className="mt-1 text-sm text-muted-foreground">
                                {t(`attendance.halfLeave.${row.halfLeave}`)}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {row.lastChangedBy
                              ? t(`admin.attendance.changedBy.${row.lastChangedBy}`)
                              : '—'}
                          </td>
                          <td className="px-4 py-3 text-center">
                            {row.editable ? (
                              <TableRowActionsMenu
                                triggerLabel={t('roster.table.openActionsFor', { name: row.studentName })}
                                triggerTitle={t('roster.table.openActions')}
                                actions={STATUS_OPTIONS.map((status) => ({
                                  id: status,
                                  label: statusLabels[status],
                                  icon: statusActionIcon(status),
                                  // "Late" stays open so the time can be changed.
                                  disabled: status !== 'late' && row.status === status && !row.lateAt,
                                  onSelect: () => openOverride(row, status),
                                }))}
                              />
                            ) : (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </td>
                        </tr>
                    ))}
                  </Fragment>
                ))
              )}
            </tbody>
          </DataTable>
        </div>
      </PageLayout>

      {filtersOpen ? (
        <SidePanel
          title={t('admin.attendance.filters')}
          onClose={() => setFiltersOpen(false)}
          footer={
            <SidePanelFooter>
              <Button type="button" onClick={applyFilters}>
                {t('admin.attendance.applyFilters')}
              </Button>
              <Button type="button" variant="ghost" onClick={clearFilters}>
                {t('admin.attendance.clearFilters')}
              </Button>
            </SidePanelFooter>
          }
        >
          <div className="flex flex-col gap-4">
            <FieldSelect
              label={t('admin.attendance.division')}
              value={filters.divisionId}
              onChange={(value) =>
                setFilters((prev) => ({
                  ...prev,
                  divisionId: value,
                  studentId: value ? null : prev.studentId,
                }))
              }
              options={divisions.map((d) => ({ value: d.id, label: d.label }))}
              required={false}
            />
            <DatePickerField
              label={t('admin.attendance.fromDate')}
              value={filters.fromDate}
              onChange={(value) => setFilters((prev) => ({ ...prev, fromDate: value }))}
            />
            <DatePickerField
              label={t('admin.attendance.toDate')}
              value={filters.toDate}
              onChange={(value) => setFilters((prev) => ({ ...prev, toDate: value }))}
            />
            <p className="text-sm text-muted-foreground">{t('admin.attendance.filtersHint')}</p>
          </div>
        </SidePanel>
      ) : null}

      <Dialog open={override != null} onOpenChange={(open) => !open && setOverride(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('admin.attendance.confirmOverride')}</DialogTitle>
            {override ? (
              <p className="text-sm text-muted-foreground">
                {`${override.studentName} · ${override.date}: ${statusText(override.currentStatus, override.currentLateAt)} → ${statusLabels[override.nextStatus]}`}
              </p>
            ) : null}
          </DialogHeader>
          {override ? (
            <AttendanceStatusSelect
              value={override.nextStatus}
              labels={statusLabels}
              onChange={(next) => setOverride({ ...override, nextStatus: next })}
            />
          ) : null}
          {override?.nextStatus === 'late' ? (
            <Input
              label={t('attendance.cameAt')}
              type="time"
              value={lateAt}
              onChange={(e) => setLateAt(e.target.value)}
              required
            />
          ) : null}
          <Input
            label={t('admin.attendance.reason')}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          {overrideError ? (
            <p className="text-sm text-error" role="alert">
              {overrideError}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOverride(null)}>
              {t('common.close')}
            </Button>
            <Button type="button" onClick={() => void confirmOverride()} disabled={submitting}>
              {t('admin.attendance.override')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
