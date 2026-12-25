import type { Hono } from 'hono';
import { z } from 'zod';

import type { Env } from '../../env';
import { logAuthFailure, logFeatureSuccess, type LogVars } from '../../middleware/logger';
import { rateLimit } from '../../middleware/rate-limit';
import { requireCapability } from '../../middleware/rbac';
import { sessionAuth, type AuthVars } from '../../middleware/session-auth';
import { appendAuditEvent } from '../auth/audit-store';
import { createSession, revokeAllSessionsForUser } from '../auth/session-store';
import { markJoined, toMeUser, updateUserPassword } from '../auth/user-store';
import { schoolHeader } from '../exams/report-card-store';
import { cleanJoinCode, makeJoinCode, takeJoinCode } from './join-code-store';
import { joinSlipsHtml, type JoinSlip } from './join-slips-html';
import { answerIsRight, guardiansOfClass, openAccount } from './join-store';

const FEATURE = 'join';
const err = (code: string, message: string, extra: object = {}) => ({ error: { code, message, ...extra } });

const slipsBody = z.object({
  division_id: z.string().min(1).max(100),
  contact_ids: z.array(z.string().min(1).max(100)).min(1).max(200),
});
const joinBody = z.object({
  code: z.string().min(1).max(40),
  answer: z.string().trim().min(1).max(40),
  password: z.string().min(8).max(1024),
});

export function registerJoinRoutes(app: Hono<{ Bindings: Env; Variables: AuthVars & LogVars }>) {
  const office = [sessionAuth, requireCapability('Admin')] as const;

  app.get('/v1/admin/join-codes', ...office, async (c) => {
    const view = await guardiansOfClass(c.env.KV, c.req.query('division_id') ?? '');
    return view ? c.json(view) : c.json(err('NOT_FOUND', 'Class not found'), 404);
  });

  /** The codes are only in this printed page: they are not stored and cannot be shown again. */
  app.post('/v1/admin/join-codes', ...office, async (c) => {
    const body = slipsBody.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json(err('VALIDATION_ERROR', 'Choose who gets a slip'), 400);
    const kv = c.env.KV;
    const view = await guardiansOfClass(kv, body.data.division_id);
    if (!view) return c.json(err('NOT_FOUND', 'Class not found'), 404);
    const wanted = new Set(body.data.contact_ids);
    const rows = view.rows.filter((row) => wanted.has(row.contact_id) && !row.staff);
    // Someone left the class or was removed since the list was opened: show the new list first.
    if (rows.length !== wanted.size) return c.json(err('CHANGED', 'The list has changed'), 409);

    const slips: JoinSlip[] = [];
    for (const row of rows) {
      const { code, expires_at } = await makeJoinCode(kv, row.contact_id);
      slips.push({
        name: row.name,
        children: row.children,
        class_label: view.class_label,
        code,
        until: new Date(expires_at).toISOString(),
      });
    }
    await appendAuditEvent(kv, {
      actorUserId: c.get('userId'),
      action: 'auth.join_codes_made',
      meta: { division_id: body.data.division_id, contact_ids: rows.map((row) => row.contact_id).join(',') },
    });
    logFeatureSuccess(c, FEATURE, 'codes_made', { count: slips.length });
    const { school_name } = await schoolHeader(kv);
    return c.json({ html: joinSlipsHtml(slips, school_name, `ClassSync ${view.class_label}`) }, 201);
  });

  /**
   * Opens a guardian's account from a slip. At a parents' meeting a whole class shares the school's
   * wifi, so the limit per connection is wide; guessing is stopped by the count kept with each code.
   */
  app.post(
    '/v1/auth/join',
    rateLimit({ windowSecs: 60 * 15, maxRequests: 300, keyPrefix: 'rl:join' }),
    async (c) => {
      const body = joinBody.safeParse(await c.req.json().catch(() => null));
      if (!body.success) return c.json(err('VALIDATION_ERROR', 'code, answer and password (min 8) required'), 400);
      const kv = c.env.KV;
      const dev = (c.env.ENVIRONMENT ?? 'dev') === 'dev';
      const { answer, password } = body.data;
      const code = cleanJoinCode(body.data.code);
      const result = code
        ? await takeJoinCode(kv, code, async (contactId) => {
            const account = await openAccount(kv, contactId, dev);
            if (!account) return 'closed';
            return (await answerIsRight(kv, account.contact, answer)) ? 'yes' : 'no';
          })
        : ({ ok: false, reason: 'invalid' } as const);
      if (!result.ok) {
        logAuthFailure(c, `join_${result.reason}`, 'POST /v1/auth/join');
        if (result.reason === 'invalid') {
          return c.json(err('JOIN_CODE_INVALID', 'This code does not work'), 422);
        }
        if (result.left === 0) {
          await appendAuditEvent(kv, {
            actorUserId: 'system',
            action: 'auth.join_code_blocked',
            meta: { contact_id: result.contact_id },
          });
        }
        return c.json(err('JOIN_ANSWER_WRONG', 'The answer is not right', { left: result.left }), 422);
      }
      const account = await openAccount(kv, result.contact_id, dev);
      if (!account) return c.json(err('JOIN_CODE_INVALID', 'This code does not work'), 422);
      const user = await updateUserPassword(kv, account.user, password);
      // The slip also helps someone who forgot the password, so other phones are signed out.
      const revoked = await revokeAllSessionsForUser(kv, user.id);
      await markJoined(kv, user.id);
      const session = await createSession(kv, user.id, 'LinkedContact');
      await appendAuditEvent(kv, {
        actorUserId: user.id,
        action: 'auth.join',
        meta: { contact_id: account.contact.id, sessions_revoked: String(revoked) },
      });
      logFeatureSuccess(c, FEATURE, 'joined', { user_id: user.id });
      return c.json({ user: toMeUser(user, 'LinkedContact'), access_token: session.id });
    },
  );
}
