import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import { AppShell } from '../components/AppShell';
import { Badge } from '../components/Badge';
import { ErrorState } from '../components/ErrorState';
import { DataTable, PageEmpty, PageHeader, PageLayout, TableHead, TableHeadCell } from '../components/PageLayout';
import type { MeUser } from '../lib/auth-api';
import { meetingDate, meetingsApi, type MeetingDetail } from '../lib/meetings-api';

/** F35 — who booked with each teacher, and who came. The teachers' notes are not shown here. */
export function MeetingDetailPage({ user, onLogout }: { user: MeUser; onLogout: () => void }) {
  const { t, i18n } = useTranslation();
  const { meetingId = '' } = useParams();
  const [meeting, setMeeting] = useState<MeetingDetail | null>(null);
  const [error, setError] = useState<'load' | 'NOT_FOUND' | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const res = await meetingsApi.get(meetingId);
    if (res.ok) setMeeting(res.body);
    else setError(res.status === 404 ? 'NOT_FOUND' : 'load');
  }, [meetingId]);

  useEffect(() => {
    void load();
  }, [load]);

  function came(attended: boolean | null) {
    if (attended === null) return null;
    return (
      <Badge tone={attended ? 'success' : 'warning'}>
        {t(attended ? 'admin.meetings.came' : 'admin.meetings.didNotCome')}
      </Badge>
    );
  }

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <Link
          to="/admin/meetings"
          className="inline-flex w-fit items-center gap-2 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t('admin.meetings.title')}
        </Link>
        {error ? (
          <ErrorState
            message={t(`admin.meetings.error.${error}`)}
            onRetry={error === 'load' ? () => void load() : undefined}
          />
        ) : null}
        {meeting ? (
          <>
            <PageHeader
              title={meeting.title}
              subtitle={`${meetingDate(meeting.date, i18n.language)}, ${meeting.start}–${meeting.end}`}
              action={
                meeting.status === 'cancelled' ? (
                  <Badge tone="error">{t('admin.meetings.status.cancelled')}</Badge>
                ) : null
              }
            />
            <p className="text-sm text-text">
              {t('admin.meetings.families', { booked: meeting.students_booked, students: meeting.students })}
            </p>
            {meeting.teachers.length === 0 ? (
              <PageEmpty message={t('admin.meetings.noTeachers')} />
            ) : (
              <DataTable>
                <TableHead>
                  <tr>
                    <TableHeadCell>{t('admin.meetings.col.teacher')}</TableHeadCell>
                    <TableHeadCell>{t('admin.meetings.field.classes')}</TableHeadCell>
                    <TableHeadCell>{t('admin.meetings.col.booked')}</TableHeadCell>
                    <TableHeadCell>{t('admin.meetings.col.bookings')}</TableHeadCell>
                  </tr>
                </TableHead>
                <tbody>
                  {meeting.teachers.map((teacher) => (
                    <tr key={teacher.teacher_id} className="align-top">
                      <td className="px-4 py-3 font-medium text-text">{teacher.name}</td>
                      <td className="px-4 py-3 text-text">
                        {teacher.class_labels.join(', ') || t('admin.meetings.notTeaching')}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-text">
                        {t('admin.meetings.bookedOf', {
                          booked: teacher.bookings.length,
                          slots: meeting.slots_per_teacher,
                        })}
                      </td>
                      <td className="px-4 py-3 text-text">
                        {teacher.bookings.length === 0 ? (
                          <span className="text-muted-foreground">{t('admin.meetings.noBookings')}</span>
                        ) : (
                          <ul className="flex flex-col gap-2">
                            {teacher.bookings.map((booking) => (
                              <li key={booking.time} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span className="font-medium">{booking.time}</span>
                                <span>
                                  {booking.student_name}, {booking.class_label}
                                </span>
                                {came(booking.attended)}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
            )}
          </>
        ) : error ? null : (
          <Skeleton className="h-64 w-full" />
        )}
      </PageLayout>
    </AppShell>
  );
}
