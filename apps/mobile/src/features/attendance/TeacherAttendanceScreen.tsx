import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassCard } from '../../ui/glass/GlassCard';
import { GlassPressable } from '../../ui/glass/GlassPressable';
import { GlassButton } from '../../ui/glass/GlassButton';
import {
  getTeacherAttendanceMobile,
  getTeacherLowAttendanceMobile,
  patchTeacherAttendanceMobile,
  putTeacherAttendanceMobile,
} from '../../api/attendance';
import type { AttendanceMarkStatus, ClassLowAttendance, TeacherAttendanceSheet } from '../../api/attendance';
import { callAuthed } from '../../api/http';
import { queryClient } from '../../api/query-client';
import { teacherKeys } from '../../api/query-keys';
import { toTime } from '../../lib/dates';
import { Notice } from '../../ui/layout/Notice';
import { ScreenHeader } from '../../ui/layout/ScreenHeader';
import { TimePicker } from '../../ui/TimePicker';
import { useClassHealth } from '../health/useClassHealth';
import { LeavingEarlyCard } from './LeavingEarlyCard';
import { getSessionToken } from '../../lib/session';
import { glassScrollInsets } from '../../theme/glassInsets';
import { createThemedStyles } from '../../theme/createThemedStyles';
import { useAppTheme } from '../../theme/ThemeProvider';
import { radius, spacing, touch, type as typeScale } from '../../theme/tokens';
import { fonts } from '../../theme/typography';

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

