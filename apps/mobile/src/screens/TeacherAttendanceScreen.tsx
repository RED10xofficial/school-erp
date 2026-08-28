import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { GlassPanel } from '../components/GlassPanel';
import { GlassPressable } from '../components/GlassPressable';
import { GlassPrimaryButton } from '../components/GlassPrimaryButton';
import type { AttendanceMarkStatus, TeacherAttendanceSheet } from '../lib/api';
import {
  getTeacherAttendanceMobile,
  patchTeacherAttendanceMobile,
  putTeacherAttendanceMobile,
} from '../lib/api';
import { getSessionToken } from '../lib/session';
import { glassScrollInsets } from '../theme/glassInsets';
import { colors, glass, radius, spacing, touch, type as typeScale } from '../theme/tokens';
import { fonts } from '../theme/typography';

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

type MarkMap = Record<string, AttendanceMarkStatus | null>;

export function TeacherAttendanceScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [date, setDate] = useState(todayIso);
  const [sheet, setSheet] = useState<TeacherAttendanceSheet | null>(null);
  const [marks, setMarks] = useState<MarkMap>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);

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
    const result = await getTeacherAttendanceMobile(token, date);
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
      next[row.student_id] =
        row.status === 'unmarked' ? null : (row.status as AttendanceMarkStatus);
    }
    setMarks(next);
    setLoading(false);
  }, [date, t]);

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
    setError(null);
    const token = await getSessionToken();
    if (!token) {
      setError(t('teacher.attendance.error.submit'));
      setSubmitting(false);
      return;
    }

    if (!sheet.submitted) {
      const payload = editableRows.map((row) => ({
        student_id: row.student_id,
        status: marks[row.student_id]!,
      }));
      const result = await putTeacherAttendanceMobile(token, { date, marks: payload });
      if (!result.ok) {
        setError(t('teacher.attendance.error.submit'));
        setSubmitting(false);
        return;
      }
    } else {
      for (const row of editableRows) {
        const next = marks[row.student_id];
        const prev =
          row.status === 'unmarked' ? null : (row.status as AttendanceMarkStatus | null);
        if (!next || next === prev) continue;
        const patch = await patchTeacherAttendanceMobile(token, row.student_id, {
          date,
          status: next,
        });
        if (!patch.ok) {
          setError(t('teacher.attendance.error.submit'));
          setSubmitting(false);
          return;
        }
      }
    }

    setSubmitting(false);
    void load();
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primaryBrand} />
        <Text style={styles.muted}>{t('teacher.attendance.loading')}</Text>
      </View>
    );
  }

  if (blocked) {
    return (
      <View style={[styles.center, glassScrollInsets()]}>
        <GlassPanel style={styles.banner}>
          <Text style={styles.warningText}>{t('teacher.attendance.noClassTeacher')}</Text>
        </GlassPanel>
      </View>
    );
  }

  if (error || !sheet) {
    return (
      <View style={[styles.center, glassScrollInsets()]}>
        <GlassPanel style={styles.banner}>
          <Text style={styles.errorText}>{error ?? t('teacher.attendance.error.load')}</Text>
        </GlassPanel>
      </View>
    );
  }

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
        <Text style={styles.title}>{t('teacher.attendance.title')}</Text>

        <GlassPanel style={styles.dateRow}>
        <GlassPressable
          haptic="light"
          onPress={() => setDate((d) => shiftDate(d, -1))}
          accessibilityRole="button"
          style={styles.dateBtn}
        >
          <Text style={styles.dateBtnText}>‹</Text>
        </GlassPressable>
        <View style={styles.dateCenter}>
          <Text style={styles.classLabel}>{header}</Text>
          <Text style={styles.dateLabel}>{formatDateLabel(date)}</Text>
        </View>
        <GlassPressable
          haptic="light"
          onPress={() => setDate((d) => shiftDate(d, 1))}
          accessibilityRole="button"
          style={styles.dateBtn}
        >
          <Text style={styles.dateBtnText}>›</Text>
        </GlassPressable>
        </GlassPanel>

        {sheet.students.map((row) => (
          <GlassPanel key={row.student_id} style={styles.studentRow}>
            <Text style={styles.studentName}>{row.display_name}</Text>
            {row.editable ? (
              <StatusPicker
                value={marks[row.student_id]}
                onChange={(status) =>
                  setMarks((prev) => ({ ...prev, [row.student_id]: status }))
                }
              />
            ) : (
              <Text style={styles.unmarked}>{t('teacher.attendance.status.unmarked')}</Text>
            )}
          </GlassPanel>
        ))}

        <View style={styles.footer}>
          {!allMarked ? (
            <Text style={styles.hint}>{t('teacher.attendance.allMarked')}</Text>
          ) : null}
          <GlassPrimaryButton
            onPress={() => void handleSubmit()}
            disabled={!allMarked || submitting}
            loading={submitting}
          >
            {sheet.submitted
              ? t('teacher.attendance.saveCorrections')
              : t('teacher.attendance.submit')}
          </GlassPrimaryButton>
        </View>
      </View>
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

const styles = StyleSheet.create({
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
    color: colors.primaryBrand,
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
  studentName: {
    flex: 1,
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
});
