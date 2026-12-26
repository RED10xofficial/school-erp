import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, UserRoundCog } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { AppShell } from '../components/AppShell';
import type { MeUser } from '../lib/auth-api';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import {
  DataTable,
  PageHeader,
  PageLayout,
  PageSurface,
  TableHead,
  TableHeadCell,
} from '../components/PageLayout';
import { rosterApi, type AdminStudentProfile, type LinkedContact } from '../lib/roster-api';
import { formatInr, statusTone } from '../lib/fees-api';
import { ReassignPrimaryPanel } from './ReassignPrimaryPanel';
import { StudentDocumentsSection } from './StudentDocumentsSection';
import { StudentGuardiansSection } from './StudentGuardiansSection';
import { StudentHealthSection } from './StudentHealthSection';
import {
  DetailRow,
  DetailSection,
  formatStudentDate,
  leaveStatusTone,
  StudentDetailSkeleton,
} from './student-detail-parts';

type StudentDetailPageProps = { user: MeUser; onLogout: () => void };

export function StudentDetailPage({ user, onLogout }: StudentDetailPageProps) {
  const { t } = useTranslation();
  const { studentId = '' } = useParams();
  const [profile, setProfile] = useState<AdminStudentProfile | null>(null);
  const [contacts, setContacts] = useState<LinkedContact[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reassignOpen, setReassignOpen] = useState(false);

  const load = useCallback(async (opts?: { quiet?: boolean }) => {
    if (!studentId) return;
    if (!opts?.quiet) setLoading(true);
    setError(null);
    const res = await rosterApi.getStudentProfile(studentId);
    if (!res.ok) {
      setError(t('admin.studentDetail.error.load'));
      setProfile(null);
      setLoading(false);
      return;
    }
    setProfile(res.body);
    setLoading(false);
  }, [studentId, t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!reassignOpen || contacts.length > 0) return;
    void rosterApi.listLinkedContacts().then((res) => {
      if (res.ok) setContacts(res.body.items);
    });
  }, [contacts.length, reassignOpen]);

  const headerAction = profile ? (
    <Button variant="ghost" type="button" onClick={() => setReassignOpen(true)}>
      <UserRoundCog className="size-4" aria-hidden />
      {t('roster.students.reassign')}
    </Button>
  ) : null;

  return (
    <AppShell user={user} onLogout={onLogout}>
      <PageLayout>
        <Link
          to="/admin/students"
          className="inline-flex w-fit items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          <ArrowLeft className="size-4" aria-hidden />
          {t('admin.studentDetail.back')}
        </Link>

        {loading ? (
          <div
            className="flex flex-col gap-6"
            role="status"
            aria-busy="true"
            aria-label={t('admin.studentDetail.loading')}
          >
            <StudentDetailSkeleton />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : profile ? (
          <>
            <PageHeader
              title={profile.student.name}
              subtitle={t('admin.studentDetail.subtitle', {
                admission: profile.student.admission_no,
                classLabel: profile.student.class_label,
              })}
              action={headerAction}
            />

            <PageSurface className="overflow-hidden">
              <dl className="grid grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-border">
                {[
                  { label: t('admin.studentDetail.stat.approvedDays'), value: profile.leave.approved_days },
                  { label: t('admin.studentDetail.stat.pendingLeave'), value: profile.leave.pending_count },
                  { label: t('admin.studentDetail.stat.enrolledServices'), value: profile.extra_services.enrolled.length },
                  { label: t('admin.studentDetail.stat.waitlistedServices'), value: profile.extra_services.waitlisted.length },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="border-b border-border px-5 py-4 last:border-b-0 odd:border-r lg:border-b-0 lg:odd:border-r-0"
                  >
                    <dt className="text-sm text-muted-foreground">{item.label}</dt>
                    <dd className="mt-1 text-2xl font-semibold tabular-nums text-text">{item.value}</dd>
                  </div>
                ))}
              </dl>
            </PageSurface>

            <div className="grid gap-6 xl:grid-cols-2">
              <DetailSection title={t('admin.studentDetail.section.student')}>
                <DetailRow label={t('roster.students.admission')} value={profile.student.admission_no} />
                <DetailRow label={t('roster.students.class')} value={profile.student.class_label} />
                {profile.student.past_classes.length > 0 ? (
                  <DetailRow
                    label={t('admin.studentDetail.field.pastClasses')}
                    value={profile.student.past_classes.map((p) => `${p.class_label} (${p.school_year})`).join(', ')}
                  />
                ) : null}
                <DetailRow
                  label={t('admin.studentDetail.field.classTeacher')}
                  value={
                    profile.class_teacher ? (
                      <>
                        {profile.class_teacher.display_name}
                        <span className="block text-muted-foreground">{profile.class_teacher.email}</span>
                      </>
                    ) : (
                      t('admin.studentDetail.none')
                    )
                  }
                />
                <DetailRow
                  label={t('admin.studentDetail.field.status')}
                  value={
                    <span className="inline-flex flex-wrap items-center gap-2">
                      <Badge tone={profile.student.status === 'active' ? 'success' : 'muted'}>
                        {profile.student.status}
                      </Badge>
                      {profile.student.frozen ? (
                        <Badge tone="blocked">{t('admin.studentDetail.frozen')}</Badge>
                      ) : null}
                    </span>
                  }
                />
                <DetailRow
                  label={t('admin.studentDetail.field.admittedOn')}
                  value={formatStudentDate(profile.student.admitted_on)}
                />
              </DetailSection>

              <DetailSection title={t('admin.studentDetail.section.guardian')}>
                <DetailRow label={t('roster.students.primary')} value={profile.primary_guardian.display_name} />
                <DetailRow
                  label={t('admin.studentDetail.field.email')}
                  value={
                    <a href={`mailto:${profile.primary_guardian.email}`} className="text-primary hover:underline">
                      {profile.primary_guardian.email}
                    </a>
                  }
                />
                <DetailRow
                  label={t('admin.studentDetail.field.phone')}
                  value={
                    profile.primary_guardian.phone ? (
                      <a href={`tel:${profile.primary_guardian.phone}`} className="text-primary hover:underline">
                        {profile.primary_guardian.phone}
                      </a>
                    ) : (
                      t('admin.studentDetail.none')
                    )
                  }
                />
                <DetailRow
                  label={t('admin.studentDetail.field.linkStatus')}
                  value={
                    <Badge
                      tone={
                        profile.primary_guardian.link_status === 'frozen'
                          ? 'blocked'
                          : profile.primary_guardian.link_status === 'active' ||
                              profile.primary_guardian.link_status === 'linked'
                            ? 'success'
                            : 'muted'
                      }
                    >
                      {profile.primary_guardian.link_status}
                    </Badge>
                  }
                />
              </DetailSection>
            </div>

            <StudentGuardiansSection
              studentId={profile.student.id}
              guardians={profile.guardians}
              onChanged={() => load({ quiet: true })}
            />

            <StudentHealthSection studentId={profile.student.id} />

            <StudentDocumentsSection studentId={profile.student.id} />

            <DetailSection title={t('admin.studentDetail.section.services')}>
              {profile.extra_services.enrolled.length === 0 &&
              profile.extra_services.waitlisted.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted-foreground">{t('admin.studentDetail.services.empty')}</p>
              ) : (
                <DataTable className="border-0 shadow-none">
                  <TableHead>
                    <tr>
                      <TableHeadCell>{t('admin.services.col.title')}</TableHeadCell>
                      <TableHeadCell>{t('admin.studentDetail.field.serviceState')}</TableHeadCell>
                      <TableHeadCell>{t('admin.studentDetail.field.serviceSince')}</TableHeadCell>
                      <TableHeadCell>{t('admin.studentDetail.field.servicePayment')}</TableHeadCell>
                    </tr>
                  </TableHead>
                  <tbody>
                    {profile.extra_services.enrolled.map((row) => (
                      <tr key={`enrolled-${row.service_id}`}>
                        <td className="px-4 py-3 text-text">{row.title}</td>
                        <td className="px-4 py-3">
                          <Badge tone="success">{t('admin.studentDetail.service.enrolled')}</Badge>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{formatStudentDate(row.enrolled_at)}</td>
                        <td className="px-4 py-3">
                          {row.payment.available ? (
                            <span className="flex flex-wrap items-center gap-2">
                              <Badge tone={statusTone(row.payment.status)}>
                                {t(`admin.fees.status.${row.payment.status}`)}
                              </Badge>
                              <span className="text-sm text-muted-foreground">
                                {t('admin.studentDetail.service.paidOf', {
                                  paid: formatInr(row.payment.amount_paid_paise),
                                  total: formatInr(row.payment.amount_paise),
                                })}
                                {row.payment.last_channel
                                  ? ` · ${t(`admin.fees.channel.${row.payment.last_channel}`)}`
                                  : ''}
                              </span>
                            </span>
                          ) : (
                            <span className="text-sm text-muted-foreground">{t('admin.studentDetail.service.free')}</span>
                          )}
                        </td>
                      </tr>
                    ))}
                    {profile.extra_services.waitlisted.map((row) => (
                      <tr key={`wait-${row.service_id}`}>
                        <td className="px-4 py-3 text-text">{row.title}</td>
                        <td className="px-4 py-3">
                          <Badge tone="warning">
                            {t('admin.studentDetail.service.waitlisted', { position: row.position })}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{formatStudentDate(row.joined_at)}</td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">—</td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              )}
            </DetailSection>

            <DetailSection title={t('admin.studentDetail.section.leave')}>
              {profile.leave.recent.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted-foreground">{t('admin.studentDetail.leave.empty')}</p>
              ) : (
                <DataTable className="border-0 shadow-none">
                  <TableHead>
                    <tr>
                      <TableHeadCell>{t('admin.leave.col.dates')}</TableHeadCell>
                      <TableHeadCell>{t('admin.leave.col.reason')}</TableHeadCell>
                      <TableHeadCell>{t('admin.leave.col.status')}</TableHeadCell>
                    </tr>
                  </TableHead>
                  <tbody>
                    {profile.leave.recent.map((row) => (
                      <tr key={row.id}>
                        <td className="px-4 py-3 text-text">
                          {formatStudentDate(row.start_date)} – {formatStudentDate(row.end_date)}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">{row.reason}</td>
                        <td className="px-4 py-3">
                          <Badge tone={leaveStatusTone(row.status)}>{row.status}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              )}
            </DetailSection>

            <DetailSection title={t('admin.studentDetail.section.fees')}>
              {profile.fees.dues.length === 0 ? (
                <p className="px-5 py-4 text-sm text-muted-foreground">{t('admin.studentDetail.fees.empty')}</p>
              ) : (
                <>
                  <p className="px-5 pt-4 text-sm text-text">
                    {t('admin.studentDetail.fees.outstanding', {
                      amount: formatInr(profile.fees.totals.outstanding_paise),
                    })}
                  </p>
                  <DataTable className="border-0 shadow-none">
                    <TableHead>
                      <tr>
                        <TableHeadCell>{t('admin.fees.col.title')}</TableHeadCell>
                        <TableHeadCell className="text-right">{t('admin.fees.col.total')}</TableHeadCell>
                        <TableHeadCell className="text-right">{t('admin.fees.col.remaining')}</TableHeadCell>
                        <TableHeadCell>{t('admin.fees.col.status')}</TableHeadCell>
                      </tr>
                    </TableHead>
                    <tbody>
                      {profile.fees.dues.map((due) => (
                        <tr key={due.id}>
                          <td className="px-4 py-3 text-text">{due.title}</td>
                          <td className="px-4 py-3 text-right text-text">{formatInr(due.total_paise)}</td>
                          <td className="px-4 py-3 text-right text-text">{formatInr(due.remaining_paise)}</td>
                          <td className="px-4 py-3">
                            <Badge tone={statusTone(due.status)}>{t(`admin.fees.status.${due.status}`)}</Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </DataTable>
                  <p className="px-5 pb-4 text-sm">
                    <Link className="text-primary underline-offset-4 hover:underline" to="/admin/fees">
                      {t('admin.studentDetail.fees.manage')}
                    </Link>
                  </p>
                </>
              )}
            </DetailSection>
          </>
        ) : null}
      </PageLayout>

      {reassignOpen && profile ? (
        <ReassignPrimaryPanel
          studentId={profile.student.id}
          contacts={contacts}
          onClose={() => setReassignOpen(false)}
          onDone={async () => {
            setReassignOpen(false);
            await load();
          }}
        />
      ) : null}
    </AppShell>
  );
}
