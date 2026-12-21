import type { Context } from 'hono';

import type { Env } from '../../env';
import { logAuthFailure, logFeatureError, logFeatureSuccess } from '../../middleware/logger';
import type { AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import {
  findLinkedContactByUserId,
  getStudent,
  hasLinkedStudentsForContact,
  selectableStudentIdsForContact,
} from '../roster/roster-store';
import { findTeacherByUserId } from '../roster/roster-store';
import {
  listVisibleAdminAnnouncements,
  listVisibleAdminAnnouncementsForTeacher,
  toAdminAnnouncementSummary,
} from './admin-announce-store';
import {
  createTeacherAnnouncement,
  listLinkedContactAnnouncements,
  listTeacherAnnouncements,
  toAnnouncementSummary,
  decodeInboxCursor,
  filterInbox,
  INBOX_PAGE_DEFAULT,
  INBOX_PAGE_MAX,
  INBOX_QUERY_MAX,
  pageInbox,
} from './announce-store';

const FEATURE = 'announcements';

function err(code: string, message: string) {
  return { error: { code, message } };
}

export async function postTeacherAnnouncementRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  let body: { title?: string; body?: string };
  try {
    body = await c.req.json();
  } catch {
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  const result = await createTeacherAnnouncement(c.env.KV, {
    userId: c.get('userId'),
    title: body.title ?? '',
    body: body.body ?? '',
  });

  if (!result.ok) {
    if (result.code === 'UNPROCESSABLE') {
      return c.json(err('VALIDATION_ERROR', 'Title and body are required'), 422);
    }
    if (result.code === 'NOT_CLASS_TEACHER' || result.code === 'NOT_TEACHER') {
      logAuthFailure(c, result.code, 'announce create');
      await appendAuditEvent(c.env.KV, {
        actorUserId: c.get('userId'),
        action: 'announce.create_denied',
        meta: { reason: result.code },
      });
      return c.json(err('FORBIDDEN', 'Not ClassTeacher for a class'), 403);
    }
    logFeatureError(c, FEATURE, 'create', result.code);
    return c.json(err('FORBIDDEN', 'Not authorized'), 403);
  }

  logFeatureSuccess(c, FEATURE, 'create', {
    announcement_id: result.announcement.id,
    delivered_count: result.delivered_count,
    duration_ms: Date.now() - start,
  });

  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'announce.create',
    meta: {
      announcement_id: result.announcement.id,
      class_id: result.announcement.class_id,
      division_id: result.announcement.division_id,
      delivered_count: String(result.delivered_count),
      skipped_count: String(result.skipped_count),
    },
  });

  return c.json(
    {
      announcement: toAnnouncementSummary(result.announcement),
      delivered_count: result.delivered_count,
      skipped_count: result.skipped_count,
    },
    201,
  );
}

export async function getTeacherAnnouncementsRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const result = await listTeacherAnnouncements(c.env.KV, c.get('userId'));
  if (!result.ok) {
    logAuthFailure(c, result.code, 'announce list_teacher');
    return c.json(err('FORBIDDEN', 'Not ClassTeacher for a class'), 403);
  }
  logFeatureSuccess(c, FEATURE, 'list_teacher', {
    count: result.data.length,
    duration_ms: Date.now() - start,
  });
  return c.json({
    class_id: result.class_id,
    division_id: result.division_id,
    data: result.data.map(toAnnouncementSummary),
    next_cursor: null,
  });
}

export async function getTeacherAnnouncementInboxRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  const start = Date.now();
  const teacher = await findTeacherByUserId(c.env.KV, c.get('userId'));
  if (!teacher) {
    logAuthFailure(c, 'NOT_TEACHER', 'announce inbox');
    return c.json(err('FORBIDDEN', 'Not a teacher'), 403);
  }
  const rows = await listVisibleAdminAnnouncementsForTeacher(c.env.KV, teacher.id);
  logFeatureSuccess(c, FEATURE, 'inbox_teacher', {
    count: rows.length,
    duration_ms: Date.now() - start,
  });
  return c.json({
    data: rows.map(toAdminAnnouncementSummary),
    next_cursor: null,
  });
}

