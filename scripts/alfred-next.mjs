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
  buildSecondaryContextBudget,
  buildOrientation,
  writeOrientation,
  productionReadinessReportDone,
  platformOpsPhaseStatus,
  devOpsRequiredFromStatus,
  playbookShard,
  detectEngagementMode,
  MAX_PREFLIGHT,
  buildFileSlices,
  buildLeanManifest,
  compilePlaybookSubStep,
  readSteeringCookbookRequest,
  buildPreflightSkipLoad,
  buildCookbookTaggedLoad,
  readSteeringReferenceRequest,
  collectNeverLeanSkillFiles,
  preflightSecondaryBudgetBytes,
  preflightFileCap,
  buildSolsticeSkillLoad,
  readAlfredConfig,
} from './alfred-lib.mjs';

const quiet = process.argv.includes('--quiet');
const preflightOnly = process.argv.includes('--preflight-only');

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
  let engagementMode = mode === 'RETROFIT' ? 'retrofit' : 'greenfield';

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
  engagementMode = detectEngagementMode(statusText);
  const act = activationMode(phase, projectTrack);

  log(`Track     : ${projectTrack}`);
  log(`Engage    : ${engagementMode}`);
  log(`Phase     : ${phase}`);
  log(`Feature   : ${feature ?? '—'}`);
  log(`Activation: ${act.toUpperCase()} — see gothamFiles/.gate/preflight.json`);
  log(`Manifest  : ${skillManifest?.approved ? '✅ approved' : manifestStatus}`);
  if (phase === 'production_readiness' && prodScore) {
    log(`Solstice  : ${prodScore} — see gothamFiles/docs/PRODUCTION-READINESS.md`);
  }
  if (devOpsRequiredFromStatus(statusText)) {
    log(`DevOps    : required — platform_ops after Solstice`);
    if (platformOpsPhaseStatus(statusText) !== 'done') {
      log(`Platform  : @gothamFiles/docs/COST-MODEL.md + PLATFORM-OPS.md — cloud-mcp.md when MCP on`);
    }
  } else {
    log(`DevOps    : skip (game-native / cli / no deploy)`);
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

  // Orient / next is structural only — lint/test/coverage run on explicit --verify or demo.
  const gate = runGates({ verify: false, verifyFeature: feature ?? undefined });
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

  let orient = null;
  if (preflightOnly) {
    const orientPath = join(root, 'gothamFiles/.gate/orientation.json');
    try {
      orient = existsSync(orientPath) ? JSON.parse(readFileSync(orientPath, 'utf8')) : null;
    } catch {
      orient = null;
    }
  }
  if (!orient) orient = buildOrientation(status);
  const pf = buildPreflight(phase, feature, projectSkillPath, subStep === '—' ? null : subStep, projectTrack, {
    fileCap: preflightFileCap(orient),
  });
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
  let solsticeLoad = null;
  if (phase === 'production_readiness') {
    solsticeLoad = buildSolsticeSkillLoad(statusText);
    if (solsticeLoad.mode === 'full' && existsSync(join(root, solsticeLoad.path))) {
      skillPaths.push(solsticeLoad.path);
    }
  }
  const uniqueSkills = [...new Set(skillPaths.filter((s) => !s.startsWith('(')))];
  const playbookRaw = playbookShard(phase, projectTrack, {
    mode,
    engagement: engagementMode,
    statusText,
    subStep: subStep === '—' ? null : subStep,
    config: readAlfredConfig(),
  });
  const playbook = compilePlaybookSubStep(
    playbookRaw,
    subStep === '—' ? null : subStep,
    phase
  );
  const secondaryBudget = preflightSecondaryBudgetBytes(orient);
  const secondary = buildSecondaryContextBudget(uniqueSkills, playbook, secondaryBudget);
  if (orient.superpowers_missing) {
    secondary.warnings.push(
      'Superpowers plugin not installed — install Cursor Superpowers plugin or set superpowers_strict = false in alfred.toml'
    );
  }
  if (orient.cursor_surfaces_missing) {
    secondary.warnings.push(
      orient.cursor_surfaces_install_hint ??
        'Run node .cursor/skills/alfred/install.mjs --install for Robin agents + slash commands'
    );
  }

  const cookbookSteering = readSteeringCookbookRequest();
  const cookbookRequested = cookbookSteering.requested || orient.cookbook_requested === true;
  const cookbookPart = cookbookSteering.part ?? orient.cookbook_part ?? 'part2';
  const referenceRequested = readSteeringReferenceRequest();
  const neverLeanFiles = collectNeverLeanSkillFiles();
  const taggedLoads = [];
  if (cookbookRequested) taggedLoads.push(buildCookbookTaggedLoad(cookbookPart));
  if (referenceRequested) {
    taggedLoads.push({
      path: '.cursor/skills/alfred/reference.md',
      part: 'reference',
      sections: null,
      max_chars: 20000,
    });
  }
  let skillSlices = [...secondary.skill_slices];
  let skillsOut = [...secondary.skills];
  if (solsticeLoad?.mode === 'slice' && solsticeLoad.slice) {
    skillsOut = skillsOut.filter((s) => !s.includes('production-readiness'));
    skillSlices.push(solsticeLoad.slice);
  }

  // Token cut: do not embed full orientation — agents read orientation.json once.
  writePreflight({
    at: new Date().toISOString(),
    activation: act,
    phase,
    feature: feature ?? null,
    sub_step: subStep === '—' ? null : subStep,
    preflight_max: preflightFileCap(orient),
    playbook,
    files: pf,
    file_slices: phase === 'feature_loop' && feature ? buildFileSlices(feature, subStep === '—' ? null : subStep, projectTrack) : [],
    lean_manifest: act === 'lean' ? 'gothamFiles/.gate/alfred-lean.md' : null,
    context_profile: orient.context_profile ?? 'standard',
    context_profile_source: orient.context_profile_source ?? 'auto',
    scaffolding_level: orient.scaffolding_level ?? 'medium',
    instruction_hint: orient.instruction_hint ?? null,
    suggested_model_tier: orient.suggested_model_tier ?? 'code',
    context_audit_due: orient.context_audit_due ?? false,
    delivery_profile: orient.delivery_profile ?? null,
    delivery_token: orient.delivery_token ?? null,
    skills: skillsOut,
    skill_slices: skillSlices,
    secondary_budget_bytes: secondary.secondary_budget_bytes,
    secondary_budget_applied: secondaryBudget,
    secondary_bytes: secondary.secondary_bytes,
    secondary_over_budget: secondary.secondary_over_budget,
    secondary_warnings: secondary.warnings,
    orientation_path: 'gothamFiles/.gate/orientation.json',
    cookbook_requested: cookbookRequested,
    cookbook_part: cookbookRequested ? cookbookPart : null,
    reference_requested: referenceRequested,
    tagged_loads: taggedLoads,
    skip_load: buildPreflightSkipLoad({ cookbookRequested, referenceRequested, neverLeanFiles }),
    next: gateBlocked ? 'Fix Gatekeeper' : nextLabel,
    bruce_action: orient.bruce_action,
    bruce_next_action: orient.bruce_next_action,
    fresh_chat_prompt: orient.fresh_chat_prompt ?? null,
    new_chat_required: orient.new_chat_required ?? false,
    recommend_fresh_chat: orient.recommend_fresh_chat ?? false,
  });

  writeOrientation(orient);

  log(`Pre-flight @ (exactly ${pf.length}/${MAX_PREFLIGHT}):`);
  pf.forEach((f) => log(`  @${f}`));
  if (pf.length > MAX_PREFLIGHT) {
    log(`  ⛔ Bat-computer error: preflight exceeds ${MAX_PREFLIGHT}`);
  }

  if (secondary.skills.length || skillSlices.length) {
    log(`Skills (secondary ≤${secondaryBudget} bytes, tier ${orient.delivery_profile ?? '—'}):`);
    skillsOut.forEach((s) => log(`  @${s}`));
    skillSlices.forEach((s) => log(`  slice @${s.path} (≤${s.max_chars} chars)`));
  } else if (phase === 'feature_loop' && !skillManifest?.approved) {
    log('Skills    : ⚠ manifest not approved — run Alfred skills before feature_loop');
  }

  if (act === 'lean') {
    log('Lean load: @gothamFiles/.gate/preflight.json + @gothamFiles/.gate/alfred-lean.md + files above only');
  }
  if (cookbookRequested) {
    log(`Cookbook  : tagged — load ${taggedLoads.find((t) => t.path.includes('COOKBOOK'))?.part ?? 'part2'} via preflight.tagged_loads`);
  }
  if (referenceRequested) {
    log('Reference : tagged — load reference.md via preflight.tagged_loads');
  }
  if (!cookbookRequested && !referenceRequested) {
    log('Cold docs : COOKBOOK + reference skipped — tag *cookbook* / *reference* to load');
  }

  if (phase === 'production_readiness') {
    log('Solstice  : @.cursor/skills/production-readiness/SKILL.md');
    log('Surfaces  : @.cursor/skills/alfred/delivery-surfaces.md — detect then audit');
    if (!productionReadinessReportDone(statusText)) {
      log('Suggest   : "Before production, Master Bruce — shall I call Solstice for a readiness audit?"');
    } else if (devOpsRequiredFromStatus(statusText) && platformOpsPhaseStatus(statusText) !== 'done') {
      log('Next      : platform_ops — playbook-platform-ops.md + cloud-mcp.md');
    }
    log('Command   : Ask Alfred for production readiness  |  Alfred debrief');
  } else if (phase === 'platform_ops') {
    log('Platform  : @.cursor/skills/alfred/playbook-platform-ops.md + cloud-mcp.md');
    log('Docs      : COST-MODEL.md · PLATFORM-OPS.md · .gate/PO-staging.json');
    log('Command   : Alfred platform ops  |  Alfred continue');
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
