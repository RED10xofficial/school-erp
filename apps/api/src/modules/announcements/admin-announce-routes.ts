import type { Context, Next } from 'hono';

import type { Env } from '../../env';
import { logAuthFailure, logFeatureError, logFeatureSuccess } from '../../middleware/logger';
import type { LogVars } from '../../middleware/logger';
import type { AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import {
  createAdminAnnouncement,
  listAdminAnnouncements,
  previewFeeOverdue,
  toAdminAnnouncementSummary,
} from './admin-announce-store';
import { announceFailure } from './reader-routes';

const FEATURE = 'admin_announcements';

function err(code: string, message: string) {
  return { error: { code, message } };
}

export async function requireAdminAnnounceCreate(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
  next: Next,
) {
  const user = c.get('user');
  const route = `${c.req.method} ${c.req.path}`;
  if (!user.roles.includes('Admin')) {
    logAuthFailure(c, 'missing_capability', route);
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get('userId'),
      action: 'admin_announce.create_denied',
      meta: { reason: 'missing_capability' },
    });
    return c.json(err('FORBIDDEN', 'Insufficient capability for this resource'), 403);
  }
  await next();
}

export async function postAdminAnnouncementRoute(c: Context<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const start = Date.now();
  let body: {
    title?: string;
    body?: string;
    audience?: string;
    class_id?: string;
    division_id?: string;
    student_id?: string;
    teacher_id?: string;
    min_days_overdue?: number;
    group_id?: string;
    in_reply_to?: string;
    publish_at?: unknown;
    needs_ack?: unknown;
    pinned_until?: unknown;
    file_ids?: unknown;
  };
  try {
    body = await c.req.json();
  } catch {
    logFeatureError(c, FEATURE, 'create', 'INVALID_JSON');
    return c.json(err('VALIDATION_ERROR', 'Invalid JSON body'), 400);
  }

  const result = await createAdminAnnouncement(c.env.KV, {
    userId: c.get('userId'),
    title: body.title ?? '',
    body: body.body ?? '',
    audience: body.audience ?? '',
    class_id: body.class_id,
    division_id: body.division_id,
    student_id: body.student_id,
    teacher_id: body.teacher_id,
    min_days_overdue: body.min_days_overdue,
    group_id: body.group_id,
    in_reply_to: body.in_reply_to,
    publish_at: body.publish_at,
    needs_ack: body.needs_ack,
    pinned_until: body.pinned_until,
    file_ids: body.file_ids,
  });

  if (!result.ok) {
    await appendAuditEvent(c.env.KV, {
      actorUserId: c.get('userId'),
      action: 'admin_announce.create_denied',
      meta: { reason: result.code },
    });
    return announceFailure(c, 'create', result.code);
  }

  logFeatureSuccess(c, FEATURE, 'create', {
    user_id: c.get('userId'),
    announcement_id: result.announcement.id,
    audience: result.announcement.audience,
    delivered_count: result.delivered_count,
    skipped_count: result.skipped_count,
    duration_ms: Date.now() - start,
  });

  await appendAuditEvent(c.env.KV, {
    actorUserId: c.get('userId'),
    action: 'admin_announce.create',
    meta: {
      announcement_id: result.announcement.id,
      audience: result.announcement.audience,
      delivered_count: String(result.delivered_count),
      skipped_count: String(result.skipped_count),
      ...(result.scheduled ? { scheduled_for: result.announcement.published_at } : {}),
    },
  });

  return c.json(
    {
      announcement: toAdminAnnouncementSummary(result.announcement),
      scheduled: result.scheduled,
      delivered_count: result.delivered_count,
      skipped_count: result.skipped_count,
    },
    201,
  );
}

export async function getAdminAnnouncementsRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const limitRaw = Number(c.req.query('limit') ?? '20');
  const cursor = c.req.query('cursor') ?? null;
  const page = await listAdminAnnouncements(c.env.KV, {
    limit: Number.isFinite(limitRaw) ? limitRaw : 20,
    cursor,
  });
  logFeatureSuccess(c, FEATURE, 'list', {
    user_id: c.get('userId'),
    count: page.data.length,
    duration_ms: Date.now() - start,
  });
  return c.json({
    data: page.data.map(toAdminAnnouncementSummary),
    next_cursor: page.next_cursor,
  });
}

/** F25 AC 10 — how many families a fee reminder would reach. Counts only, no names. */
export async function getFeeOverduePreviewRoute(c: Context<{ Bindings: Env; Variables: AuthVars }>) {
  const start = Date.now();
  const minDays = c.req.query('min_days_overdue');
  const result = await previewFeeOverdue(c.env.KV, {
    class_id: c.req.query('class_id'),
    division_id: c.req.query('division_id'),
    min_days_overdue: minDays ? Number(minDays) : undefined,
  });
  if (!result.ok) {
    logFeatureError(c, FEATURE, 'fee_overdue_preview', result.code);
    return c.json(err('VALIDATION_ERROR', 'Invalid class, division or days overdue'), 422);
  }
  logFeatureSuccess(c, FEATURE, 'fee_overdue_preview', {
    student_count: result.preview.student_count,
    duration_ms: Date.now() - start,
  });
  return c.json(result.preview);
}
