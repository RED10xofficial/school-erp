#!/usr/bin/env node
/**
 * Fox — Alfred's technical delegate (Bruce never runs this; Alfred/Fox do).
 * Usage:
 *   node scripts/alfred-fox.mjs --orient [--json] [--quiet] [--recompute]
 *   node scripts/alfred-fox.mjs --context [--force] [--json]
 *   node scripts/alfred-fox.mjs --doctor [--fix] [--json]
 *   node scripts/alfred-fox.mjs --verify-evidence --claim tests --exit 0 --summary "34/34 pass"
 *   node scripts/alfred-fox.mjs --spot-verify [--json]
 *   node scripts/alfred-fox.mjs --smoke --feature F2 [--input smoke-result.json] [--json]
 *   node scripts/alfred-fox.mjs --analyze [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --converge [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --graph-check [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --requirements [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --design-gate [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --design-critique --feature F2 --report path.md|--report-hash HEX [--scores path.json] [--verdict PASS] --summary "..."
 *   node scripts/alfred-fox.mjs --impeccable-audit --feature F2 --report path.md|--report-hash HEX [--verdict PASS] --summary "..."
 *   node scripts/alfred-fox.mjs --design-spot-verify [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --rendered-quality --feature F2 --input path/to/evidence.json [--json]
 *   node scripts/alfred-fox.mjs --robin-payloads [--json]
 *   node scripts/alfred-fox.mjs --rework --feature F2 --sub-step 4 --reason "demo rejected"
 *   node scripts/alfred-fox.mjs --docs-reconciled --feature F2 --artifacts "PRD,DESIGN-TOKENS"
 *   node scripts/alfred-fox.mjs --confirm-team --size 3 --collaboration parallel_owners
 *   node scripts/alfred-fox.mjs --who [--name "Alice"] [--email alice@example.com]
 *   node scripts/alfred-fox.mjs --team-status [--name "Alice"]
 *   node scripts/alfred-fox.mjs --reserve --feature F2 --sub-step 3 --files src/a.ts,src/b.ts
 *   node scripts/alfred-fox.mjs --release [--feature F2] [--files src/a.ts]
 *   node scripts/alfred-fox.mjs --conflict-check [--files src/a.ts,src/b.ts]
 *   node scripts/alfred-fox.mjs --handoffs
 *   node scripts/alfred-fox.mjs --tasks [--feature F2] [--pass T1] [--json]
 *   node scripts/alfred-fox.mjs --wave [--feature F2] [--sub-step 3] [--json]
 *   node scripts/alfred-fox.mjs --wave-barrier [--feature F2] [--sub-step 3] [--json]
 *   node scripts/alfred-fox.mjs --robin-barrier [--feature F2] [--robin dick] [--json]
 *   node scripts/alfred-fox.mjs --discover-standards [--force] [--json]
 *   node scripts/alfred-fox.mjs --change-init [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --change-archive [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --cr-init [--slug billing] [--summary "..."] [--json]
 *   node scripts/alfred-fox.mjs --cr-approve [--cr CR-001] [--json]
 *   node scripts/alfred-fox.mjs --cr-archive [--cr CR-001] [--json]
 *   node scripts/alfred-fox.mjs --client-accept --feature F2 [--notes "..."] [--json]
 *   node scripts/alfred-fox.mjs --worktree-merge --robin dick --feature F2 [--deliverable path] [--json]
 *   node scripts/alfred-fox.mjs --map [--force] [--json]
 *   node scripts/alfred-fox.mjs --dependency-audit [--json]
 *   node scripts/alfred-fox.mjs --secret-scan [--json]
 *   node scripts/alfred-fox.mjs --sast [--json]
 *   node scripts/alfred-fox.mjs --license-check [--json]
 *   node scripts/alfred-fox.mjs --a11y-check|--a11y --feature F2 [--json]
 *   node scripts/alfred-fox.mjs --perf-check|--perf-regression --baseline path.json --current path.json [--max-regression 0.1]
 *   node scripts/alfred-fox.mjs --contradiction-scan --new-declaration "text" [--json]
 *   node scripts/alfred-fox.mjs --skill-versions [--json]
 *   node scripts/alfred-fox.mjs --reconcile [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --tasks-export [--feature F2] [--provider gitlab|github] [--json]
 *   node scripts/alfred-fox.mjs --feature-commit [--feature F1] [--description "..."] [--json]
 *   node scripts/alfred-fox.mjs --demo-approve --feature F2 [--notes "..."] [--json]
 *   node scripts/alfred-fox.mjs --fix-approve --slug checkout-oauth [--summary "..."] [--repro "..."] [--json]
 *   node scripts/alfred-fox.mjs --fix-pending --slug checkout-oauth [--summary "..."] [--repro "..."] [--json]
 *   node scripts/alfred-fox.mjs --fix-commit --slug checkout-oauth [--description "..."] [--scope checkout] [--json]
 *   node scripts/alfred-fox.mjs --stuck [--json]
 *   node scripts/alfred-fox.mjs --clarify [--json]
 *   node scripts/alfred-fox.mjs --research [--json]
 *   node scripts/alfred-fox.mjs --plan-check [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --ac-test-check [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --contract-check [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --mr-body [--feature F2] [--provider gitlab|github] [--json]
 *   node scripts/alfred-fox.mjs --release-tag [--milestone M1] [--apply] [--tag v1.2.0] [--json]
 *   node scripts/alfred-fox.mjs --story-shard --feature F2 --task T1 [--json]
 *   node scripts/alfred-fox.mjs --development-gate|--dev-gate [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --ide-rules [--json]
 *   node scripts/alfred-fox.mjs --environment-scan [--json]
 *   node scripts/alfred-fox.mjs --cbm-scan [--json]
 *   node scripts/alfred-fox.mjs --cbm-install [--json] [--force]
 *   node scripts/alfred-fox.mjs --workflow-override --step vicki_research|harper_prfaq|grill|tower_review --value pending|done|skip [--json]
 *   node scripts/alfred-fox.mjs --ram-safe [--check] [--json]
 *   node scripts/alfred-fox.mjs --ram-safe-restore [--json]
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
import { installAlfredRules } from './alfred-rules.mjs';
import { spawnSync } from 'child_process';
import {
  root,
  detectMode,
  readStatus,
  buildOrientation,
  writeOrientation,
  generateProjectContext,
  writeVerifyEvidence,
  runGates,
  runFeatureAnalyze,
  runFeatureConverge,
  runGraphCheck,
  runRequirementsCheck,
  runDesignGate,
  writeDesignCritique,
  writeImpeccableAudit,
  spotVerifyDesignEvidence,
  writeRenderedQualityEvidence,
  writeGateArtifact,
  hasSourceCode,
  orientationCacheValid,
  spotVerifyEvidence,
  buildRobinPayloads,
  writeReworkCheckpoint,
  markDocsReconciled,
  confirmDeliveryTeam,
  registerTeamDeveloper,
  reserveTeamFiles,
  releaseTeamFiles,
  checkTeamFileConflicts,
  teamStatus,
  writeAnalyzeCache,
  syncFeatureTasksFromExecution,
  readFeatureTasks,
  runFeatureTasksGate,
  markFeatureTaskPass,
  discoverStandards,
  buildDemoPack,
  readAlfredConfig,
  shouldAutoRobin,
  detectParallelOpportunity,
  buildWavePayloads,
  shouldUseWave,
  shouldAutoWave,
  nextFeatureSubStep,
  ensureChangeFolder,
  archiveChangeFolderIfShipped,
  ensureCrFolder,
  approveCr,
  archiveCrFolder,
  recordClientAcceptance,
  yamlNestedVal,
  mergeRobinWorktree,
  buildLeanManifest,
  runContextAudit,
  stampContext7Resolved,
  mapCodebase,
  writeDependencyAuditReport,
  runSecurityHeuristics,
  runSastCheck,
  runLicenseCheck,
  runAccessibilityEvidenceCheck,
  writeA11yEvidence,
  writeSkipArtifact,
  executeVerifyClaim,
  taskPassRequiresVerify,
  validateReceiptEvidence,
  runPerformanceRegressionCheck,
  runContradictionScan,
  runSkillVersionCheck,
  runSpecReconcile,
  exportTasksToIssues,
  runHeadlessPatrolOnce,
  compileStoryShard,
  writeIdeRules,
  parseOpenQuestions,
  getAllOpenQuestions,
  pushPreBuildPhaseGates,
  phaseIsDone,
  checkStuckState,
  writeStuckState,
  parseFeatures,
  runAutoCommitForTask,
  runFeatureCommit,
  recordDemoApproval,
  recordFixApproval,
  runFixCommit,
  writeFixPending,
  recordContextBytes,
  resetSessionContextBytes,
  readSessionState,
  computeContextSignal,
  runWaveBarrier,
  recordGraphNodeTelemetry,
  modelTierForWave,
  runRobinBarrier,
  modelTierForRobin,
  scanPlatformBaselineGaps,
  scanDomainCompletenessGaps,
  scanClarifyCoverageGaps,
  scanPrdEdgeCaseGaps,
  scanSkillProcurementGaps,
  scanSdlcEvidenceGaps,
  scanEnvironmentProcurementGaps,
  inferEnvironmentProcurementPlan,
  detectWorkspaceMcps,
  detectMcpJsonServers,
  detectInstalledCursorPlugins,
  detectCursorAgents,
  detectCursorCommands,
  syncEnvironmentManifestDetection,
  buildRobinReviewerTasks,
  installCbm,
  scanCbm,
  setAlfredConfigKey,
  inspectRamSafeConfig,
  applyRamSafeConfig,
  restoreRamSafeConfig,
  computeCodeFingerprint,
  hashEvidenceArtifacts,
  writeKickoffResearchBundle,
  tasksCoverAcceptanceCriteria,
  runPlanCheck,
  runAcTestCheck,
  runContractCheck,
  runDevelopmentCompletionGate,
  generateMrBody,
  runReleaseTag,
  writeWorkflowOverride,
  writeJsonAtomic,
  isValidFeatureId,
} from './alfred-lib.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const getArg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
};

const jsonOut = flags.has('--json');
const quiet = flags.has('--quiet');

const FOX_OPTION_FLAGS = new Set([
  'json',
  'quiet',
  'fix',
  'force',
  'apply',
  'check',
  'recompute',
  'full-cave',
  'tdd',
  'feature',
  'claim',
  'exit',
  'summary',
  'source',
  'command',
  'tdd-red-exit',
  'tdd-green-exit',
  'tdd-log-hash',
  'input',
  'report',
  'report-hash',
  'scores',
  'verdict',
  'baseline',
  'current',
  'max-regression',
  'new-declaration',
  'pass',
  'tokens',
  'duration-ms',
  'duration',
  'sub-step',
  'reason',
  'artifacts',
  'size',
  'collaboration',
  'name',
  'email',
  'files',
  'robin',
  'deliverable',
  'slug',
  'repro',
  'description',
  'scope',
  'provider',
  'milestone',
  'tag',
  'task',
  'step',
  'value',
  'runner',
  'serious',
  'critical',
  'evidence-hash',
  'field',
  'cr',
  'notes',
  'add',
  'approved-by',
  'packages',
  'library-ids',
  'query-hash',
  'categories',
  'category',
  'sub_step',
  'results-file',
  'results',
  'track',
  'spec-verdict',
  'quality-verdict',
  'f',
  'executor',
  'text',
  'message',
  'overwrite',
  'dry-run',
  'strict',
  'light',
  'full',
  'write-cave',
  'json-out',
]);

const FOX_COMMAND_FLAGS = new Set([
  'orient',
  'context',
  'doctor',
  'verify-evidence',
  'spot-verify',
  'smoke',
  'analyze',
  'converge',
  'graph-check',
  'requirements',
  'design-gate',
  'design-critique',
  'impeccable-audit',
  'design-spot-verify',
  'rendered-quality',
  'robin-payloads',
  'rework',
  'docs-reconciled',
  'confirm-team',
  'who',
  'team-status',
  'reserve',
  'release',
  'conflict-check',
  'handoffs',
  'dependency-audit',
  'secret-scan',
  'sast',
  'license-check',
  'a11y-check',
  'a11y',
  'a11y-stamp',
  'skip-field',
  'perf-check',
  'perf-regression',
  'contradiction-scan',
  'skill-versions',
  'tasks',
  'feature-commit',
  'demo-approve',
  'fix-approve',
  'fix-commit',
  'fix-pending',
  'wave',
  'wave-barrier',
  'robin-barrier',
  'discover-standards',
  'demo-pack',
  'change-init',
  'change-archive',
  'cr-init',
  'cr-approve',
  'cr-archive',
  'client-accept',
  'worktree-merge',
  'map',
  'reconcile',
  'tasks-export',
  'stuck',
  'clarify',
  'research',
  'plan-check',
  'ac-test-check',
  'contract-check',
  'mr-body',
  'release-tag',
  'development-gate',
  'dev-gate',
  'story-shard',
  'ide-rules',
  'context-bytes',
  'headless',
  'environment-scan',
  'cbm-scan',
  'cbm-install',
  'ram-safe',
  'ram-safe-restore',
  'workflow-override',
  'context-audit',
  'stamp-context7',
  'guardrails',
]);

function assertKnownFoxFlags() {
  const unknown = [...flags].filter((f) => {
    const name = f.slice(2).split('=')[0];
    return !FOX_OPTION_FLAGS.has(name) && !FOX_COMMAND_FLAGS.has(name);
  });
  if (!unknown.length) return true;
  const result = { ok: false, error: `unknown flag(s): ${unknown.join(' ')}` };
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox: ${result.error}`);
  process.exitCode = 1;
  return false;
}

function log(...a) {
  if (!quiet && !jsonOut) console.log(...a);
}

function runNextQuiet(extraArgs = []) {
  spawnSync(process.execPath, ['scripts/alfred-next.mjs', '--quiet', ...extraArgs], {
    cwd: root,
    encoding: 'utf8',
    timeout: 60000,
  });
}

function readWrittenOrientation(fallback = null) {
  const orientPath = join(root, 'gothamFiles/.gate/orientation.json');
  if (!existsSync(orientPath)) return fallback;
  try {
    return JSON.parse(readFileSync(orientPath, 'utf8'));
  } catch {
    return fallback;
  }
}

function orient() {
  if (!flags.has('--recompute')) {
    const cached = orientationCacheValid();
    if (cached) {
      runNextQuiet(['--preflight-only']);
      const refreshed = readWrittenOrientation(cached) ?? cached;
      refreshed.fox_tasks = ['orient-cached', 'alfred-next'];
      refreshed.preflight_refreshed = true;
      if (jsonOut) console.log(JSON.stringify(refreshed, null, 2));
      else if (!quiet) log('Fox orient — Bat-computer snapshot (cached yaml, preflight refreshed)');
      return refreshed;
    }
  }

  runNextQuiet();
  const orientPayload = readWrittenOrientation() ?? buildOrientation(readStatus());
  orientPayload.fox_tasks = ['orient', 'alfred-next'];
  writeOrientation(orientPayload);
  if (jsonOut) console.log(JSON.stringify(orientPayload, null, 2));
  else if (!quiet) {
    log('Fox orient — Bat-computer online');
    log(`  ${orientPayload.phase ?? 'new'} · ${orientPayload.track} · gate ${orientPayload.gate_verdict}`);
    log(`  next: ${orientPayload.next}`);
    if (orientPayload.bruce_action === 'approve') log('  awaiting: Master Bruce — I approve');
    if (orientPayload.bruce_action === 'commit') log('  awaiting: Master Bruce — commit (ROADMAP + CHANGELOG first)');
    if (orientPayload.bruce_action === 'client_accept') log('  awaiting: Master Bruce — client accepted');
    if (orientPayload.bruce_action === 'track_redirect') log('  track redirect offered — bat-signal/nano vs planning');
    if (orientPayload.patrol_executor_missing) log('  patrol: executor not configured — supervised only');
    if (orientPayload.workflow_track_stale) log('  workflow ledger was stale — refreshed this orient');
    if (orientPayload.bruce_action === 'production_readiness_suggested') {
      log('  Solstice audit recommended before real users');
    }
    if (orientPayload.fox_lock) log('  Fox Lock active — PASS claims need verify evidence');
    if (orientPayload.foundation_skip?.length) {
      log(`  F1 express: foundation detected (${orientPayload.foundation_skip.join(', ')}) — validate or skip F1`);
    }
    if (orientPayload.robin_auto_dispatch) log(`  Robin auto-dispatch: ${orientPayload.robin_payloads?.opportunity?.robin}`);
    else if (orientPayload.robin_payloads) log(`  Robin ready: ${orientPayload.robin_payloads.opportunity.robin}`);
    if (orientPayload.wave_auto_dispatch) {
      log(`  Wave patrol: ${orientPayload.wave_payloads?.pending_count} fresh Task(s) sub-step ${orientPayload.sub_step}`);
    } else if (orientPayload.wave_payloads) {
      log(`  Wave ready: ${orientPayload.wave_payloads.pending_count} task(s)`);
    }
    if (orientPayload.new_chat_required) {
      log('  fresh patrol: start new chat — @preflight.json only');
      if (orientPayload.fresh_chat_prompt) log(`  next chat prompt: ${orientPayload.fresh_chat_prompt}`);
    }
    if (orientPayload.auto_proceed) log('  Bat-Loop: Alfred proceeds next sub-step while gates PASS');
    if (orientPayload.stuck) log(`  STUCK: ${(orientPayload.stuck_causes ?? []).join('; ')}`);
    if (orientPayload.context_quality === 'POOR') log('  context POOR — heavy sub-step blocked');
    if (orientPayload.context_profile) {
      log(
        `  context profile: ${orientPayload.context_profile} (${orientPayload.context_profile_source ?? 'auto'}) · scaffold ${orientPayload.scaffolding_level ?? 'medium'} · suggest tier ${orientPayload.suggested_model_tier ?? 'code'}`
      );
    }
    if (orientPayload.context_audit_due) log('  context audit due — Fox --context-audit');
    if (orientPayload.context_signal === 'WARN') {
      log(`  context WARN — ${orientPayload.context_tokens ?? '?'} tokens (wrap up)`);
    }
    if (orientPayload.context_signal === 'ROTATE') {
      log(`  context ROTATE — ${orientPayload.context_tokens ?? '?'} tokens — fresh chat required`);
    }
  }
  return orientPayload;
}

function context(force) {
  const out = join(root, 'gothamFiles/docs/PROJECT-CONTEXT.md');
  if (existsSync(out) && !force) {
    const result = { action: 'skip', path: 'gothamFiles/docs/PROJECT-CONTEXT.md', reason: 'exists' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log('Fox context: already mapped (use --force)');
    return result;
  }
  if (!hasSourceCode() && detectMode() === 'NEW') {
    const result = { action: 'skip', reason: 'greenfield — no scan yet' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const path = generateProjectContext();
  if (detectMode() === 'RETROFIT') {
    discoverStandards(force);
  }
  const statusPath = join(root, 'project-status.yml');
  if (existsSync(statusPath)) {
    let text = readFileSync(statusPath, 'utf8');
    if (/context_generated:\s*\S+/m.test(text)) {
      text = text.replace(/context_generated:\s*\S+/m, 'context_generated: true');
    } else if (/^\s+fox:\s*\n/m.test(text)) {
      text = text.replace(/(^\s+fox:\s*\n)/m, '$1    context_generated: true\n');
    } else if (/^project:\s*\n/m.test(text)) {
      text = text.replace(/^(project:\s*\n)/m, '$1  fox:\n    context_generated: true\n');
    }
    writeFileSync(statusPath, text);
  }
  const result = { action: 'written', path: path.replace(root, '').replace(/^[/\\]/, '') };
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox context: ${result.path}`);
  return result;
}

function doctor(fix) {
  const checks = [];
  const push = (id, ok, msg) => checks.push({ id, ok, msg });

  push('skill', existsSync(join(root, '.cursor/skills/alfred/SKILL.md')), 'Alfred skill');
  push('ponytail', existsSync(join(root, '.cursor/rules/ponytail.mdc')), 'Ponytail rule');
  push('alfred_voice', existsSync(join(root, '.cursor/rules/alfred-voice.mdc')), 'Alfred voice rule');
  push('alfred_project', existsSync(join(root, '.cursor/rules/alfred-project.mdc')), 'Alfred project rule');
  push('scripts', existsSync(join(root, 'scripts/alfred-fox.mjs')), 'Fox script');
  push('status', existsSync(join(root, 'project-status.yml')), 'project-status.yml');
  push('orient', existsSync(join(root, 'gothamFiles/.gate/orientation.json')), 'orientation.json');
  push('preflight', existsSync(join(root, 'gothamFiles/.gate/preflight.json')), 'preflight.json');

  const gate = runGates({ verify: false, light: true });
  push('gate', gate.verdict !== 'FAIL', `gate ${gate.verdict}`);

  const spot = spotVerifyEvidence();
  if (existsSync(join(root, 'gothamFiles/.gate/verify-last.json'))) {
    push('spot_verify', spot.ok, spot.message);
  }

  const mode = detectMode();
  if (mode === 'RETROFIT') {
    push('context', existsSync(join(root, 'gothamFiles/docs/PROJECT-CONTEXT.md')), 'PROJECT-CONTEXT.md');
  }

  const status = readStatus();
  if (status?.text) {
    const evidenceGaps = scanSdlcEvidenceGaps(status.text);
    push('sdlc_evidence', evidenceGaps.length === 0, evidenceGaps.length ? `${evidenceGaps.length} SDLC gap(s)` : 'SDLC disk evidence');
  }

  let fixActions = [];
  if (fix && checks.some((c) => !c.ok && ['ponytail', 'alfred_voice', 'alfred_project', 'scripts'].includes(c.id))) {
    const r = spawnSync(process.execPath, ['.cursor/skills/alfred/install.mjs', '--install'], {
      cwd: root,
      encoding: 'utf8',
    });
    fixActions.push({ install: r.status === 0 ? 'ok' : 'fail' });
  }

  const ok = checks.every((c) => c.ok);
  const result = { ok, checks, fixActions, gate: gate.verdict };
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else {
    log('Fox doctor — cave systems check');
    for (const c of checks) log(`  ${c.ok ? '✓' : '✗'} ${c.msg}`);
  }
  return result;
}

function verifyEvidence() {
  const claim = getArg('claim') ?? 'verify';
  const exitCode = Number(getArg('exit') ?? '0');
  const summary = getArg('summary') ?? '';
  const source = getArg('source') ?? 'agent_report';
  const feature = getArg('feature') ?? readStatus()?.feature ?? null;
  if (Number(exitCode) === 0 && !['script', 'fox_spot_verify', 'fox_script_verify'].includes(source)) {
    const result = {
      recorded: false,
      error:
        'PASS verify evidence requires --source script with a real terminal exit code this turn (or run Fox --spot-verify to upgrade existing evidence)',
    };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(result.error);
    process.exitCode = 1;
    return result;
  }
  if (source === 'alfred_estimate') {
    const result = {
      recorded: false,
      error: 'alfred_estimate cannot stamp verify evidence — run the command and pass --source script',
    };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(result.error);
    process.exitCode = 1;
    return result;
  }
  const wantsTdd = flags.has('--tdd');
  const tddRedExit = getArg('tdd-red-exit');
  const tddGreenExit = getArg('tdd-green-exit');
  let tddRedGreen = false;
  if (wantsTdd) {
    if (tddRedExit == null || tddGreenExit == null) {
      const result = {
        recorded: false,
        error: 'TDD stamp requires --tdd-red-exit (non-zero) and --tdd-green-exit 0 — bare --tdd is rejected',
      };
      if (jsonOut) console.log(JSON.stringify(result, null, 2));
      else log(result.error);
      process.exitCode = 1;
      return result;
    }
    if (Number(tddRedExit) === 0 || Number(tddGreenExit) !== 0) {
      const result = {
        recorded: false,
        error: 'TDD stamp invalid — red phase must fail (non-zero exit) and green phase must pass (exit 0)',
      };
      if (jsonOut) console.log(JSON.stringify(result, null, 2));
      else log(result.error);
      process.exitCode = 1;
      return result;
    }
    tddRedGreen = true;
  }
  let executed = null;
  if (source === 'script' && Number(exitCode) === 0) {
    executed = executeVerifyClaim(claim, feature, getArg('command'));
    if (executed.error) {
      const result = { recorded: false, error: executed.error };
      if (jsonOut) console.log(JSON.stringify(result, null, 2));
      else log(result.error);
      process.exitCode = 1;
      return result;
    }
    if (Number(executed.actual) !== Number(exitCode)) {
      const result = {
        recorded: false,
        error: `Fox executed ${executed.cmd ?? claim} — exit ${executed.actual}, not claimed ${exitCode}`,
      };
      if (jsonOut) console.log(JSON.stringify(result, null, 2));
      else log(result.error);
      process.exitCode = 1;
      return result;
    }
  }
  writeVerifyEvidence({
    claim,
    exit: exitCode,
    summary,
    source: executed?.source ?? source,
    feature,
    tdd_red_green: tddRedGreen,
    tdd_red_exit: tddRedExit != null ? Number(tddRedExit) : null,
    tdd_green_exit: tddGreenExit != null ? Number(tddGreenExit) : null,
    tdd_log_hash: getArg('tdd-log-hash') ?? null,
    executed_command: executed?.cmd ?? getArg('command') ?? null,
    script_executed_at: executed ? new Date().toISOString() : null,
  });
  const result = {
    recorded: true,
    claim,
    exit: exitCode,
    summary,
    source: executed?.source ?? source,
    feature,
    tdd_red_green: tddRedGreen,
    executed_command: executed?.cmd ?? null,
  };
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox evidence logged: ${claim} exit ${exitCode} — ${summary}`);
  return result;
}

function spotVerify() {
  const result = spotVerifyEvidence(getArg('feature') ?? readStatus()?.feature ?? null);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(result.message);
  if (!result.ok) process.exitCode = 1;
  return result;
}

function smoke() {
  const fid = getArg('feature') ?? readStatus()?.feature ?? 'F1';
  const config = readAlfredConfig();
  const dir = join(root, 'gothamFiles/.gate', `demo-${fid}`);
  mkdirSync(dir, { recursive: true });
  const status = readStatus();
  const projectType = status?.text?.match(/^\s+type:\s*(\S+)/m)?.[1] ?? '';
  const input = getArg('input');
  let supplied = {};
  if (input && existsSync(join(root, input))) {
    try {
      supplied = JSON.parse(readFileSync(join(root, input), 'utf8'));
    } catch {
      supplied = { status: 'fail', error: 'input is invalid JSON' };
    }
  }
  const checklist = {
    feature: fid,
    at: new Date().toISOString(),
    code_fingerprint: computeCodeFingerprint(root),
    smoke_required: config?.smoke_required === 'true' || config?.smoke_required === true,
    web_app: projectType === 'web-app',
    platform: supplied.platform ?? (projectType === 'web-app' ? 'web' : projectType || null),
    agent: 'Use browser MCP: snapshot PRD critical paths, save screenshots here',
    paths: [`gothamFiles/.gate/demo-${fid}/`],
    status: supplied.status ?? 'pending',
    ac_paths: supplied.ac_paths ?? [],
    screenshots: supplied.screenshots ?? [],
    screenshot_artifacts: hashEvidenceArtifacts(supplied.screenshots ?? []),
    reference_pairs: supplied.reference_pairs ?? [],
    reference_pair_artifacts: hashEvidenceArtifacts(
      (supplied.reference_pairs ?? []).flatMap((p) =>
        [p?.built_screenshot, p?.ref_path].filter(Boolean)
      )
    ),
    source: supplied.source ?? (input ? input : 'pending'),
    runner: getArg('runner') ?? supplied.runner ?? null,
  };
  if (String(checklist.status).toLowerCase() === 'pass') {
    if (!checklist.runner || String(checklist.runner).trim().length < 2) {
      const result = { ok: false, error: 'pass --runner (browser-mcp|playwright|manual-smoke|…) when status is pass' };
      if (jsonOut) console.log(JSON.stringify(result, null, 2));
      else log(result.error);
      process.exitCode = 1;
      return result;
    }
    if (!checklist.source || /^(alfred|agent|pending|estimate)/i.test(String(checklist.source))) {
      const result = { ok: false, error: 'pass --source with independent smoke output (not agent_report)' };
      if (jsonOut) console.log(JSON.stringify(result, null, 2));
      else log(result.error);
      process.exitCode = 1;
      return result;
    }
  }
  const prd = join(root, 'gothamFiles/docs/features');
  writeJsonAtomic(join(dir, 'smoke-checklist.json'), checklist);
  if (jsonOut) console.log(JSON.stringify(checklist, null, 2));
  else log(`Fox smoke checklist: gothamFiles/.gate/demo-${fid}/smoke-checklist.json`);
  return checklist;
}

function analyzeFeature() {
  const status = readStatus();
  if (!status) {
    const result = { verdict: 'FAIL', items: [{ level: 'fail', message: 'project-status.yml missing' }] };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log('Fox analyze: no project-status.yml');
    return result;
  }
  const fid = getArg('feature') ?? status.feature;
  if (!fid) {
    const result = { verdict: 'FAIL', items: [{ level: 'fail', message: 'No feature — pass --feature F2' }] };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const result = runFeatureAnalyze(fid, status.text);
  writeAnalyzeCache(fid, status.text, result);
  writeGateArtifact('analyze', fid, result);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox analyze ${fid}: ${result.verdict}`);
  return result;
}

function convergeFeature() {
  const status = readStatus();
  if (!status) {
    const result = { verdict: 'FAIL', items: [{ level: 'fail', message: 'project-status.yml missing' }] };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const fid = getArg('feature') ?? status.feature;
  if (!fid) {
    const result = { verdict: 'FAIL', items: [{ level: 'fail', message: 'No feature — pass --feature F2' }] };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const spot = spotVerifyEvidence(fid);
  if (!spot.ok) {
    const skipped = spot.status === 'SKIP';
    const result = {
      verdict: skipped ? 'CONCERNS' : 'FAIL',
      items: [{ level: skipped ? 'concern' : 'fail', message: spot.message }],
      scope: 'converge',
      feature: fid,
    };
    writeGateArtifact('converge', fid, result);
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(`Fox converge ${fid}: ${result.verdict} — ${spot.message}`);
    return result;
  }
  const result = runFeatureConverge(fid, status.text);
  writeGateArtifact('converge', fid, result);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox converge ${fid}: ${result.verdict}${result.complete ? ' · complete' : ''}`);
  return result;
}

function graphCheckFeature() {
  const status = readStatus();
  if (!status) {
    const result = { verdict: 'FAIL', items: [{ level: 'fail', message: 'project-status.yml missing' }] };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log('Fox graph-check: no project-status.yml');
    return result;
  }
  const fid = getArg('feature') ?? status.feature;
  if (!fid) {
    const result = { verdict: 'FAIL', items: [{ level: 'fail', message: 'No feature — pass --feature F2' }] };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const result = runGraphCheck(fid, status.text, { preDemo: true });
  writeGateArtifact('graph-check', fid, result);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox graph-check ${fid}: ${result.verdict}${result.pre_demo_ready ? ' · demo-ready' : ''}`);
  return result;
}

function requirementsFeature() {
  const status = readStatus();
  if (!status) {
    const result = { verdict: 'FAIL', items: [{ level: 'fail', message: 'project-status.yml missing' }] };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const fid = getArg('feature') ?? status.feature;
  if (!fid) {
    const result = { verdict: 'FAIL', items: [{ level: 'fail', message: 'No feature — pass --feature F2' }] };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const result = runRequirementsCheck(fid, status.text);
  writeGateArtifact('requirements', fid, result);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox requirements ${fid}: ${result.verdict}`);
  return result;
}

function designGateFeature() {
  const status = readStatus();
  if (!status) {
    const result = { verdict: 'FAIL', items: [{ level: 'fail', message: 'project-status.yml missing' }] };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const fid = getArg('feature') ?? status.feature;
  if (!fid) {
    const result = { verdict: 'FAIL', items: [{ level: 'fail', message: 'No feature — pass --feature F2' }] };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const result = runDesignGate(fid, status.text);
  writeGateArtifact('design-gate', fid, result);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox design ${fid}: ${result.verdict}`);
  return result;
}

function parseScoresArg() {
  const scoresPath = getArg('scores');
  if (!scoresPath) return null;
  const abs = join(root, scoresPath);
  if (!existsSync(abs)) return { error: `scores file missing: ${scoresPath}` };
  try {
    return { scores: JSON.parse(readFileSync(abs, 'utf8')) };
  } catch {
    return { error: 'scores file is not valid JSON' };
  }
}

function designCritiqueStamp() {
  const fid = getArg('feature') ?? readStatus()?.feature;
  if (!fid) {
    const result = { ok: false, error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    process.exitCode = 1;
    return result;
  }
  const scoresParsed = parseScoresArg();
  if (scoresParsed?.error) {
    const result = { ok: false, error: scoresParsed.error };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(`Fox design critique: ${scoresParsed.error}`);
    process.exitCode = 1;
    return result;
  }
  const verdictRaw = getArg('verdict');
  if (!verdictRaw) {
    const result = { ok: false, error: '--verdict PASS|FAIL|CONCERNS required (no default PASS)' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(`Fox design critique: ${result.error}`);
    process.exitCode = 1;
    return result;
  }
  const verdict = verdictRaw;
  const payload = writeDesignCritique(fid, verdict, {
    summary: getArg('summary') ?? '',
    reportPath: getArg('report'),
    reportHash: getArg('report-hash'),
    command: getArg('command') ?? 'impeccable critique',
    scores: scoresParsed?.scores ?? null,
  });
  if (jsonOut) console.log(JSON.stringify(payload, null, 2));
  else if (payload.ok === false) log(`Fox design critique FAIL: ${payload.error}`);
  else log(`Fox design critique: ${fid} ${verdict} (bound)`);
  if (payload.ok === false) process.exitCode = 1;
  return payload;
}

function impeccableAuditStamp() {
  const fid = getArg('feature') ?? readStatus()?.feature;
  if (!fid) {
    const result = { ok: false, error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    process.exitCode = 1;
    return result;
  }
  const verdictRaw = getArg('verdict');
  if (!verdictRaw) {
    const result = { ok: false, error: '--verdict PASS|FAIL|CONCERNS required (no default PASS)' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(`Fox impeccable audit: ${result.error}`);
    process.exitCode = 1;
    return result;
  }
  const verdict = verdictRaw;
  const payload = writeImpeccableAudit(fid, verdict, {
    summary: getArg('summary') ?? '',
    reportPath: getArg('report'),
    reportHash: getArg('report-hash'),
    command: getArg('command') ?? 'impeccable audit',
  });
  if (jsonOut) console.log(JSON.stringify(payload, null, 2));
  else if (payload.ok === false) log(`Fox impeccable audit FAIL: ${payload.error}`);
  else log(`Fox impeccable audit: ${fid} ${verdict} (bound)`);
  if (payload.ok === false) process.exitCode = 1;
  return payload;
}

function designSpotVerifyCmd() {
  const result = spotVerifyDesignEvidence(getArg('feature') ?? readStatus()?.feature ?? null);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(result.message);
  if (!result.ok) process.exitCode = 1;
  return result;
}

function renderedQualityCmd() {
  const fid = getArg('feature') ?? readStatus()?.feature;
  const input = getArg('input');
  if (!fid || !input) {
    const result = { ok: false, issues: ['pass --feature F2 --input path/to/evidence.json'] };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(`Fox rendered quality: ${result.issues[0]}`);
    return result;
  }
  const result = writeRenderedQualityEvidence(fid, join(root, input));
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(result.ok ? `Fox rendered quality ${fid}: PASS` : `Fox rendered quality ${fid}: FAIL — ${result.issues.join('; ')}`);
  return result;
}

function robinPayloadsCmd() {
  const status = readStatus();
  const config = readAlfredConfig();
  const parallel = status ? detectParallelOpportunity(status.text, status.phase) : null;
  const payload = buildRobinPayloads(status, { auto_dispatch: shouldAutoRobin(config, parallel) });
  if (!payload) {
    const result = { ready: false, reason: 'no parallel_opportunity' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log('Fox: no Robin dispatch — sequential patrol');
    return result;
  }
  const outPath = join(root, 'gothamFiles/.gate/robin-payloads.json');
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeJsonAtomic(outPath, payload);
  if (jsonOut) console.log(JSON.stringify(payload, null, 2));
  else log(`Fox Robin brief: gothamFiles/.gate/robin-payloads.json — ${payload.opportunity.robin}`);
  return payload;
}

function reworkCmd() {
  const fid = getArg('feature') ?? readStatus()?.feature;
  const subStep = getArg('sub-step') ?? getArg('sub_step');
  const reason = getArg('reason') ?? 'demo rejected';
  if (!fid || !subStep) {
    const result = { ok: false, error: 'pass --feature F2 --sub-step 4 [--reason ...]' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log('Fox rework: need --feature and --sub-step');
    return result;
  }
  const categories = (getArg('categories') ?? getArg('category') ?? '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  const payload = writeReworkCheckpoint(fid, subStep, reason, { categories });
  if (jsonOut) console.log(JSON.stringify(payload, null, 2));
  else log(`Fox rework checkpoint: ${fid} resumes at sub-step ${subStep}`);
  return payload;
}

function docsReconciledCmd() {
  const fid = getArg('feature') ?? readStatus()?.feature;
  if (!fid) {
    const result = { ok: false, error: 'pass --feature F2 --artifacts path1,path2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(`Fox docs reconcile: ${result.error}`);
    process.exitCode = 1;
    return result;
  }
  const artifacts = (getArg('artifacts') ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  const result = markDocsReconciled(fid, artifacts);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(result.ok
    ? `Fox docs reconcile ${fid}: PASS · ${artifacts.length} artifact(s)`
    : `Fox docs reconcile ${fid}: FAIL · ${result.error}`);
  if (!result.ok) process.exitCode = 1;
  return result;
}

function confirmTeamCmd() {
  const result = confirmDeliveryTeam(getArg('size'), getArg('collaboration'));
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(result.ok
    ? `Fox team confirmed: ${result.team.size} · ${result.team.collaboration} · ${result.ceremony_tier}`
    : `Fox team: ${result.error}`);
  if (!result.ok) process.exitCode = 1;
  return result;
}

function teamFilesArg() {
  return (getArg('files') ?? '').split(',').map((value) => value.trim()).filter(Boolean);
}

function whoCmd() {
  const result = registerTeamDeveloper(getArg('name') ?? '', getArg('email') ?? '');
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox developer: ${result.developer.name} · ${result.developer.source}${result.developer.git_available ? ' · git' : ' · no git'}`);
  return result;
}

function teamStatusCmd() {
  const result = teamStatus({ developer: getArg('name') ?? '' });
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else {
    log(`Fox team: ${result.team.size} · ${result.team.collaboration} · ${result.git_available ? 'git' : 'no git'}`);
    for (const developer of result.developers) log(`  ${developer.name} · ${developer.id}`);
    for (const assignment of result.assignments) {
      log(`  ${assignment.feature}: ${assignment.assigned_to ?? 'unassigned'}${assignment.paired_with ? ` + ${assignment.paired_with}` : ''}`);
    }
    for (const reservation of result.reservations) {
      log(`  reserved: ${reservation.file} · ${reservation.developer} · ${reservation.feature}`);
    }
  }
  return result;
}

function reserveCmd() {
  const result = reserveTeamFiles({
    feature: getArg('feature') ?? readStatus()?.feature,
    subStep: getArg('sub-step') ?? getArg('sub_step'),
    files: teamFilesArg(),
    developer: getArg('name') ?? '',
  });
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(result.ok ? `Fox reserved: ${result.reserved.join(', ')}` : `Fox reservation blocked: ${result.error ?? `${result.conflicts.length} conflict(s)`}`);
  if (!result.ok) process.exitCode = 1;
  return result;
}

function releaseCmd() {
  const result = releaseTeamFiles({
    feature: getArg('feature'),
    files: teamFilesArg(),
    developer: getArg('name') ?? '',
  });
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox released: ${result.released.join(', ') || 'none'}`);
  return result;
}

function conflictCheckCmd() {
  const result = checkTeamFileConflicts({ files: teamFilesArg(), developer: getArg('name') ?? '' });
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(result.ok ? 'Fox conflict check: PASS' : `Fox conflict check: FAIL · ${result.conflicts.length} reservation conflict(s)`);
  if (!result.ok) process.exitCode = 1;
  return result;
}

function handoffsCmd() {
  const handoffs = getAllOpenQuestions().filter((item) => /\[Handoff\]/i.test(item.text ?? item));
  const result = { ok: true, handoffs };
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else if (!handoffs.length) log('Fox handoffs: none');
  else for (const handoff of handoffs) log(`Fox handoff: ${handoff.text ?? handoff}`);
  return result;
}

function dependencyAuditCmd() {
  const result = writeDependencyAuditReport();
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox dependency audit: ${result.verdict} · ${result.path}`);
  if (result.verdict === 'FAIL') process.exitCode = 1;
  return result;
}

function qualityToolCmd(result, label) {
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox ${label}: ${result.verdict}${result.items?.length ? ` · ${result.items[0].message}` : ''}`);
  if (result.verdict === 'FAIL') process.exitCode = 1;
  return result;
}

function waveCmd() {
  const status = readStatus();
  if (!status) {
    const result = { ok: false, error: 'no project-status.yml' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const fid = getArg('feature') ?? status.feature;
  if (!fid) {
    const result = { ok: false, error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  let subStep = getArg('sub-step') ?? getArg('sub_step');
  if (!subStep) {
    const orientPath = join(root, 'gothamFiles/.gate/orientation.json');
    if (existsSync(orientPath)) {
      try {
        subStep = JSON.parse(readFileSync(orientPath, 'utf8')).sub_step;
      } catch {
        /* empty */
      }
    }
  }
  if (subStep == null) {
    subStep = nextFeatureSubStep(status.text, fid).step;
  }
  const config = readAlfredConfig();
  const track = status.text.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  if (!shouldUseWave(status.phase, subStep, fid, config, track)) {
    const result = { ready: false, reason: 'no wave_opportunity — sync execution packet + pending tasks' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log('Fox wave: no patrol — sequential or tasks complete');
    return result;
  }
  const payload = buildWavePayloads(
    { text: status.text, phase: status.phase, feature: fid },
    subStep,
    { auto_dispatch: shouldAutoWave(config, true) }
  );
  if (jsonOut) console.log(JSON.stringify(payload, null, 2));
  else log(`Fox wave: ${payload.path} — ${payload.pending_count} Task(s) sub-step ${subStep}`);
  return payload;
}

