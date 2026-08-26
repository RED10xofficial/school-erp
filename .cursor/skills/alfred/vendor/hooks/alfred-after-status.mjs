#!/usr/bin/env node
/**
 * postToolUse / afterShellExecution — refresh workflow-track.json after workflow source changes.
 * The tracker is derived; agents never edit it manually.
 */
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { spawnSync } from 'child_process';

function extractPath(input) {
  const ti = input.tool_input ?? input.input ?? input.arguments ?? {};
  return String(ti.path ?? ti.file_path ?? ti.target_notebook ?? '').replace(/\\/g, '/');
}

function extractCommand(input) {
  const ti = input.tool_input ?? input.input ?? input.arguments ?? {};
  return String(input.command ?? ti.command ?? '');
}

function readPhase() {
  const jsonPath = join(process.cwd(), 'project-status.json');
  if (existsSync(jsonPath)) {
    try {
      return JSON.parse(readFileSync(jsonPath, 'utf8')).current_phase ?? null;
    } catch {
      return null;
    }
  }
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
const editTool = /Write|StrReplace|EditNotebook/i.test(tool);
const command = extractCommand(input);
const shellEvent = !!command || /Shell|Terminal/i.test(tool);
if (!editTool && !shellEvent) {
  console.log('{}');
  process.exit(0);
}

const path = extractPath(input);
const statusEdit = /(?:^|\/)project-status\.(?:yml|json)$/.test(path);
const artifactEdit =
  /(?:^|\/)gothamFiles\/docs\//.test(path) ||
  /(?:^|\/)gothamFiles\/\.approvals\//.test(path) ||
  /(?:^|\/)gothamFiles\/\.gate\/(?:tower-review|rework)\.json$/.test(path);
const workflowShell =
  shellEvent && /\b(?:alfred-(?:fox|gate|next|patrol)|project-status\.(?:yml|json)|gothamFiles)\b/i.test(command);
if (!statusEdit && !artifactEdit && !workflowShell) {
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

if (statusEdit && gatedPhase) {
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
}

const alreadyOrient = /\balfred-fox\.mjs\b[^\n]*--orient\b/i.test(command);
const orient = alreadyOrient
  ? { status: 0 }
  : spawnSync(process.execPath, ['scripts/alfred-fox.mjs', '--orient', '--quiet'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      timeout: 30000,
    });
const refreshed = (orient.status ?? 1) === 0;
if (!refreshed) gateLine += ` — workflow refresh failed (exit ${orient.status ?? 'null'})`;

console.log(
  JSON.stringify({
    additional_context: `${statusEdit ? 'Project status' : 'Workflow artifact'} changed — workflow-track.json ${refreshed ? 'refreshed' : 'stale'}. ${gateLine} Receipt PASS requires matching verify-last.json fingerprint.`,
  })
);
