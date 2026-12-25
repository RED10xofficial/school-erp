/** F38 — reading, confirming, sending later and pinning office announcements. */
import { type Context, type Hono } from 'hono';

import type { Env } from '../../env';
import { logFeatureError, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { requireCapability, requireMode } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { findTeacherByUserId } from '../roster/roster-store';
import {
  cancelScheduledAnnouncement,
  listScheduledAnnouncements,
  listVisibleAdminAnnouncementsForTeacher,
  pinAnnouncement,
  toAdminAnnouncementSummary,
  updateScheduledAnnouncement,
} from './admin-announce-store';
import { announcementReaders } from './announce-readers';
import { activeChildOf } from './active-child';
import { listParentInbox } from './parent-inbox';
import { isTracked, saveReceipt } from './receipt-store';

const FEATURE = 'admin_announcements';

type Ctx = Context<{ Bindings: Env; Variables: AuthVars & LogVars }>;

export const ANNOUNCE_FAILURES = {
  UNPROCESSABLE: [422, 'VALIDATION_ERROR', 'Invalid announcement'],
  NO_MATCHING_STUDENTS: [422, 'NO_MATCHING_STUDENTS', 'No students match this audience'],
  BAD_FILES: [422, 'BAD_FILES', 'A file is missing or was already used'],
  BAD_PUBLISH_AT: [422, 'BAD_PUBLISH_AT', 'Choose a time from now on, within a year'],
  BAD_PINNED_UNTIL: [422, 'BAD_PINNED_UNTIL', 'Choose a day on or after the day it goes out'],
  NOT_FOUND: [404, 'NOT_FOUND', 'Announcement not found'],
  ALREADY_SENT: [409, 'ALREADY_SENT', 'This announcement has already gone out'],
  FORBIDDEN: [403, 'FORBIDDEN', 'Not available for this child'],
} as const;

export function announceFailure(c: Ctx, action: string, reason: keyof typeof ANNOUNCE_FAILURES) {
  const [status, code, message] = ANNOUNCE_FAILURES[reason];
  logFeatureError(c, FEATURE, action, reason);
  return c.json({ error: { code, message } }, status);
}

async function readBody(c: Ctx): Promise<Record<string, unknown>> {
  const body: unknown = await c.req.json().catch(() => null);
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

async function changed(
  c: Ctx,
  action: 'reschedule' | 'cancel' | 'pin',
  result: Awaited<ReturnType<typeof pinAnnouncement>>,
) {
  if (!result.ok) return announceFailure(c, action, result.code);
  const { announcement } = result;
  logFeatureSuccess(c, FEATURE, action, { announcement_id: announcement.id });
  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: `admin_announce.${action}`,
    meta: {
      announcement_id: announcement.id,
      published_at: announcement.published_at,
      pinned_until: announcement.pinned_until ?? '',
    },
  });
  return c.json({ announcement: toAdminAnnouncementSummary(announcement) });
}

/** The reader must be able to see the notice; class teachers' own posts are not tracked. */
const readNotice = (acknowledge: boolean, who: 'parent' | 'teacher') => async (c: Ctx) => {
  const kv = c.env.KV;
  const id = c.req.param('announcementId')!;
  let notice: { id: string; published_at: string; needs_ack: boolean } | undefined;
  if (who === 'parent') {
    const studentId = await activeChildOf(kv, c.get('userId'), c.get('session').activeStudentId);
    if (!studentId) return announceFailure(c, 'read', 'NOT_FOUND');
    const inbox = await listParentInbox(kv, c.get('userId'), studentId);
    if (!inbox.ok) return announceFailure(c, 'read', 'FORBIDDEN');
    notice = inbox.items.find((item) => item.id === id && item.from_office);
  } else {
    const teacher = await findTeacherByUserId(kv, c.get('userId'));
    const rows = teacher ? await listVisibleAdminAnnouncementsForTeacher(kv, teacher.id) : [];
    notice = rows.map(toAdminAnnouncementSummary).find((row) => row.id === id);
  }
  if (!notice || !isTracked(notice.published_at)) return announceFailure(c, 'read', 'NOT_FOUND');
  if (acknowledge && !notice.needs_ack) return announceFailure(c, 'acknowledge', 'UNPROCESSABLE');
  const receipt = await saveReceipt(kv, notice, c.get('userId'), acknowledge);
  logFeatureSuccess(c, FEATURE, acknowledge ? 'acknowledge' : 'read', { announcement_id: id });
  return c.json({ receipt });
};

export function registerAnnounceReaderRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>): void {
  const admin = [sessionAuth, requireCapability('Admin')] as const;
  const parent = [sessionAuth, requireCapability('LinkedContact'), requireMode('LinkedContact')] as const;
  const teacher = [sessionAuth, requireCapability('Teacher'), requireMode('Teacher')] as const;

  app.get('/v1/admin/announcements/scheduled', ...admin, async (c) =>
    c.json({ data: (await listScheduledAnnouncements(c.env.KV)).map(toAdminAnnouncementSummary) }),
  );
  app.put('/v1/admin/announcements/:announcementId/schedule', ...admin, async (c) => {
    const body = await readBody(c);
    const input = {
      title: text(body.title),
      body: text(body.body),
      publish_at: body.publish_at,
      needs_ack: body.needs_ack,
      pinned_until: body.pinned_until,
      file_ids: body.file_ids,
    };
    const result = await updateScheduledAnnouncement(c.env.KV, c.get('userId'), c.req.param('announcementId')!, input);
    return changed(c, 'reschedule', result);
  });
  app.delete('/v1/admin/announcements/:announcementId/schedule', ...admin, async (c) =>
    changed(c, 'cancel', await cancelScheduledAnnouncement(c.env.KV, c.req.param('announcementId')!)),
  );
  app.put('/v1/admin/announcements/:announcementId/pin', ...admin, async (c) => {
    const { pinned_until } = await readBody(c);
    return changed(c, 'pin', await pinAnnouncement(c.env.KV, c.req.param('announcementId')!, pinned_until));
  });
  app.get('/v1/admin/announcements/:announcementId/readers', ...admin, async (c) => {
    const report = await announcementReaders(c.env.KV, c.req.param('announcementId')!);
    if (!report) return announceFailure(c, 'readers', 'NOT_FOUND');
    logFeatureSuccess(c, FEATURE, 'readers', { count: report.rows.length });
    return c.json(report);
  });

  app.post('/v1/linked-contact/announcements/:announcementId/read', ...parent, readNotice(false, 'parent'));
  app.post('/v1/linked-contact/announcements/:announcementId/acknowledge', ...parent, readNotice(true, 'parent'));
  app.post('/v1/teacher/announcements/:announcementId/read', ...teacher, readNotice(false, 'teacher'));
  app.post('/v1/teacher/announcements/:announcementId/acknowledge', ...teacher, readNotice(true, 'teacher'));
}
