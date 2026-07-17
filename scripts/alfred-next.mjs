#!/usr/bin/env node
/**
 * Bat-computer — reads project state, runs Gatekeeper, prints next Alfred step.
 * Writes gothamFiles/.gate/preflight.json (LEAN activation contract).
 * Usage: node scripts/alfred-next.mjs [--quiet]
 *   --quiet  write preflight only; minimal stdout (for session hooks)
 */
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import {
  root,
  detectMode,
  readStatus,
  findProjectSkill,
  parseSkillManifest,
  skillsForSubStep,
  buildPreflight,
  nextFeatureSubStep,
  phaseNext,
  parseInterview,
  runGates,
  formatGateReport,
  yamlNestedVal,
  activationMode,
  writePreflight,
  buildOrientation,
  writeOrientation,
  productionReadinessReportDone,
  playbookShard,
  MAX_PREFLIGHT,
  buildFileSlices,
  buildLeanManifest,
} from './alfred-lib.mjs';

const quiet = process.argv.includes('--quiet');

function log(...args) {
  if (!quiet) console.log(...args);
}

function superpowersFromOrient(orient) {
  return (orient?.superpowers_skills ?? []).filter(Boolean);
}

function main() {
  const mode = detectMode();
  const ponytailOk = existsSync(join(root, '.cursor/rules/ponytail.mdc'));
  const statusPath = join(root, 'project-status.yml');

  log('━━━━━━━━ Bat-computer ━━━━━━━━');
  log(`Mode      : ${mode}`);
  log(`Ponytail  : ${ponytailOk ? '✅ fitted' : '❌ missing — say Alfred ready or run node .cursor/skills/alfred/install.mjs --install'}`);

  if (!existsSync(statusPath)) {
    log(`Activation: FULL`);
    log(`Next      : Invoke Alfred — ${mode === 'RETROFIT' ? 'retrofit survey' : 'discovery phase'}`);
    log('Command   : Alfred');
    log('Gate      : say Alfred ready or run node .cursor/skills/alfred/install.mjs --install');
    log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    return;
  }

  const statusText = readFileSync(statusPath, 'utf8');
  const status = readStatus();
  const phase = status.phase;
  const feature = status.feature;
  const projectSkillPath = findProjectSkill(statusText);
  const skillManifest = parseSkillManifest();
  const manifestStatus = status.manifestStatus;
  const prodScore = yamlNestedVal(statusText, 'production_readiness', 'overall_score');
  const trackMatch = statusText.match(/^\s+track:\s*(\S+)/m);
  const projectTrack = trackMatch ? trackMatch[1] : 'gotham';
  const act = activationMode(phase, projectTrack);

  log(`Track     : ${projectTrack}`);
  log(`Phase     : ${phase}`);
  log(`Feature   : ${feature ?? '—'}`);
  log(`Activation: ${act.toUpperCase()} — see gothamFiles/.gate/preflight.json`);
  log(`Manifest  : ${skillManifest?.approved ? '✅ approved' : manifestStatus}`);
  if (phase === 'production_readiness' && prodScore) {
    log(`Solstice  : ${prodScore} — see gothamFiles/docs/PRODUCTION-READINESS.md`);
  }

  const interview = parseInterview(statusText);
  if (interview) {
    log(`Interview : ${interview.type || '—'} · ${interview.status} · Q${interview.count}/${interview.max}`);
    if (interview.summary) log(`  Summary   : ${interview.summary}`);
    if (interview.status === 'awaiting_answer' && interview.current) {
      log(`  Waiting   : ${interview.current}`);
    }
  }

  let nextLabel;
  let subStep = '—';
  if (phase === 'feature_loop' && feature) {
    const n = nextFeatureSubStep(statusText, feature);
    subStep = n.step ?? '—';
    nextLabel = n.label;
  } else {
    nextLabel = phaseNext(phase, statusText);
  }

  const gate = runGates({ verify: false });
  const gateBlocked = gate.verdict === 'FAIL' && (phase === 'feature_loop' || phase === 'design_system');

  log(`Sub-step  : ${subStep}`);
  if (gateBlocked) {
    log(`Next      : ⛔ BLOCKED — fix Gatekeeper issues first`);
  } else {
    log(`Next      : ${nextLabel}`);
  }
  log(`Gate      : ${gate.verdict}${gate.items.length ? ` (${gate.items.length} issue${gate.items.length === 1 ? '' : 's'})` : ''}`);
  if (gate.items.length > 0) {
    for (const i of gate.items.slice(0, 5)) {
      const icon = i.level === 'fail' ? '❌' : '⚠️';
      log(`  ${icon} ${i.message}`);
    }
    if (gate.items.length > 5) log(`  … +${gate.items.length - 5} more — run node scripts/alfred-gate.mjs`);
  }

  const pf = buildPreflight(phase, feature, projectSkillPath, subStep === '—' ? null : subStep, projectTrack);
  const orient = buildOrientation(status);
  const statusTextForSkills = statusText;
  const uiSkillOpts = { phase, statusText: statusTextForSkills };
  let skillPaths = [];
  if (!gateBlocked) {
    if (phase === 'design_system') {
      skillPaths = skillsForSubStep(skillManifest, 'design_system', null, uiSkillOpts);
    } else if (
      phase === 'feature_loop' &&
      subStep !== '—' &&
      subStep !== '5' &&
      subStep !== 'done'
    ) {
      skillPaths = skillsForSubStep(skillManifest, subStep, null, uiSkillOpts);
    }
  }
  skillPaths = [...skillPaths, ...superpowersFromOrient(orient)];

  writePreflight({
    at: new Date().toISOString(),
    activation: act,
    phase,
    feature: feature ?? null,
    sub_step: subStep === '—' ? null : subStep,
    preflight_max: MAX_PREFLIGHT,
    playbook: playbookShard(phase, projectTrack),
    files: pf,
    file_slices: phase === 'feature_loop' && feature ? buildFileSlices(feature, subStep === '—' ? null : subStep, projectTrack) : [],
    lean_manifest: act === 'lean' ? 'gothamFiles/.gate/alfred-lean.md' : null,
    skills: [...new Set(skillPaths.filter((s) => !s.startsWith('(')))],
    orientation: orient,
    skip_load:
      act === 'lean'
        ? [
            'character.md STEPS 1-5',
            'standing-orders.md',
            'reference.md',
            'playbook-new.md',
            'fox.md',
            'autonomy.md',
            'voice-economy.md',
            'intents.md',
          ]
        : [],
    next: gateBlocked ? 'fix Gatekeeper' : nextLabel,
    bruce_action:
      subStep === '5' ? 'approve' : gateBlocked ? 'block' : 'none',
  });

  writeOrientation(buildOrientation(status));

  log(`Pre-flight @ (exactly ${pf.length}/${MAX_PREFLIGHT}):`);
  pf.forEach((f) => log(`  @${f}`));
  if (pf.length > MAX_PREFLIGHT) {
    log(`  ⛔ Bat-computer error: preflight exceeds ${MAX_PREFLIGHT}`);
  }

  if (skillPaths.length) {
    log('Skills (extra — not in the 5):');
    skillPaths.forEach((s) => log(`  @${s}`));
  } else if (phase === 'feature_loop' && !skillManifest?.approved) {
    log('Skills    : ⚠ manifest not approved — run Alfred skills before feature_loop');
  }

  if (act === 'lean') {
    log('Lean load: @gothamFiles/.gate/preflight.json + @gothamFiles/.gate/alfred-lean.md + files above only');
  }

  if (phase === 'production_readiness') {
    log('Solstice  : @.cursor/skills/production-readiness/SKILL.md');
    if (!productionReadinessReportDone(statusText)) {
      log('Suggest   : "Before production, Master Bruce — shall I call Solstice for a readiness audit?"');
    }
    log('Command   : Ask Alfred for production readiness  |  Alfred debrief');
  } else if (phase === 'architecture' && manifestStatus !== 'approved') {
    log('Procure   : Read ~/.agents/skills/find-skills/SKILL.md → Alfred skills');
  } else if (gateBlocked) {
    log('Command   : node scripts/alfred-gate.mjs  |  Alfred cave inspection');
  } else if (phase === 'feature_loop' && ['3', '3.5', '4', '4.5', '5'].includes(String(subStep))) {
    log('Command   : Alfred continue  |  node scripts/alfred-gate.mjs --verify');
  } else {
    log('Command   : Alfred  |  Alfred continue  |  node scripts/alfred-gate.mjs --verify');
  }

  log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
}

main();
