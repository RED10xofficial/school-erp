import type { AdminAnnouncementSummary, AdminAudience } from './announcements-api';
import type { ClassWithDivisions, StudentAdmin, Teacher } from './roster-api';

export type AnnounceComposePreset = {
  audience?: AdminAudience;
  groupId?: string;
  title?: string;
  body?: string;
};

/** The school's clock (India), YYYY-MM-DDTHH:MM, whatever this computer is set to. */
export const schoolDateTime = (date = new Date()) => new Date(date.getTime() + 330 * 60_000).toISOString().slice(0, 16);
export const schoolToday = () => schoolDateTime().slice(0, 10);

export function formatAnnouncementWhen(iso: string, language?: string) {
  // Day before month in English too, as the school writes it.
  return new Date(iso).toLocaleString(language === 'en' ? 'en-IN' : language, {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function audienceScopeLabel(
  row: AdminAnnouncementSummary,
  classes: ClassWithDivisions[],
  students: StudentAdmin[],
  teachers: Teacher[],
  t: (key: string, opts?: Record<string, string>) => string,
) {
  if (row.audience === 'school') return t('admin.announce.audience.school');
  if (row.audience === 'all_teachers') return t('admin.announce.audience.all_teachers');
  if (row.audience === 'teacher') {
    const teacher = teachers.find((item) => item.id === row.teacher_id);
    return teacher ? teacher.display_name : row.teacher_id ?? '—';
  }
  if (row.audience === 'custom_group') {
    return t('admin.announce.scope.group', { name: row.group_name ?? '—' });
  }
  const cls = classes.find((c) => c.id === row.class_id);
  if (row.audience === 'fee_overdue') {
    const division = cls?.divisions.find((d) => d.id === row.division_id);
    const days = row.min_days_overdue ?? 1;
    return [
      t('admin.announce.audience.fee_overdue'),
      cls?.name,
      division?.name,
      days > 1 ? t('admin.announce.scope.minDays', { days: String(days) }) : null,
    ]
      .filter(Boolean)
      .join(' · ');
  }
  if (row.audience === 'class') {
    return cls ? t('admin.announce.scope.class', { name: cls.name }) : row.class_id ?? '—';
  }
  const div = cls?.divisions.find((d) => d.id === row.division_id);
  if (row.audience === 'division') {
    return div && cls
      ? t('admin.announce.scope.division', { className: cls.name, divisionName: div.name })
      : row.division_id ?? '—';
  }
  const student = students.find((s) => s.id === row.student_id);
  return student ? student.name : row.student_id ?? '—';
}

export type AnnouncementDashboardStats = {
  total: number;
  thisMonth: number;
  schoolWide: number;
  targeted: number;
  recent: AdminAnnouncementSummary[];
};

const SCHOOL_WIDE: AdminAudience[] = ['school', 'all_teachers'];

export function summarizeAnnouncements(items: AdminAnnouncementSummary[]): AnnouncementDashboardStats {
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  return {
    total: items.length,
    thisMonth: items.filter((item) => new Date(item.published_at) >= monthStart).length,
    schoolWide: items.filter((item) => SCHOOL_WIDE.includes(item.audience)).length,
    targeted: items.filter((item) => !SCHOOL_WIDE.includes(item.audience)).length,
    recent: items.slice(0, 3),
  };
}