function shiftDate(iso: string, delta: number) {
  const d = new Date(`${iso}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

function formatDateLabel(iso: string) {
  return new Date(`${iso}T12:00:00.000Z`).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

type Mark = { status: AttendanceMarkStatus; lateAt: string | null };
type MarkMap = Record<string, Mark | null>;

const savedMark = ({ status, late_at }: TeacherAttendanceSheet['students'][number]): Mark | null =>
  status === 'unmarked' ? null : { status, lateAt: late_at };

type Props = {
  /** F40 — a substitute keeps the attendance of another class, on this day only. */
  cover?: { divisionId: string; date: string; onBack: () => void };
};

export function TeacherAttendanceScreen({ cover }: Props) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [date, setDate] = useState(() => cover?.date ?? todayIso());
  const divisionId = cover?.divisionId;
  const [sheet, setSheet] = useState<TeacherAttendanceSheet | null>(null);
  const [marks, setMarks] = useState<MarkMap>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  /** Kept apart from `error`, which replaces the list: unsaved marks must stay on screen. */
  const [saveError, setSaveError] = useState<string | null>(null);
  const [pickingFor, setPickingFor] = useState<string | null>(null);
  const low = useQuery({
    queryKey: teacherKeys.attendanceLow(),
    queryFn: () => callAuthed<ClassLowAttendance>(getTeacherLowAttendanceMobile),
  });
  const lowPercent = new Map(low.data?.students.map((s) => [s.student_id, s.percent]));

  const health = useClassHealth();
  const withAlert = new Set(health.data?.filter((r) => r.alert).map((r) => r.student_id));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setBlocked(false);
    const token = await getSessionToken();
    if (!token) {
      setError(t('teacher.attendance.error.load'));
      setLoading(false);
      return;
    }
    const result = await getTeacherAttendanceMobile(token, date, divisionId);
    if (result.status === 403) {
      setBlocked(true);
      setSheet(null);
      setLoading(false);
      return;
    }
    if (!result.ok) {
      setError(t('teacher.attendance.error.load'));
      setLoading(false);
      return;
    }
    const body = result.body as TeacherAttendanceSheet;
    setSheet(body);
    const next: MarkMap = {};
    for (const row of body.students) {
      if (!row.editable) {
        next[row.student_id] = null;
        continue;
      }
      next[row.student_id] = savedMark(row);
    }
    setMarks(next);
    setLoading(false);
  }, [date, divisionId, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const editableRows = useMemo(
    () => sheet?.students.filter((s) => s.editable) ?? [],
    [sheet],
  );

  const allMarked = useMemo(
    () => editableRows.every((row) => marks[row.student_id] != null),
    [editableRows, marks],
  );

  async function handleSubmit() {
    if (!sheet || !allMarked) return;
    setSubmitting(true);
    setSaveError(null);
    const failed = (code?: string) =>
      setSaveError(t(code === 'LATE_FUTURE' ? 'attendance.error.lateFuture' : 'teacher.attendance.error.submit'));
    const token = await getSessionToken();
    if (!token) {
      failed();
      setSubmitting(false);
      return;
    }

    if (!sheet.submitted) {
      const payload = editableRows.map((row) => ({
        student_id: row.student_id,
        status: marks[row.student_id]!.status,
        late_at: marks[row.student_id]!.lateAt,
      }));
      const result = await putTeacherAttendanceMobile(token, { date, division_id: divisionId, marks: payload });
      if (!result.ok) {
        failed(result.body.error?.code);
        setSubmitting(false);
        return;
      }
    } else {
      for (const row of editableRows) {
        const next = marks[row.student_id];
        const prev = savedMark(row);
        if (!next || (next.status === prev?.status && next.lateAt === prev.lateAt)) continue;
        const patch = await patchTeacherAttendanceMobile(token, row.student_id, {
          date,
          status: next.status,
          late_at: next.lateAt,
        });
        if (!patch.ok) {
          failed(patch.body.error?.code);
          setSubmitting(false);
          return;
        }
      }
    }

    setSubmitting(false);
    void queryClient.invalidateQueries({ queryKey: teacherKeys.attendanceLow() });
    void queryClient.invalidateQueries({ queryKey: teacherKeys.covers() });
    void load();
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.brandText} />
        <Text style={styles.muted}>{t('teacher.attendance.loading')}</Text>
      </View>
    );
  }

  if (blocked) {
    return (
      <View style={[styles.center, glassScrollInsets()]}>
        <GlassCard style={styles.banner}>
          <Text style={styles.warningText}>{t(cover ? 'teacher.covers.classError' : 'teacher.attendance.noClassTeacher')}</Text>
        </GlassCard>
      </View>
    );
  }

  if (error || !sheet) {
    return (
      <View style={[styles.center, glassScrollInsets()]}>
        <GlassCard style={styles.banner}>
          <Text style={styles.errorText}>{error ?? t('teacher.attendance.error.load')}</Text>
        </GlassCard>
      </View>
    );
  }

  const setMark = (studentId: string, status: AttendanceMarkStatus, lateAt: string | null) => {
    setSaveError(null);
    setMarks((prev) => ({ ...prev, [studentId]: { status, lateAt } }));
  };
  const lateLabel = (mark: Mark | null | undefined) =>
    mark?.lateAt ? t('attendance.lateAt', { time: mark.lateAt }) : t('teacher.attendance.cameLate');
  const picked = pickingFor ? marks[pickingFor] : null;
  const pickLate = (studentId: string, lateAt: string | null) => {
    setPickingFor(null);
    setMark(studentId, 'present', lateAt);
  };

  const header = `${sheet.class_division.class_name} · ${sheet.class_division.division_name}`;

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[
        glassScrollInsets(),
        { paddingTop: Math.max(insets.top, spacing.md) + spacing.sm },
      ]}
      keyboardShouldPersistTaps="handled"
      nestedScrollEnabled
    >
      <View style={styles.stack}>
        {cover ? (
          <ScreenHeader title={t('teacher.attendance.title')} onBack={cover.onBack} />
        ) : (
          <Text style={styles.title}>{t('teacher.attendance.title')}</Text>
        )}

        <GlassCard style={styles.dateRow}>
        {cover ? null : (
          <GlassPressable
            haptic="light"
            onPress={() => setDate((d) => shiftDate(d, -1))}
            accessibilityRole="button"
            style={styles.dateBtn}
          >
            <Text style={styles.dateBtnText}>‹</Text>
          </GlassPressable>
        )}
        <View style={styles.dateCenter}>
          <Text style={styles.classLabel}>{header}</Text>
          <Text style={styles.dateLabel}>{formatDateLabel(date)}</Text>
        </View>
        {cover ? null : (
          <GlassPressable
            haptic="light"
            onPress={() => setDate((d) => shiftDate(d, 1))}
            accessibilityRole="button"
            style={styles.dateBtn}
          >
            <Text style={styles.dateBtnText}>›</Text>
          </GlassPressable>
        )}
        </GlassCard>

        {!cover && date === todayIso() ? <LeavingEarlyCard /> : null}

        {sheet.students.map((row) => (
          <GlassCard key={row.student_id} style={styles.studentRow}>
            <View style={styles.studentInfo}>
              <Text style={styles.studentName}>{row.display_name}</Text>
              {row.half_leave ? (
                <Text style={styles.low}>{t(`attendance.halfLeave.${row.half_leave}`)}</Text>
              ) : null}
              {withAlert.has(row.student_id) ? (
                <Text style={styles.alert}>{t('teacher.attendance.alert')}</Text>
              ) : null}
              {lowPercent.has(row.student_id) ? (
                <Text style={styles.low}>
                  {t('teacher.attendance.low', { percent: lowPercent.get(row.student_id) })}
                </Text>
              ) : null}
              {marks[row.student_id]?.status === 'present' ? (
                <GlassPressable
                  haptic="light"
                  onPress={() => setPickingFor(row.student_id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${row.display_name}, ${lateLabel(marks[row.student_id])}`}
                  hitSlop={12}
                  style={styles.lateLink}
                >
                  <Text style={[styles.lateText, marks[row.student_id]?.lateAt ? styles.low : null]}>
                    {lateLabel(marks[row.student_id])}
                  </Text>
                </GlassPressable>
              ) : null}
            </View>
            {row.editable ? (
              <StatusPicker
                value={marks[row.student_id]?.status ?? null}
                // Tapping "present" again must not lose the arrival time.
                onChange={(status) =>
                  setMark(row.student_id, status, status === 'present' ? (marks[row.student_id]?.lateAt ?? null) : null)
                }
              />
            ) : (
              <Text style={styles.unmarked}>{t('teacher.attendance.status.unmarked')}</Text>
            )}
          </GlassCard>
        ))}

        <View style={styles.footer}>
          {saveError ? <Notice message={saveError} /> : null}
          {!allMarked ? (
            <Text style={styles.hint}>{t('teacher.attendance.allMarked')}</Text>
          ) : null}
          <GlassButton
            onPress={() => void handleSubmit()}
            disabled={!allMarked || submitting}
            loading={submitting}
          >
            {sheet.submitted
              ? t('teacher.attendance.saveCorrections')
              : t('teacher.attendance.submit')}
          </GlassButton>
        </View>
      </View>
      {pickingFor ? (
        <TimePicker
          title={t('attendance.cameAt')}
          value={picked?.lateAt ?? toTime(new Date())}
          onClose={() => setPickingFor(null)}
          onPick={(time) => pickLate(pickingFor, time)}
          clear={
            picked?.lateAt
              ? { label: t('teacher.attendance.notLate'), onPress: () => pickLate(pickingFor, null) }
              : undefined
          }
        />
      ) : null}
    </ScrollView>
  );
}

