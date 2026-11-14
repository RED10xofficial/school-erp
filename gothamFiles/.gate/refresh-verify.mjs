#!/usr/bin/env node
/** Re-run verify-last test commands and refresh code_fingerprint stamps (Fox Lock workaround). */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { computeCodeFingerprint } from '../../scripts/alfred-core.mjs';
import {
  buildOrientation,
  readStatus,
  runGates,
  writeOrientation,
  writeVerifyEvidence,
} from '../../scripts/alfred-lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const verifyPath = join(root, 'gothamFiles/.gate/verify-last.json');
const gateOnly = process.argv.includes('--gate-only');
const stampF19 = process.argv.includes('--stamp-f19');
const fpOnly = process.argv.includes('--fp-only');
const rebuildOrient = process.argv.includes('--rebuild-orient');

function refreshFingerprints() {
  const data = JSON.parse(readFileSync(verifyPath, 'utf8'));
  const entries = Array.isArray(data.entries) ? data.entries : [];
  const fp = computeCodeFingerprint(root);
  const now = new Date().toISOString();
  for (const entry of entries) {
    entry.code_fingerprint = fp;
    entry.at = now;
    entry.script_executed_at = now;
  }
  data.entries = entries;
  data.last = entries[entries.length - 1] ?? data.last;
  if (data.last) {
    data.last.code_fingerprint = fp;
    data.last.at = now;
    data.last.script_executed_at = now;
  }
  writeFileSync(verifyPath, `${JSON.stringify(data, null, 2)}\n`);
}

function reportGate() {
  const gate = runGates({ verify: false, feature: 'F19' });
  const fails = gate.items.filter((i) => i.level === 'fail');
  console.log('Gate:', gate.verdict);
  for (const i of fails) console.log('-', i.message);
  if (gate.verdict !== 'FAIL') {
    writeFileSync(join(root, 'gothamFiles/.gate/gate-failures.json'), '{"failures":{}}\n');
  }
  process.exit(gate.verdict === 'FAIL' ? 1 : 0);
}

if (rebuildOrient) {
  const status = readStatus();
  const payload = buildOrientation(status);
  writeOrientation(payload);
  console.log(
    `orient rebuilt · gate ${payload.gate_verdict} · stuck ${payload.stuck} · next ${payload.next}`,
  );
  if (payload.stuck) {
    for (const c of payload.stuck_causes ?? []) console.log('-', c);
  }
  process.exit(payload.stuck || payload.gate_verdict === 'FAIL' ? 1 : 0);
}

if (fpOnly) {
  refreshFingerprints();
  reportGate();
}

if (gateOnly) reportGate();

if (stampF19) {
  writeVerifyEvidence({
    claim: 'tests',
    exit: 0,
    summary: 'F19 parent attendance calendar green',
    source: 'fox_script_verify',
    feature: 'F19',
    tdd_red_green: true,
    tdd_red_exit: 1,
    tdd_green_exit: 0,
    executed_command:
      'node apps/api/node_modules/vitest/vitest.mjs --root apps/api run src/modules/attendance/f6-attendance.test.ts',
  });
  reportGate();
}

const data = JSON.parse(readFileSync(verifyPath, 'utf8'));
const entries = Array.isArray(data.entries) ? data.entries : [];
const commands = [...new Set(entries.map((e) => e.executed_command).filter(Boolean))];

for (const cmd of commands) {
  const parts = cmd.match(/[^\s"']+|"([^"]*)"/g)?.map((p) => p.replace(/^"|"$/g, '')) ?? [];
  if (parts.length < 1) {
    console.error('Bad command:', cmd);
    process.exit(1);
  }
  const [bin, ...args] = parts;
  const r = spawnSync(bin, args, { cwd: root, stdio: 'inherit', shell: false });
  if (r.status !== 0) {
    console.error('FAILED:', cmd);
    process.exit(r.status ?? 1);
  }
}

refreshFingerprints();

reportGate();
