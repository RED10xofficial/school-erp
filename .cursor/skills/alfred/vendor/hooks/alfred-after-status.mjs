#!/usr/bin/env node
/**
 * postToolUse — run Gatekeeper after project-status.yml edits (planning + build phases).
 */
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { spawnSync } from 'child_process';

function extractPath(input) {
  const ti = input.tool_input ?? input.input ?? input.arguments ?? {};
  return String(ti.path ?? ti.file_path ?? ti.target_notebook ?? '').replace(/\\/g, '/');
}

function readPhase() {
  const statusPath = join(process.cwd(), 'project-status.yml');
  if (!existsSync(statusPath)) return null;
  const text = readFileSync(statusPath, 'utf8');
  // Strip full-line comments, then match current_phase value.
  // Handles quoted, unquoted, and trailing-comment forms without a full YAML parser.
  const stripped = text
    .split('\n')
    .filter((l) => !/^\s*#/.test(l))
    .join('\n');
  const m = stripped.match(/^current_phase:\s*["']?([^"'\n#]+?)["']?\s*(?:#.*)?$/m);
  return m ? m[1].trim() : null;
}

let input = {};
try {
  const raw = readFileSync(0, 'utf8').trim();
  if (raw) input = JSON.parse(raw);
} catch {
  console.log('{}');
  process.exit(0);
}

const tool = String(input.tool_name ?? input.tool ?? input.name ?? '');
if (!/Write|StrReplace|EditNotebook/i.test(tool)) {
  console.log('{}');
  process.exit(0);
}

const path = extractPath(input);
if (!path.endsWith('project-status.yml')) {
  console.log('{}');
  process.exit(0);
}

const phase = readPhase();
const gatedPhase =
  phase === 'discovery' ||
  phase === 'prd' ||
  phase === 'architecture' ||
  phase === 'feature_loop' ||
  phase === 'design_system';

let gateLine = 'Fox re-orients — run node scripts/alfred-gate.mjs if unsure.';

if (gatedPhase) {
  const gate = spawnSync(process.execPath, ['scripts/alfred-gate.mjs', '--json'], {
    cwd: process.cwd(),
    encoding: 'utf8',
    timeout: 45000,
  });
  if (gate.stdout?.trim()) {
    try {
      const result = JSON.parse(gate.stdout);
      gateLine = `Fox Lock — Gatekeeper ${result.verdict} after yaml edit — ${result.items?.[0]?.message ?? 'see gate output'}`;
      if (result.verdict === 'FAIL') {
        gateLine +=
          ' — phase chain or artifact missing; do NOT advance to scaffold/code until PASS. Do NOT claim Gate PASS.';
      }
      if (result.verdict === 'CONCERNS' && ['discovery', 'prd', 'architecture'].includes(phase)) {
        gateLine += ' — resolve concerns before leaving planning.';
      }
    } catch {
      gateLine = 'Fox Lock — Gatekeeper ran — read gate output.';
    }
  }
  spawnSync(process.execPath, ['scripts/alfred-fox.mjs', '--orient', '--recompute', '--quiet'], {
    cwd: process.cwd(),
    encoding: 'utf8',
    timeout: 30000,
  });
}

console.log(
  JSON.stringify({
    additional_context: `project-status.yml changed — ${gateLine} Receipt PASS requires matching verify-last.json fingerprint.`,
  })
);