export async function getLinkedContactAnnouncementsRoute(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
) {
  let activeStudentId = c.get('session').activeStudentId ?? null;
  if (!activeStudentId) {
    const lc = await findLinkedContactByUserId(c.env.KV, c.get('userId'));
    if (lc) {
      const selectable = await selectableStudentIdsForContact(c.env.KV, lc.id);
      if (selectable.length === 1) activeStudentId = selectable[0]!;
      else if (selectable.length === 0 && (await hasLinkedStudentsForContact(c.env.KV, lc.id))) {
        return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
      }
    }
  }
  if (!activeStudentId) {
    return c.json(err('NOT_FOUND', 'Active child not set'), 404);
  }

  const typeParam = c.req.query('type')?.trim() || 'all';
  if (typeParam !== 'all' && typeParam !== 'general' && typeParam !== 'marks') {
    return c.json(err('VALIDATION_ERROR', 'type must be all, general or marks'), 400);
  }
  const q = c.req.query('q')?.trim() ?? '';
  if (q.length > INBOX_QUERY_MAX) {
    return c.json(err('VALIDATION_ERROR', `q must be at most ${INBOX_QUERY_MAX} characters`), 400);
  }
  const limitRaw = c.req.query('limit');
  const limitNum = limitRaw ? Number(limitRaw) : INBOX_PAGE_DEFAULT;
  if (!Number.isInteger(limitNum) || limitNum < 1) {
    return c.json(err('VALIDATION_ERROR', 'limit must be a positive integer'), 400);
  }
  const limit = Math.min(limitNum, INBOX_PAGE_MAX);
  const offset = decodeInboxCursor(c.req.query('cursor') ?? undefined);
  if (offset == null) return c.json(err('VALIDATION_ERROR', 'Invalid cursor'), 400);

  const result = await listLinkedContactAnnouncements(c.env.KV, c.get('userId'), activeStudentId);
  if (!result.ok) {
    if (result.code === 'FROZEN') {
      logAuthFailure(c, 'FROZEN', 'announce list_parent');
      return c.json(err('FORBIDDEN', 'Student access is frozen'), 403);
    }
    if (result.code === 'NOT_FOUND') return c.json(err('NOT_FOUND', 'Student not found'), 404);
    if (result.code === 'NOT_SET') return c.json(err('NOT_FOUND', 'Active child not set'), 404);
    logFeatureError(c, FEATURE, 'list_parent', result.code);
    return c.json(err('FORBIDDEN', 'Not linked to this student'), 403);
  }

  const student = await getStudent(c.env.KV, activeStudentId);
  const adminRows = student
    ? await listVisibleAdminAnnouncements(c.env.KV, {
        id: student.id,
        class_id: student.class_id,
        division_id: student.division_id,
      })
    : [];

  const teacherItems = result.data.map(toAnnouncementSummary);
  const adminItems = adminRows.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    published_at: row.published_at,
    scope: 'class_division' as const,
    class_id: student?.class_id ?? '',
    division_id: student?.division_id ?? '',
    author_display_name: row.author_display_name,
    announcement_type: 'general' as const,
  }));
  const all = [...teacherItems, ...adminItems].sort((a, b) =>
    b.published_at.localeCompare(a.published_at),
  );
  const filtered = filterInbox(all, { q, type: typeParam });
  const page = pageInbox(filtered, offset, limit);

  // No search text in logs: it can contain a child's or family's details.
  logFeatureSuccess(c, FEATURE, 'list_parent', {
    count: page.data.length,
    total: filtered.length,
    type: typeParam,
    searched: q.length > 0,
  });

  return c.json({
    student: result.student,
    data: page.data,
    total: filtered.length,
    next_cursor: page.next_cursor,
  });
}
