/**
 * F29 — nightly clean-up, started by the Worker's cron trigger. It runs several times a night and
 * each run does a limited amount of work, because KV allows about 1,000 operations per run.
 */
import type { Env } from '../../env';
import { logJson } from '../../middleware/logger';
import { purgeAdminAnnouncements } from '../announcements/admin-announce-store';
import { purgeClassAnnouncements } from '../announcements/announce-store';
import { appendAuditEvent } from '../auth/audit-store';
import { purgeChatMessages } from '../chat/chat-store';
import { purgeHealth } from '../child-health/views';
import { purgeDocumentRequests } from '../documents/document-store';
import { purgeHomework } from '../homework/homework-store';
import { purgeMaterials } from '../homework/material-store';
import { purgeLeaveApplications } from '../leave/leave-store';
import { purgeMeetings } from '../meetings/meetings-store';
import { purgePickups } from '../pickup/pickup-store';
import { purgeCases } from '../safety/case-store';
import { purgeChatAccess } from '../safety/chat-access-store';
import { purgeCovers } from '../staff-leave/cover-store';
import { purgeStaffLeave } from '../staff-leave/leave-store';
import { OpBudget } from './expire';
import { cleanupCutoffs, getSweepState, NOTHING_DELETED, putSweepState, type SweepState, type SweptType } from './retention-store';

/** Leaves room below the KV limit for settings, state and the audit record. */
const OPS_PER_RUN = 800;

type PurgeResult = { deleted: number; complete: boolean };

export async function runRetentionCleanup(env: Env, now = new Date(), ops = OPS_PER_RUN): Promise<void> {
  const kv = env.KV;
  const cutoffs = await cleanupCutoffs(kv, now);
  if (Object.values(cutoffs).every((cutoff) => cutoff === null)) return;

  const date = now.toISOString().slice(0, 10);
  const previous = await getSweepState(kv);
  const state: SweepState =
    previous?.date === date
      ? { ...previous, deleted: { ...NOTHING_DELETED, ...previous.deleted } }
      : {
          date,
          last_run_at: '',
          chat_offset: previous?.chat_offset ?? 0,
          done: [],
          deleted: { ...NOTHING_DELETED },
        };

  const budget = new OpBudget(ops);
  const removed: Record<string, string> = {};

  const run = async (type: SweptType, purge: (cutoff: string) => Promise<PurgeResult>) => {
    const cutoff = cutoffs[type];
    if (!cutoff || state.done.includes(type)) return;
    try {
      const { deleted, complete } = await purge(cutoff);
      state.deleted[type] += deleted;
      if (deleted > 0) removed[type] = String(deleted);
      if (complete) state.done.push(type);
    } catch (err) {
      // One failing type must not stop the others; it is tried again on the next run.
      logJson('ERROR', 'retention cleanup failed', { type, error: err instanceof Error ? err.message : String(err) });
    }
  };

  await run('announcements', async (cutoff) => {
    const admin = await purgeAdminAnnouncements(kv, cutoff, budget);
    const klass = await purgeClassAnnouncements(kv, cutoff, budget);
    return { deleted: admin.deleted + klass.deleted, complete: admin.complete && klass.complete };
  });
  // Early pickups, medicines, sick-room visits, staff leave, substitutes and closed document requests are kept as long as leave applications.
  await run('leave', async (cutoff) => {
    const leave = await purgeLeaveApplications(kv, cutoff, budget);
    const pickups = await purgePickups(kv, cutoff, budget);
    const health = await purgeHealth(kv, cutoff, budget);
    const staff = await purgeStaffLeave(kv, cutoff, budget);
    const covers = await purgeCovers(kv, cutoff, budget);
    const documents = await purgeDocumentRequests(kv, cutoff, budget);
    const parts = [leave, pickups, health, staff, covers, documents];
    return {
      deleted: parts.reduce((sum, part) => sum + part.deleted, 0),
      complete: parts.every((part) => part.complete),
    };
  });
  await run('homework', async (cutoff) => {
    const homework = await purgeHomework(kv, cutoff, budget);
    const materials = await purgeMaterials(kv, cutoff, budget);
    return { deleted: homework.deleted + materials.deleted, complete: homework.complete && materials.complete };
  });
  await run('meetings', (cutoff) => purgeMeetings(kv, cutoff, budget));
  // Reports, concerns, and the record of chats opened by the principal (F46).
  await run('cases', async (cutoff) => {
    const cases = await purgeCases(kv, cutoff, budget);
    const access = await purgeChatAccess(kv, cutoff, budget);
    return { deleted: cases.deleted + access.deleted, complete: cases.complete && access.complete };
  });
  // Last, because it can use everything that is left.
  await run('chat', async (cutoff) => {
    const { deleted, next_offset } = await purgeChatMessages(kv, cutoff, budget, state.chat_offset, now);
    state.chat_offset = next_offset ?? 0;
    return { deleted, complete: next_offset === null };
  });

  state.last_run_at = now.toISOString();
  await putSweepState(kv, state);
  if (Object.keys(removed).length > 0) {
    await appendAuditEvent(kv, { actorUserId: 'system', action: 'retention.cleanup', meta: removed });
  }
  logJson('INFO', 'retention cleanup', { ...removed, done: state.done });
}
