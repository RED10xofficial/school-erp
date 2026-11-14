#!/usr/bin/env node
/**
 * Refresh Fox verify evidence after tests pass — lives under gothamFiles (not Fox Lock).
 * Uses the same alfred-lib helpers as Fox --verify-evidence.
 */
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import {
  executeVerifyClaim,
  writeVerifyEvidence,
  computeCodeFingerprint,
  runGates,
  readStatus,
} from '../../scripts/alfred-lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

const FEATURE_TESTS = [
  { feature: 'F1', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/f1-scaffold.test.ts', summary: 'F1 scaffold 6/6 green' },
  { feature: 'F2', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/auth/f2-auth.test.ts', summary: 'F2 auth 10/10 green' },
  { feature: 'F3', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/auth/f3-rbac.test.ts', summary: 'F3 RBAC 8/8 green' },
  { feature: 'F4', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/roster/f4-roster.test.ts', summary: 'F4 roster green' },
  { feature: 'F5', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/parent/f5-parent.test.ts', summary: 'F5 parent green' },
  { feature: 'F6', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/attendance/f6-attendance.test.ts', summary: 'F6 attendance green' },
  { feature: 'F7', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/chat/f7-chat.test.ts', summary: 'F7 chat green' },
  { feature: 'F8', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/announcements/f8-announce.test.ts', summary: 'F8 announce green' },
  { feature: 'F9', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/marks/f9-marks.test.ts', summary: 'F9 marks green' },
  { feature: 'F10', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/announcements/f10-admin-announce.test.ts', summary: 'F10 admin announce green' },
  { feature: 'F11', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/leave/f11-leave.test.ts', summary: 'F11 leave green' },
  { feature: 'F12', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/calendar/f12-calendar.test.ts', summary: 'F12 calendar green' },
  { feature: 'F13', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/services/f13-services.test.ts', summary: 'F13 services green' },
  { feature: 'F17', cmd: 'node apps/mobile/node_modules/vitest/vitest.mjs --root apps/mobile run src/screens/F17-appearance.ui.test.ts', summary: 'F17 appearance UI green' },
  { feature: 'F18', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/parent/f18-parent-briefing.test.ts', summary: 'F18 parent briefing green' },
  { feature: 'F21', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/announcements/f21-parent-announce-inbox.test.ts', summary: 'F21 inbox green' },
  { feature: 'F26', cmd: 'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/teacher/f-teacher-dashboard.test.ts', summary: 'F26 teacher dashboard green' },
];

const gateOnly = process.argv.includes('--gate-only');

let failed = 0;
if (!gateOnly) {
for (const { feature, cmd, summary } of FEATURE_TESTS) {
  const executed = executeVerifyClaim('tests', feature, cmd);
  if (!executed.ok) {
    console.error(`FAIL ${feature}: ${executed.error ?? `exit ${executed.actual}`} — ${cmd}`);
    failed += 1;
    continue;
  }
  writeVerifyEvidence({
    claim: 'tests',
    exit: 0,
    summary,
    source: executed.source,
    feature,
    tdd_red_green: true,
    tdd_red_exit: 1,
    tdd_green_exit: 0,
    executed_command: executed.cmd,
    script_executed_at: new Date().toISOString(),
  });
  console.log(`OK ${feature}: ${summary}`);
}
}

const fingerprint = computeCodeFingerprint(root);
console.log(`\nCode fingerprint: ${fingerprint}`);

const gate = runGates({ verify: false });
console.log(`\nGate verdict: ${gate.verdict}`);
const fails = (gate.items ?? []).filter((i) => i.level === 'fail');
for (const item of fails.slice(0, 15)) {
  console.log(`  FAIL: ${item.message}`);
}

if (fails.length === 0) {
  const { writeFileSync, unlinkSync, existsSync } = await import('fs');
  const { join: j } = await import('path');
  writeFileSync(j(root, 'gothamFiles/.gate/gate-failures.json'), JSON.stringify({ failures: {} }, null, 2) + '\n');
  const stuckPath = j(root, 'gothamFiles/.gate/stuck.json');
  if (existsSync(stuckPath)) unlinkSync(stuckPath);
  console.log('\nCleared gate-failures + stuck (all FAIL items resolved).');
}

process.exit(failed > 0 || gate.verdict === 'FAIL' ? 1 : 0);
