#!/usr/bin/env node
/**
 * sessionStart — Fox orient + patrol directives (Bruce never runs commands).
 * Prefer cached orientation (token-cheap). On timeout, reuse last orientation.json.
 */
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { spawnSync } from 'child_process';

const root = process.cwd();
const statusPath = join(root, 'project-status.yml');
const ponytailPath = join(root, '.cursor/rules/ponytail.mdc');
const skillPath = join(root, '.cursor/skills/alfred/SKILL.md');
const orientPath = join(root, 'gothamFiles/.gate/orientation.json');
const ORIENT_TIMEOUT_MS = 90000;

if (existsSync(skillPath) && !existsSync(ponytailPath)) {
  console.log(
    JSON.stringify({
      additional_context:
        'Alfred skill present but not installed. Bruce can say "Alfred ready" — Alfred runs install.',
    })
  );
  process.exit(0);
}

if (!existsSync(statusPath) || !existsSync(ponytailPath)) {
  console.log('{}');
  process.exit(0);
}

function readOrient() {
  try {
    if (existsSync(orientPath)) return JSON.parse(readFileSync(orientPath, 'utf8'));
  } catch {
    /* empty */
  }
  return {};
}

function briefing(orient, suffix = '') {
  const phaseLine = [
    orient.phase ? `${orient.phase}${orient.feature ? `/${orient.feature}` : ''}` : null,
    orient.sub_step != null ? `sub ${orient.sub_step}` : null,
    orient.next ? `→ ${orient.next}` : null,
  ].filter(Boolean);

  const alertLine = [
    orient.stuck ? `STUCK: ${(orient.stuck_causes ?? []).slice(0, 1).join('')}` : null,
    orient.bruce_action && orient.bruce_action !== 'none'
      ? `BRUCE NEXT: ${orient.bruce_next_action ?? orient.bruce_action}`
      : null,
    orient.context_quality === 'POOR' ? 'CONTEXT POOR — stop heavy work' : null,
    orient.new_chat_required ? 'FRESH PATROL chat required' : null,
    orient.fox_lock ? 'FOX LOCK — verify evidence before PASS' : null,
  ].filter(Boolean);

  const ctx = [
    phaseLine.length ? phaseLine.join(' · ') : 'Alfred active',
    alertLine.length ? alertLine.join(' · ') : null,
    'Load @gothamFiles/.gate/preflight.json + @gothamFiles/.gate/alfred-lean.md — not COOKBOOK/reference unless tagged.',
    '“What next?” = status only; “continue/proceed” = execute. Receipt ≤4 lines. Master Bruce.',
    suffix || null,
  ]
    .filter(Boolean)
    .join(' ');

  return JSON.stringify({ additional_context: ctx });
}

const foxResult = spawnSync(process.execPath, ['scripts/alfred-fox.mjs', '--orient', '--quiet'], {
  cwd: root,
  encoding: 'utf8',
  timeout: ORIENT_TIMEOUT_MS,
});

let orient = readOrient();
if ((foxResult.status ?? 1) !== 0) {
  if (orient.phase || orient.next) {
    console.log(briefing(orient, 'Fox orient timed out — using last orientation; re-orient before PASS.'));
    process.exit(0);
  }
  console.log(
    JSON.stringify({
      additional_context:
        'Fox orient FAILED — Alfred must run `node scripts/alfred-fox.mjs --orient` successfully before acting. Do not claim gate PASS. Bruce: *status* or *why* if stuck.',
      orient_failed: true,
    })
  );
  process.exit(0);
}

orient = readOrient();
console.log(briefing(orient));