function demoApproveCmd() {
  const fid = getArg('feature') || getArg('f') || readStatus()?.feature;
  if (!fid || !isValidFeatureId(fid)) {
    const result = { ok: false, error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(`Fox demo-approve failed: ${result.error}`);
    return result;
  }
  const result = recordDemoApproval(fid, { notes: getArg('notes') || '', source: 'fox' });
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else if (result.ok) log(`Fox demo-approve ${fid}: ${result.approval}`);
  else log(`Fox demo-approve failed: ${result.error}`);
  return result;
}

function featureCommitCmd() {
  const status = readStatus();
  const fid = getArg('feature') ?? status?.feature;
  if (!fid) {
    const result = { ok: false, error: 'pass --feature F1' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const config = readAlfredConfig();
  const descriptionOverride = getArg('description') ?? '';
  const commit = runFeatureCommit({
    feature: fid,
    statusText: status?.text ?? '',
    config,
    descriptionOverride,
  });
  writeGateArtifact('feature-commit', fid, { verdict: commit.ok ? 'PASS' : 'FAIL', ...commit });
  if (jsonOut) console.log(JSON.stringify(commit, null, 2));
  else if (commit.ok) log(`Fox feature-commit ${fid}: ${commit.header} (${commit.sha})`);
  else log(`Fox feature-commit ${fid} skipped: ${commit.reason}`);
  return commit;
}

function fixApproveCmd() {
  const slug = getArg('slug');
  if (!slug) {
    const result = { ok: false, error: 'pass --slug checkout-oauth' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const status = readStatus();
  const track =
    getArg('track') ?? status?.text?.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'bat-signal';
  const result = recordFixApproval(slug, {
    summary: getArg('summary') ?? '',
    repro_steps: getArg('repro') ?? '',
    track,
  });
  writeGateArtifact('fix-approve', `BS-${result.slug ?? slug}`, {
    verdict: result.ok ? 'PASS' : 'FAIL',
    ...result,
  });
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else if (result.ok) log(`Fox fix-approve BS-${result.slug}: verified by Bruce`);
  else log(`Fox fix-approve skipped: ${result.reason ?? result.error}`);
  return result;
}

function fixCommitCmd() {
  const slug = getArg('slug');
  if (!slug) {
    const result = { ok: false, error: 'pass --slug checkout-oauth' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const status = readStatus();
  const config = readAlfredConfig();
  const track =
    getArg('track') ?? status?.text?.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'bat-signal';
  const commit = runFixCommit({
    slug,
    descriptionOverride: getArg('description') ?? '',
    scope: getArg('scope') ?? '',
    track,
    summary: getArg('summary') ?? '',
    reproSteps: getArg('repro') ?? '',
    config,
  });
  writeGateArtifact('fix-commit', `BS-${slug}`, { verdict: commit.ok ? 'PASS' : 'FAIL', ...commit });
  if (jsonOut) console.log(JSON.stringify(commit, null, 2));
  else if (commit.ok) log(`Fox fix-commit BS-${commit.slug ?? slug}: ${commit.header} (${commit.sha})`);
  else log(`Fox fix-commit BS-${slug} skipped: ${commit.reason}`);
  return commit;
}

function fixPendingCmd() {
  const slug = getArg('slug');
  if (!slug) {
    const result = { ok: false, error: 'pass --slug checkout-oauth' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const status = readStatus();
  const track =
    getArg('track') ?? status?.text?.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'bat-signal';
  const payload = writeFixPending({
    slug,
    summary: getArg('summary') ?? '',
    repro_steps: getArg('repro') ?? '',
    track,
    fix_ready: !flags.has('--not-ready'),
  });
  if (jsonOut) console.log(JSON.stringify({ ok: true, ...payload }, null, 2));
  else log(`Fox fix-pending BS-${payload.slug}: ready=${payload.fix_ready}`);
  return payload;
}

function waveBarrierCmd() {
  const status = readStatus();
  const fid = getArg('feature') ?? status?.feature;
  if (!fid) {
    const result = { ok: false, error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  let subStep = getArg('sub-step') ?? getArg('sub_step');
  if (subStep == null && status?.text) subStep = nextFeatureSubStep(status.text, fid).step;
  const resultsFile = getArg('results-file') ?? getArg('results');
  let externalResults = [];
  if (resultsFile && existsSync(join(root, resultsFile))) {
    try {
      externalResults = JSON.parse(readFileSync(join(root, resultsFile), 'utf8'));
      if (!Array.isArray(externalResults)) externalResults = [externalResults];
    } catch {
      externalResults = [];
    }
  }
  const barrier = runWaveBarrier(fid, subStep, {
    results: externalResults,
    require_all_pass: !flags.has('--partial'),
  });
  if (jsonOut) console.log(JSON.stringify(barrier, null, 2));
  else log(`Fox wave-barrier ${fid}: ${barrier.verdict} — ${barrier.task_passed}/${barrier.task_total} tasks`);
  if (barrier.verdict === 'FAIL') process.exitCode = 1;
  return barrier;
}

function tasksCmd() {
  const status = readStatus();
  const fid = getArg('feature') ?? status?.feature;
  const passId = getArg('pass');
  if (!fid) {
    const result = { ok: false, error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  let taskTitle = '';
  let subStep = status?.text && fid ? nextFeatureSubStep(status.text, fid).step : null;
  if (passId) {
    const before = readFeatureTasks(fid);
    taskTitle = before?.tasks?.find((t) => t.id === passId)?.title ?? passId;
    if (taskPassRequiresVerify(subStep)) {
      const receipt = validateReceiptEvidence({ feature: fid });
      if (!receipt.ok) {
        const result = { ok: false, error: `task pass blocked — ${receipt.message}` };
        if (jsonOut) console.log(JSON.stringify(result, null, 2));
        else log(result.error);
        process.exitCode = 1;
        return result;
      }
    }
    const marked = markFeatureTaskPass(fid, passId, {
      require_verify: taskPassRequiresVerify(subStep),
      feature: fid,
    });
    if (!marked.ok) {
      const result = { ok: false, error: marked.error ?? 'task pass failed' };
      if (jsonOut) console.log(JSON.stringify(result, null, 2));
      else log(result.error);
      process.exitCode = 1;
      return result;
    }
    const tokensRaw = getArg('tokens');
    const durationRaw = getArg('duration-ms') ?? getArg('duration');
    recordGraphNodeTelemetry({
      node_id: passId,
      node_type: 'wave_task',
      node_kind: 'agent',
      feature: fid,
      sub_step: subStep,
      model_tier: modelTierForWave(subStep),
      total_tokens: tokensRaw != null ? Number(tokensRaw) : 0,
      duration_ms: durationRaw != null ? Number(durationRaw) : 0,
      measured: tokensRaw != null || durationRaw != null,
    });
  }
  const sync = syncFeatureTasksFromExecution(fid);
  const gate = runFeatureTasksGate(fid);
  let commit = null;
  let barrier = null;
  if (passId) {
    const config = readAlfredConfig();
    const track = status?.text?.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
    commit = runAutoCommitForTask({
      feature: fid,
      taskId: passId,
      subStep,
      track,
      taskTitle,
      config,
    });
  }
  if (gate.ok && subStep != null) {
    barrier = runWaveBarrier(fid, subStep, { require_all_pass: true });
  }
  const result = { sync, gate, tasks: readFeatureTasks(fid), commit, barrier };
  writeGateArtifact('tasks', fid, { verdict: gate.ok ? 'PASS' : 'FAIL', ...gate, commit });
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else {
    log(`Fox tasks ${fid}: ${gate.done}/${gate.total} complete`);
    if (commit?.ok) log(`  commit: ${commit.header} (${commit.sha})`);
    else if (commit && passId) log(`  commit skipped: ${commit.reason}`);
    if (barrier) log(`  wave-barrier: ${barrier.verdict} — ${barrier.task_passed}/${barrier.task_total}`);
  }
  return result;
}

function contextBytesCmd() {
  const config = readAlfredConfig();
  if (flags.has('--reset')) {
    const session = resetSessionContextBytes();
    const result = { ok: true, action: 'reset', context_bytes: session.context_bytes ?? 0 };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log('Fox context-bytes: reset');
    return result;
  }
  const addRaw = getArg('add');
  if (addRaw != null) {
    const delta = parseInt(addRaw, 10);
    if (!Number.isFinite(delta) || delta < 0) {
      const result = { ok: false, error: 'pass --add N (non-negative integer bytes)' };
      if (jsonOut) console.log(JSON.stringify(result, null, 2));
      return result;
    }
    const session = recordContextBytes(delta);
    const signal = computeContextSignal(session.context_bytes ?? 0, config);
    const result = { ok: true, added: delta, ...signal };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(`Fox context-bytes: +${delta} → ${signal.tokens} tokens (${signal.signal})`);
    return result;
  }
  const session = readSessionState();
  const signal = computeContextSignal(session.context_bytes ?? 0, config);
  const result = { ok: true, ...signal };
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox context-bytes: ${signal.bytes} bytes · ${signal.tokens} tokens · ${signal.signal}`);
  return result;
}

function discoverStandardsCmd() {
  const result = discoverStandards(flags.has('--force'));
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox discover-standards: ${result.action} ${result.path ?? ''}`);
  return result;
}

function demoPackCmd() {
  const status = readStatus();
  if (!status) {
    const result = { ok: false, error: 'no project-status.yml' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const fid = getArg('feature') ?? status.feature;
  if (!fid) {
    const result = { ok: false, error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const result = buildDemoPack(fid, status.text);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox demo pack: ${result.path} · converge ${result.converge}`);
  return result;
}

function changeInitCmd() {
  const status = readStatus();
  if (!status) {
    const result = { ok: false, error: 'no project-status.yml' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const fid = getArg('feature') ?? status.feature;
  if (!fid) {
    const result = { ok: false, error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const track = status.text.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  const orient = {
    phase: status.phase,
    track,
    mode: detectMode(),
    feature: fid,
  };
  const folder = ensureChangeFolder(fid, status.text, orient);
  const result = { ok: !!folder, folder };
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox change folder: ${folder ?? 'skipped — not brownfield patrol'}`);
  return result;
}

function changeArchiveCmd() {
  const status = readStatus();
  if (!status) {
    const result = { ok: false, error: 'no project-status.yml' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const fid = getArg('feature') ?? status.feature;
  if (!fid) {
    const result = { ok: false, error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const result = archiveChangeFolderIfShipped(fid, status.text) ?? { ok: false, reason: 'not shipped or already archived' };
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox change archive: ${result.archived ?? result.reason}`);
  return result;
}

function resolveCrId() {
  const fromArg = getArg('cr');
  if (fromArg) return String(fromArg).toUpperCase();
  const status = readStatus();
  const fromYaml = status ? yamlNestedVal(status.text, 'project', 'current_cr') : null;
  return fromYaml ? String(fromYaml).toUpperCase() : null;
}

function crInitCmd() {
  const result = ensureCrFolder({
    slug: getArg('slug') || 'change',
    summary: getArg('summary') || '',
    crId: getArg('cr') || undefined,
  });
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else if (result.ok) log(`Fox CR packet: ${result.folder} (${result.crId})`);
  else log(`Fox CR init failed: ${result.error}`);
  return result;
}

function crApproveCmd() {
  const crId = resolveCrId();
  if (!crId) {
    const result = { ok: false, error: 'pass --cr CR-001 (or set project.current_cr)' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(`Fox CR approve failed: ${result.error}`);
    return result;
  }
  const result = approveCr(crId);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else if (result.ok) log(`Fox CR approved: ${result.approval}`);
  else log(`Fox CR approve failed: ${result.error}`);
  return result;
}

function crArchiveCmd() {
  const id = resolveCrId();
  if (!id) {
    const result = { ok: false, error: 'pass --cr CR-001 (or set project.current_cr)' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(`Fox CR archive failed: ${result.error}`);
    return result;
  }
  const result = archiveCrFolder(id);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else if (result.ok) log(`Fox CR archived: ${result.archived}`);
  else log(`Fox CR archive failed: ${result.error}`);
  return result;
}

function clientAcceptCmd() {
  const feature = getArg('feature') || getArg('f');
  if (!feature || !isValidFeatureId(feature)) {
    const result = { ok: false, error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(`Fox client-accept failed: ${result.error}`);
    return result;
  }
  const result = recordClientAcceptance(feature, { notes: getArg('notes') || '' });
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else if (result.ok) log(`Fox client acceptance: ${result.approval}`);
  else log(`Fox client-accept failed: ${result.error}`);
  return result;
}

function robinBarrierCmd() {
  const status = readStatus();
  const fid = getArg('feature') ?? status?.feature;
  const robin = getArg('robin') ?? 'dick';
  if (!fid) {
    const result = { ok: false, error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const spec = getArg('spec-verdict');
  const quality = getArg('quality-verdict');
  if (!spec || !quality) {
    const result = {
      ok: false,
      error: 'pass --spec-verdict PASS|FAIL --quality-verdict PASS|FAIL (no defaults)',
    };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(`Fox robin-barrier: ${result.error}`);
    process.exitCode = 1;
    return result;
  }
  const deliverable = getArg('deliverable');
  const merged =
    flags.has('--merged') && String(spec).toUpperCase() === 'PASS' && String(quality).toUpperCase() === 'PASS';
  const barrier = runRobinBarrier(fid, robin, {
    task: getArg('task'),
    deliverables: deliverable ? [deliverable] : [],
    merged,
    reviewers: { spec, quality },
    verdict: merged ? 'PASS' : 'FAIL',
  });
  if (jsonOut) console.log(JSON.stringify(barrier, null, 2));
  else log(`Fox robin-barrier ${fid}/${robin}: ${barrier.verdict}`);
  if (barrier.verdict === 'FAIL') process.exitCode = 1;
  return barrier;
}

function worktreeMergeCmd() {
  const robin = getArg('robin');
  const fid = getArg('feature') ?? readStatus()?.feature;
  const deliverable = getArg('deliverable');
  if (!robin || !fid) {
    const result = { ok: false, error: 'pass --robin dick --feature F2 [--deliverable path]' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const result = mergeRobinWorktree(robin, fid, deliverable);
  if (result.ok) {
    recordGraphNodeTelemetry({
      node_id: robin,
      node_type: 'robin',
      node_kind: 'agent',
      feature: fid,
      model_tier: modelTierForRobin(robin),
      total_tokens: Number(getArg('tokens') ?? 0),
      duration_ms: Number(getArg('duration-ms') ?? getArg('duration') ?? 0),
      measured: getArg('tokens') != null || getArg('duration-ms') != null || getArg('duration') != null,
    });
    const spec = getArg('spec-verdict');
    const quality = getArg('quality-verdict');
    if (spec && quality) {
      runRobinBarrier(fid, robin, {
        task: result.merged ?? deliverable,
        deliverables: deliverable ? [deliverable] : result.merged ? [result.merged] : [],
        merged: true,
        reviewers: { spec, quality },
        verdict:
          String(spec).toUpperCase() === 'PASS' && String(quality).toUpperCase() === 'PASS' ? 'PASS' : 'FAIL',
      });
    }
  }
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox worktree merge: ${result.ok ? result.merged : result.reason}`);
  return result;
}

function workflowOverrideCmd() {
  const result = writeWorkflowOverride(getArg('step'), getArg('value'));
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(result.ok
    ? `Fox workflow override: ${result.key} → ${result.value} (project-status.yml)`
    : `Fox workflow override: ${result.error}`);
  if (!result.ok) process.exitCode = 1;
  return result;
}

function mapCmd() {
  const result = mapCodebase(flags.has('--force'));
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox map: ${result.path ?? result.action}`);
  return result;
}

function reconcileCmd() {
  const status = readStatus();
  if (!status) {
    const result = { verdict: 'FAIL', error: 'no project-status.yml' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const fid = getArg('feature') ?? status.feature;
  const result = runSpecReconcile(fid, status.text);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox reconcile ${fid}: ${result.verdict} · drift ${result.drift === 'none' ? 'none' : 'yes'}`);
  if (result.verdict === 'FAIL') process.exitCode = 1;
  return result;
}

function tasksExportCmd() {
  const status = readStatus();
  const fid = getArg('feature') ?? status?.feature;
  const provider = getArg('provider') ?? 'gitlab';
  if (!fid) {
    const result = { ok: false, error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const result = exportTasksToIssues(fid, provider);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox tasks export: ${result.count ?? 0} issues → ${result.dir ?? result.reason}`);
  return result;
}

function mrBodyCmd() {
  const status = readStatus();
  const fid = getArg('feature') ?? status?.feature;
  const provider = getArg('provider') ?? 'gitlab';
  if (!fid) {
    const result = { ok: false, error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const result = generateMrBody(fid, status?.text ?? '', provider);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else if (result.ok) log(`Fox mr-body ${fid}: ${result.path}`);
  else log(`Fox mr-body skipped: ${result.reason}`);
  return result;
}

function releaseTagCmd() {
  const dryRun = !flags.has('--apply');
  const result = runReleaseTag({
    milestone: getArg('milestone'),
    dryRun,
    tagOverride: getArg('tag'),
  });
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else if (result.ok) {
    log(
      `Fox release-tag: ${result.dry_run ? 'dry-run' : 'applied'} · ${result.proposed_tag} (${result.bump} from ${result.commits} commit(s))`
    );
  } else log(`Fox release-tag skipped: ${result.reason}`);
  if (!result.ok) process.exitCode = 1;
  return result;
}

function acTestCheckCmd() {
  const status = readStatus();
  const fid = getArg('feature') ?? status?.feature;
  if (!fid) {
    if (jsonOut) console.log(JSON.stringify({ ok: false, error: 'pass --feature F2' }, null, 2));
    else log('Fox ac-test-check: need --feature F2');
    process.exitCode = 1;
    return;
  }
  const check = runAcTestCheck(fid);
  writeGateArtifact('ac-test-check', fid, check);
  if (jsonOut) console.log(JSON.stringify({ feature: fid, ...check }, null, 2));
  else if (check.ok) log(`Fox ac-test-check: ${fid} PASS — ${check.covered}/${check.total} ACs tested`);
  else log(`Fox ac-test-check: ${fid} FAIL — ${check.missing.slice(0, 3).join('; ')}`);
  process.exit(check.ok ? 0 : 1);
}

function contractCheckCmd() {
  const status = readStatus();
  const fid = getArg('feature') ?? status?.feature;
  if (!fid) {
    if (jsonOut) console.log(JSON.stringify({ ok: false, error: 'pass --feature F2' }, null, 2));
    else log('Fox contract-check: need --feature F2');
    process.exitCode = 1;
    return;
  }
  const check = runContractCheck(fid);
  writeGateArtifact('contract-check', fid, check);
  if (jsonOut) console.log(JSON.stringify({ feature: fid, ...check }, null, 2));
  else if (check.ok) log(`Fox contract-check: ${fid} PASS${check.skipped ? ' (skipped)' : ''}`);
  else log(`Fox contract-check: ${fid} FAIL — ${check.missing.slice(0, 3).join(', ')}`);
  process.exit(check.ok ? 0 : 1);
}

function stuckCmd() {
  const result = checkStuckState();
  writeStuckState(result);
  const status = readStatus();
  if (status) {
    const orient = buildOrientation(status);
    orient.fox_tasks = ['stuck'];
    writeOrientation(orient);
  }
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(result.stuck ? `Fox STUCK: ${result.causes.join('; ')}` : 'Fox STUCK: clear');
  return result;
}

function clarifyCmd() {
  const status = readStatus();
  if (!status) {
    const r = { ok: false, reason: 'no project-status.yml' };
    if (jsonOut) console.log(JSON.stringify(r, null, 2));
    return r;
  }
  const gaps = [];
  const openQs = getAllOpenQuestions(status.text);
  for (const q of openQs) gaps.push(`Open question: ${q}`);
  const features = parseFeatures(status.text);
  if (features.length === 0) gaps.push('No features in project-status.yml — FEATURE_LIST required before PRD');
  if (!existsSync(join(root, 'gothamFiles/docs/FEATURE_LIST.md'))) {
    gaps.push('FEATURE_LIST.md missing — normalize Bruce input (Excel/spreadsheet) in discovery first');
  }
  if (!phaseIsDone(status.text, 'discovery')) {
    gaps.push('phases.discovery.status not done — finish discovery before PRD or scaffold');
  }
  const constraints = join(root, 'gothamFiles/docs/CONSTRAINTS.md');
  if (!existsSync(constraints) || readFileSync(constraints, 'utf8').trim().length < 40) {
    gaps.push('CONSTRAINTS.md missing or thin — stack undeclared');
  }
  const nfr = join(root, 'gothamFiles/docs/NFR.md');
  if (!existsSync(nfr) || readFileSync(nfr, 'utf8').trim().length < 40) {
    gaps.push('NFR.md missing or thin — performance/security targets unknown');
  }
  const baseline = scanPlatformBaselineGaps(status.text);
  for (const g of baseline.gaps) gaps.push(g);
  for (const g of scanDomainCompletenessGaps(status.text).gaps) gaps.push(g);
  for (const g of scanClarifyCoverageGaps(status.text).gaps) gaps.push(g);
  if (phaseIsDone(status.text, 'prd')) {
    for (const g of scanPrdEdgeCaseGaps(status.text).gaps) gaps.push(g);
  }
  const skills = scanSkillProcurementGaps(status.text);
  for (const g of skills.gaps) gaps.push(g);
  for (const g of scanSdlcEvidenceGaps(status.text)) gaps.push(g);
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  const out = join(dir, 'clarify-gaps.md');
  const lines = [
    `# Clarify gaps — ${new Date().toISOString().slice(0, 10)}`,
    '',
    `Fox found ${gaps.length} gap(s) before PRD / feature_loop:`,
    '',
    ...gaps.map((g, i) => `${i + 1}. ${g}`),
    '',
    gaps.length ? '**Bat-Loop:** resolve before PRD write — Bruce one answer per gap.' : '**Bat-Loop:** clear to proceed.',
  ];
  writeFileSync(out, `${lines.join('\n')}\n`);
  const r = { ok: gaps.length === 0, gaps, path: 'gothamFiles/.gate/clarify-gaps.md' };
  if (jsonOut) console.log(JSON.stringify(r, null, 2));
  else log(r.ok ? 'Fox clarify: clear' : `Fox clarify: ${gaps.length} gap(s) — see clarify-gaps.md`);
  return r;
}

function headlessCmd() {
  const status = readStatus();
  const fid = getArg('feature') ?? status?.feature;
  const config = readAlfredConfig();
  if (!fid) {
    const result = { ok: false, error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const result = runHeadlessPatrolOnce(fid, config);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(result.ok ? `Fox headless iter ${result.state?.iterations}: ${result.state?.next_task}` : `Fox headless: ${result.reason}`);
  return result;
}

function storyShardCmd() {
  const fid = getArg('feature') ?? readStatus()?.feature;
  const taskId = getArg('task') ?? 'T1';
  if (!fid) {
    const result = { ok: false, error: 'pass --feature F2 --task T1' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const path = compileStoryShard(fid, taskId);
  const result = { ok: !!path, path };
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox story shard: ${path ?? 'failed'}`);
  return result;
}

function ideRulesCmd() {
  const path = writeIdeRules();
  const result = { ok: true, path };
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox IDE rules: ${path}`);
  return result;
}

function main() {
  if (!assertKnownFoxFlags()) return;
  const suppliedFeature = getArg('feature');
  if (suppliedFeature && !isValidFeatureId(suppliedFeature)) {
    const result = { ok: false, error: 'invalid feature id — expected F followed by a positive integer' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(`Fox: ${result.error}`);
    process.exitCode = 1;
    return;
  }
  if (flags.has('--orient')) {
    orient();
    return;
  }
  if (flags.has('--context')) {
    context(flags.has('--force'));
    return;
  }
  if (flags.has('--doctor')) {
    const r = doctor(flags.has('--fix'));
    process.exit(r.ok ? 0 : 1);
    return;
  }
  if (flags.has('--verify-evidence')) {
    verifyEvidence();
    return;
  }
  if (flags.has('--spot-verify')) {
    spotVerify();
    return;
  }
  if (flags.has('--smoke')) {
    smoke();
    return;
  }
  if (flags.has('--analyze')) {
    const r = analyzeFeature();
    process.exit(r.verdict === 'FAIL' ? 1 : 0);
    return;
  }
  if (flags.has('--converge')) {
    const r = convergeFeature();
    process.exit(r.verdict === 'PASS' ? 0 : 1);
    return;
  }
  if (flags.has('--graph-check')) {
    const r = graphCheckFeature();
    process.exit(r.verdict === 'FAIL' ? 1 : 0);
    return;
  }
  if (flags.has('--requirements')) {
    const r = requirementsFeature();
    process.exit(r.verdict === 'FAIL' ? 1 : 0);
    return;
  }
  if (flags.has('--design-gate')) {
    const r = designGateFeature();
    process.exit(r.verdict === 'FAIL' ? 1 : 0);
    return;
  }
  if (flags.has('--design-critique')) {
    designCritiqueStamp();
    return;
  }
  if (flags.has('--impeccable-audit')) {
    impeccableAuditStamp();
    return;
  }
  if (flags.has('--design-spot-verify')) {
    designSpotVerifyCmd();
    return;
  }
  if (flags.has('--rendered-quality')) {
    const r = renderedQualityCmd();
    process.exit(r.ok ? 0 : 1);
    return;
  }
  if (flags.has('--robin-payloads')) {
    robinPayloadsCmd();
    return;
  }
  if (flags.has('--rework')) {
    reworkCmd();
    return;
  }
  if (flags.has('--docs-reconciled')) {
    docsReconciledCmd();
    return;
  }
  if (flags.has('--confirm-team')) {
    confirmTeamCmd();
    return;
  }
  if (flags.has('--who')) {
    whoCmd();
    return;
  }
  if (flags.has('--team-status')) {
    teamStatusCmd();
    return;
  }
  if (flags.has('--reserve')) {
    reserveCmd();
    return;
  }
  if (flags.has('--release')) {
    releaseCmd();
    return;
  }
  if (flags.has('--conflict-check')) {
    conflictCheckCmd();
    return;
  }
  if (flags.has('--handoffs')) {
    handoffsCmd();
    return;
  }
  if (flags.has('--dependency-audit')) {
    dependencyAuditCmd();
    return;
  }
  if (flags.has('--secret-scan')) {
    qualityToolCmd(runSecurityHeuristics(), 'secret scan');
    return;
  }
  if (flags.has('--sast')) {
    qualityToolCmd(runSastCheck(), 'SAST');
    return;
  }
  if (flags.has('--license-check')) {
    qualityToolCmd(runLicenseCheck(), 'license check');
    return;
  }
  if (flags.has('--a11y-check') || flags.has('--a11y')) {
    qualityToolCmd(runAccessibilityEvidenceCheck(getArg('feature') ?? readStatus()?.feature), 'accessibility');
    return;
  }
  if (flags.has('--a11y-stamp')) {
    const fid = getArg('feature') ?? readStatus()?.feature;
    const input = getArg('input');
    let supplied = {};
    if (input && existsSync(join(root, input))) {
      try {
        supplied = JSON.parse(readFileSync(join(root, input), 'utf8'));
      } catch {
        supplied = {};
      }
    }
    const result = writeA11yEvidence(fid, {
      runner: getArg('runner') ?? supplied.runner,
      source: getArg('source') ?? supplied.source,
      serious: getArg('serious') ?? supplied.serious ?? 0,
      critical: getArg('critical') ?? supplied.critical ?? 0,
      evidence_hash: getArg('evidence-hash') ?? supplied.evidence_hash ?? null,
    });
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(result.ok ? `Fox a11y evidence: ${result.path}` : result.error);
    if (!result.ok) process.exitCode = 1;
    return;
  }
  if (flags.has('--skip-field')) {
    const fid = getArg('feature') ?? readStatus()?.feature;
    const field = getArg('field');
    const reason = getArg('reason') ?? getArg('summary') ?? '';
    const result = writeSkipArtifact(fid, field, reason);
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(result.ok ? `Fox skip artifact: ${result.path}` : result.error);
    if (!result.ok) process.exitCode = 1;
    return;
  }
  if (flags.has('--perf-check') || flags.has('--perf-regression')) {
    qualityToolCmd(
      runPerformanceRegressionCheck(
        getArg('baseline'),
        getArg('current'),
        Number(getArg('max-regression') ?? 0.1)
      ),
      'performance regression'
    );
    return;
  }
  if (flags.has('--contradiction-scan')) {
    qualityToolCmd(runContradictionScan(getArg('new-declaration') ?? ''), 'contradiction scan');
    return;
  }
  if (flags.has('--skill-versions')) {
    qualityToolCmd(runSkillVersionCheck(), 'skill versions');
    return;
  }
  if (flags.has('--tasks')) {
    tasksCmd();
    return;
  }
  if (flags.has('--feature-commit')) {
    featureCommitCmd();
    return;
  }
  if (flags.has('--demo-approve')) {
    const r = demoApproveCmd();
    if (!r.ok) process.exitCode = 1;
    return;
  }
  if (flags.has('--fix-approve')) {
    fixApproveCmd();
    return;
  }
  if (flags.has('--fix-commit')) {
    fixCommitCmd();
    return;
  }
  if (flags.has('--fix-pending')) {
    fixPendingCmd();
    return;
  }
  if (flags.has('--wave')) {
    waveCmd();
    return;
  }
  if (flags.has('--wave-barrier')) {
    waveBarrierCmd();
    return;
  }
  if (flags.has('--robin-barrier')) {
    robinBarrierCmd();
    return;
  }
  if (flags.has('--discover-standards')) {
    discoverStandardsCmd();
    return;
  }
  if (flags.has('--demo-pack')) {
    demoPackCmd();
    return;
  }
  if (flags.has('--change-init')) {
    changeInitCmd();
    return;
  }
  if (flags.has('--change-archive')) {
    changeArchiveCmd();
    return;
  }
  if (flags.has('--cr-init')) {
    const r = crInitCmd();
    if (!r.ok) process.exitCode = 1;
    return;
  }
  if (flags.has('--cr-approve')) {
    const r = crApproveCmd();
    if (!r.ok) process.exitCode = 1;
    return;
  }
  if (flags.has('--cr-archive')) {
    const r = crArchiveCmd();
    if (!r.ok) process.exitCode = 1;
    return;
  }
  if (flags.has('--client-accept')) {
    const r = clientAcceptCmd();
    if (!r.ok) process.exitCode = 1;
    return;
  }
  if (flags.has('--worktree-merge')) {
    const r = worktreeMergeCmd();
    if (!r.ok) process.exitCode = 1;
    return;
  }
  if (flags.has('--workflow-override')) {
    workflowOverrideCmd();
    return;
  }
  if (flags.has('--lean-manifest')) {
    const status = readStatus();
    const orient = status ? buildOrientation(status) : null;
    const ctxProfile = getArg('profile') ?? orient?.context_profile ?? 'standard';
    const path = buildLeanManifest(ctxProfile);
    if (jsonOut) console.log(JSON.stringify({ path, context_profile: ctxProfile }, null, 2));
    else log(`Fox lean manifest: ${path} (profile ${ctxProfile})`);
    return;
  }
  if (flags.has('--context-audit')) {
    const r = runContextAudit({ force: flags.has('--force') });
    if (jsonOut) console.log(JSON.stringify(r, null, 2));
    else {
      log(`Fox context audit: ${r.findings.length} finding(s), audit_due=${r.audit_due}`);
      for (const f of r.findings.slice(0, 5)) log(`  [${f.severity}] ${f.layer}: ${f.message}`);
      for (const rec of r.recommendations.slice(0, 3)) log(`  → ${rec}`);
    }
    return;
  }
  if (flags.has('--stamp-context7')) {
    const pkgs = getArg('packages')?.split(',').filter(Boolean) ?? [];
    const libraryIds = (getArg('library-ids') ?? getArg('library_ids') ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const queryHash = getArg('query-hash') ?? getArg('query_hash') ?? '';
    const stamped = stampContext7Resolved(pkgs, { library_ids: libraryIds, query_hash: queryHash });
    if (!stamped.ok) {
      if (jsonOut) console.log(JSON.stringify(stamped, null, 2));
      else log(stamped.error);
      process.exitCode = 1;
      return;
    }
    if (jsonOut) console.log(JSON.stringify(stamped, null, 2));
    else log(`Fox Context7 stamp: ${libraryIds.length} librar${libraryIds.length === 1 ? 'y' : 'ies'}`);
    return;
  }
  if (flags.has('--environment-scan')) {
    const status = readStatus();
    const plan = inferEnvironmentProcurementPlan(status?.text ?? '');
    const gaps = scanEnvironmentProcurementGaps(status?.text ?? '');
    const manifestSync = syncEnvironmentManifestDetection(plan);
    const payload = {
      mcp_servers: detectWorkspaceMcps(),
      mcp_detected: plan.mcp_detected,
      plugins_detected: plan.plugins_detected ?? {},
      installed_cursor_plugins: plan.installed_cursor_plugins ?? [],
      cursor_agents: plan.cursor_agents ?? [],
      cursor_commands: plan.cursor_commands ?? [],
      manifest_sync: manifestSync,
      ready: plan.ready,
      items: plan.items,
      gaps: gaps.gaps,
    };
    if (jsonOut) console.log(JSON.stringify(payload, null, 2));
    else {
      log(`Fox environment scan: ${payload.mcp_servers.length} MCP folder(s)`);
      if (gaps.gaps.length) log(`Gaps: ${gaps.gaps.join('; ')}`);
    }
    return;
  }
  if (flags.has('--cbm-scan')) {
    const status = readStatus();
    const payload = scanCbm(root, { statusText: status?.text ?? '' });
    if (jsonOut) console.log(JSON.stringify(payload, null, 2));
    else {
      log(
        `Fox CBM: offer=${payload.offer.offer} reason=${payload.offer.reason} ready=${payload.state.ready} binary_missing_local=${payload.state.binary_missing_local}`
      );
    }
    return;
  }
  if (flags.has('--cbm-install')) {
    (async () => {
      const result = await installCbm(root, { force: flags.has('--force') });
      if (result.ok) {
        setAlfredConfigKey('codebase_memory_enabled', true);
        setAlfredConfigKey('codebase_memory_skipped', false);
        const skillRoot = join(root, '.cursor/skills/alfred');
        const vendorRoot = join(skillRoot, 'vendor');
        if (existsSync(skillRoot)) {
          installAlfredRules({ root, vendorRoot, skillRoot, prune: true });
        }
      }
      // Never mutate alfred.toml on failure — team policy stays intact; Bruce retries or uses custom.user.toml.
      if (jsonOut) console.log(JSON.stringify(result, null, 2));
      else if (result.ok) {
        log(`Fox CBM: ${result.message}`);
        if (result.team_note) log(`  ${result.team_note}`);
        if (result.commit_hint?.length) log(`  Commit: ${result.commit_hint.join(', ')} (not .cursor/bin/)`);
      } else {
        log(`Fox CBM: ${result.error} — ${result.message}`);
        if (result.retry) log(`  Retry: ${result.retry}`);
        if (result.team_note) log(`  ${result.team_note}`);
      }
      process.exit(result.ok ? 0 : 1);
    })();
    return;
  }
  if (flags.has('--ram-safe-restore')) {
    const result = restoreRamSafeConfig();
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else if (result.ok) {
      log('Fox RAM profile: restored from backup');
      for (const change of result.restored ?? []) log(`  ${change.file} · ${change.key}: ${change.from} → ${change.to}`);
      if (result.orient?.action === 'cleared') log('  Orient cache cleared — run --orient or say Alfred ready');
    } else {
      log(`Fox RAM restore: ${result.message ?? result.error}`);
    }
    process.exit(result.ok ? 0 : 1);
    return;
  }
  if (flags.has('--ram-safe')) {
    const result = flags.has('--check') ? inspectRamSafeConfig() : applyRamSafeConfig();
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else if (flags.has('--check')) {
      log(`Fox RAM profile: ${result.ok ? 'safe' : 'hanging risk'}`);
      for (const issue of result.issues ?? []) log(`  ${issue}`);
      for (const override of result.override_sources ?? []) {
        log(`  ${override.file}: ${override.key}=${override.from} (want ${override.to})`);
      }
      if (!result.ok) log(`  Apply: ${result.apply}  ·  or say: system is hanging`);
    } else {
      log(`Fox RAM profile: ${result.ok ? 'applied' : 'still at risk'}`);
      for (const change of result.changed ?? []) log(`  ${change.file} · ${change.key}: ${change.from} → ${change.to}`);
      if (!(result.changed ?? []).length) log('  already RAM-safe');
      if (result.blocking_files?.length) {
        for (const file of result.blocking_files) log(`  Still at risk — inspect ${file}`);
      }
      if (result.orient?.action === 'cleared') log('  Orient cache cleared — run --orient or say Alfred ready');
      log('  Explicit gate keys unchanged (coverage/smoke/converge/fox_lock).');
      if ((result.changed ?? []).length) log(`  Restore prior: ${result.restore ?? 'node scripts/alfred-fox.mjs --ram-safe-restore'}`);
    }
    process.exit(result.ok ? 0 : 1);
    return;
  }
  if (flags.has('--map')) {
    mapCmd();
    return;
  }
  if (flags.has('--reconcile')) {
    reconcileCmd();
    return;
  }
  if (flags.has('--tasks-export')) {
    tasksExportCmd();
    return;
  }
  if (flags.has('--mr-body')) {
    mrBodyCmd();
    return;
  }
  if (flags.has('--release-tag')) {
    releaseTagCmd();
    return;
  }
  if (flags.has('--headless')) {
    headlessCmd();
    return;
  }
  if (flags.has('--stuck')) {
    stuckCmd();
    return;
  }
  if (flags.has('--clarify')) {
    clarifyCmd();
    return;
  }
  if (flags.has('--research')) {
    const status = readStatus();
    const bundle = writeKickoffResearchBundle(status?.text ?? '');
    if (jsonOut) console.log(JSON.stringify(bundle, null, 2));
    else log(`Fox research: ${bundle.path} · lanes ${bundle.payloads.map((p) => p.lane).join(', ')}`);
    return;
  }
  if (flags.has('--plan-check')) {
    const status = readStatus();
    const fid = getArg('feature') ?? status?.feature;
    if (!fid) {
      if (jsonOut) console.log(JSON.stringify({ ok: false, issues: ['pass --feature F2'] }));
      else log('Fox plan-check: need --feature F2');
      process.exit(1);
    }
    const planCheck = runPlanCheck(fid);
    writeGateArtifact('plan-check', fid, planCheck);
    if (jsonOut) console.log(JSON.stringify({ feature: fid, ...planCheck }, null, 2));
    else if (planCheck.ok) log(`Fox plan-check: ${fid} PASS — ${planCheck.covered}/${planCheck.total} ACs tasked`);
    else log(`Fox plan-check: ${fid} FAIL — missing ${planCheck.missing.join(', ')}`);
    process.exit(planCheck.ok ? 0 : 1);
  }
  if (flags.has('--ac-test-check')) {
    acTestCheckCmd();
    return;
  }
  if (flags.has('--contract-check')) {
    contractCheckCmd();
    return;
  }
  if (flags.has('--development-gate') || flags.has('--dev-gate')) {
    const status = readStatus();
    const fid = getArg('feature') ?? status?.feature;
    if (!fid) {
      if (jsonOut) console.log(JSON.stringify({ ok: false, issues: ['pass --feature F2'] }));
      else log('Fox development-gate: need --feature F2');
      process.exit(1);
    }
    const result = runDevelopmentCompletionGate(fid, status?.text ?? '');
    writeGateArtifact('development', fid, result);
    if (jsonOut) console.log(JSON.stringify({ feature: fid, ...result }, null, 2));
    else log(`Fox development-gate ${fid}: ${result.verdict}`);
    process.exit(result.verdict === 'PASS' ? 0 : 1);
  }
  if (flags.has('--story-shard')) {
    storyShardCmd();
    return;
  }
  if (flags.has('--ide-rules')) {
    ideRulesCmd();
    return;
  }
  if (flags.has('--context-bytes')) {
    contextBytesCmd();
    return;
  }
  orient();
}

main();