function StatusPicker({
  value,
  onChange,
}: {
  value: AttendanceMarkStatus | null;
  onChange: (status: AttendanceMarkStatus) => void;
}) {
  const styles = useStyles();
  const { t } = useTranslation();
  const options: AttendanceMarkStatus[] = ['present', 'absent', 'leave'];
  const labels: Record<AttendanceMarkStatus, string> = {
    present: t('teacher.attendance.status.present'),
    absent: t('teacher.attendance.status.absent'),
    leave: t('teacher.attendance.status.leave'),
  };

  return (
    <View style={styles.picker}>
      {options.map((opt) => {
        const selected = value === opt;
        return (
          <GlassPressable
            key={opt}
            haptic="selection"
            onPress={() => onChange(opt)}
            accessibilityRole="button"
            accessibilityLabel={labels[opt]}
            accessibilityState={{ selected }}
            style={[styles.chip, selected ? styles.chipSelected : null]}
          >
            <Text style={[styles.chipText, selected ? styles.chipTextSelected : null]}>
              {labels[opt].charAt(0)}
            </Text>
          </GlassPressable>
        );
      })}
    </View>
  );
}

const useStyles = createThemedStyles(({ colors, glass }) => ({
  scroll: { flex: 1 },
  stack: { gap: spacing.md },
  title: {
    fontSize: typeScale.display,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  banner: { padding: spacing.md, alignSelf: 'stretch' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  muted: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  errorText: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.error,
    textAlign: 'center',
  },
  warningText: {
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.warning,
    textAlign: 'center',
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
  },
  dateBtn: {
    minWidth: touch.min,
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateBtnText: {
    fontSize: typeScale.input,
    color: colors.brandText,
    fontFamily: fonts.semibold,
  },
  dateCenter: { flex: 1, alignItems: 'center', gap: spacing.sm },
  classLabel: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.text,
  },
  dateLabel: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  studentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    padding: spacing.lg,
  },
  studentInfo: { flex: 1, gap: 2 },
  low: { fontSize: typeScale.caption, fontFamily: fonts.semibold, color: colors.warningText },
  alert: { fontSize: typeScale.caption, fontFamily: fonts.semibold, color: colors.error },
  lateLink: { alignSelf: 'flex-start', paddingVertical: 4 },
  lateText: { fontSize: typeScale.caption, fontFamily: fonts.semibold, color: colors.brandText },
  studentName: {
    fontSize: typeScale.input,
    fontFamily: fonts.regular,
    color: colors.text,
  },
  unmarked: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
  },
  picker: { flexDirection: 'row', gap: spacing.sm },
  chip: {
    minWidth: touch.min,
    minHeight: touch.min,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: glass.chromeBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  chipSelected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  chipText: {
    fontSize: typeScale.link,
    fontFamily: fonts.semibold,
    color: colors.textMuted,
  },
  chipTextSelected: { color: colors.primaryForeground },
  footer: { gap: spacing.md, paddingTop: spacing.sm },
  hint: {
    fontSize: typeScale.link,
    fontFamily: fonts.regular,
    color: colors.textMuted,
    textAlign: 'center',
  },
}));
