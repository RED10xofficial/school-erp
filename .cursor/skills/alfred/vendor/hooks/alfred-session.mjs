#!/usr/bin/env node
/**
 * sessionStart — Fox orient + patrol directives (Bruce never runs commands).
 */
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { spawnSync } from 'child_process';

const root = process.cwd();
const statusPath = join(root, 'project-status.yml');
const ponytailPath = join(root, '.cursor/rules/ponytail.mdc');
const skillPath = join(root, '.cursor/skills/alfred/SKILL.md');
const orientPath = join(root, 'gothamFiles/.gate/orientation.json');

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

const foxResult = spawnSync(process.execPath, ['scripts/alfred-fox.mjs', '--orient', '--quiet'], {
  cwd: root,
  encoding: 'utf8',
  timeout: 20000,
});
if ((foxResult.status ?? 1) !== 0) {
  console.log(
    JSON.stringify({
      additional_context:
        'Alfred: Fox orient failed this session — Alfred will re-run orient silently before acting. If problems persist, say *status* or *why*.',
    })
  );
  process.exit(0);
}

let orient = {};
try {
  if (existsSync(orientPath)) orient = JSON.parse(readFileSync(orientPath, 'utf8'));
} catch {
  /* empty */
}

const parts = [
  'Alfred proceeds unless Bruce says wait',
  orient.phase ? `${orient.phase}${orient.feature ? `/${orient.feature}` : ''}` : null,
  orient.sub_step != null ? `sub ${orient.sub_step}` : null,
  orient.next ? `→ ${orient.next}` : null,
  orient.loop_mode === 'bat-loop' ? 'BAT-LOOP active' : null,
  orient.mode === 'RETROFIT' ? 'RETROFIT brownfield — survey before code' : null,
  orient.auto_proceed ? 'AUTO-PROCEED' : null,
  orient.stuck ? `STUCK: ${(orient.stuck_causes ?? []).slice(0, 1).join('')}` : null,
  orient.failure_layer
    ? `FAIL LAYER: ${orient.failure_layer} — fix ${orient.failure_layer}, do not patch code if intent/spec`
    : null,
  orient.plan_check && orient.plan_check.ok === false
    ? `PLAN-CHECK: cover ACs in tasks before backend (${(orient.plan_check.missing ?? []).slice(0, 3).join(', ')})`
    : null,
  orient.kickoff_research ? `KICKOFF RESEARCH: @${orient.kickoff_research.path}` : null,
  orient.skip_observability ? 'OBS 3.5 skipped (lite)' : null,
  orient.context_quality === 'POOR' ? 'CONTEXT POOR — heavy work blocked' : null,
  orient.new_chat_required && orient.fresh_chat_prompt
    ? `FRESH PATROL — paste in new chat: ${orient.fresh_chat_prompt}`
    : orient.new_chat_required
      ? 'FRESH PATROL: new chat + @gothamFiles/.gate/preflight.json'
      : null,
  orient.sequential_dispatch
    ? `SEQUENTIAL — main thread; no Task/Robin; adversarial_review=${orient.adversarial_review ?? 'inline'}`
    : null,
  orient.robin_auto_dispatch ? `ROBIN ${orient.robin_payloads?.opportunity?.robin} dispatched` : null,
  !orient.sequential_dispatch && orient.wave_auto_dispatch
    ? `WAVE ${orient.wave_payloads?.pending_count} fresh Task(s) sub ${orient.sub_step}`
    : null,
  !orient.sequential_dispatch && orient.wave_required ? 'WAVE REQUIRED — dispatch Tasks' : null,
  orient.context_budget?.recommend_fresh_chat ? 'FRESH CHAT recommended' : null,
  orient.bruce_action && orient.bruce_action !== 'none'
    ? `BRUCE NEXT: ${orient.bruce_next_action ?? orient.bruce_action}`
    : null,
  orient.fox_lock ? 'FOX LOCK — no PASS without Fox verify evidence' : null,
  orient.context_profile
    ? `CONTEXT PROFILE: ${orient.context_profile} (${orient.context_profile_source ?? 'auto'}) — ${orient.instruction_hint ?? ''}`
    : null,
  orient.context_audit_due ? 'CONTEXT AUDIT DUE — Alfred runs Fox --context-audit when Bruce asks' : null,
  orient.receipt_valid === false ? 'NO PASS without fresh verify / spot-verify evidence' : null,
  orient.foundation_skip ? `F1 skip eligible: ${orient.foundation_skip.join(', ')}` : null,
].filter(Boolean);

const ctx = [
  parts.join(' · ') || 'Alfred active.',
  '@gothamFiles/.gate/STATE.md for patrol memory — not chat history.',
  'Intent split: “what next?” reports status + BRUCE NEXT only; “continue/proceed” executes Alfred-owned work.',
  'Bat-Loop: @gothamFiles/.gate/alfred-lean.md includes loop-engineering.md.',
  'Fox orient done — do not ask Bruce to run scripts.',
  'Receipt ≤4 lines after sub-steps.',
].join(' ');

console.log(JSON.stringify({ additional_context: ctx }));
