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
 *   node scripts/alfred-fox.mjs --requirements [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --design-gate [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --design-critique --feature F2 [--verdict PASS] --summary "..."
 *   node scripts/alfred-fox.mjs --impeccable-audit --feature F2 [--verdict PASS] --summary "..."
 *   node scripts/alfred-fox.mjs --rendered-quality --feature F2 --input path/to/evidence.json [--json]
 *   node scripts/alfred-fox.mjs --robin-payloads [--json]
 *   node scripts/alfred-fox.mjs --rework --feature F2 --sub-step 4 --reason "demo rejected"
 *   node scripts/alfred-fox.mjs --tasks [--feature F2] [--pass T1] [--json]
 *   node scripts/alfred-fox.mjs --wave [--feature F2] [--sub-step 3] [--json]
 *   node scripts/alfred-fox.mjs --discover-standards [--force] [--json]
 *   node scripts/alfred-fox.mjs --change-init [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --change-archive [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --worktree-merge --robin dick --feature F2 [--deliverable path] [--json]
 *   node scripts/alfred-fox.mjs --map [--force] [--json]
 *   node scripts/alfred-fox.mjs --reconcile [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --tasks-export [--feature F2] [--provider gitlab|github] [--json]
 *   node scripts/alfred-fox.mjs --headless [--feature F2] [--once] [--json]
 *   node scripts/alfred-fox.mjs --stuck [--json]
 *   node scripts/alfred-fox.mjs --clarify [--json]
 *   node scripts/alfred-fox.mjs --research [--json]
 *   node scripts/alfred-fox.mjs --plan-check [--feature F2] [--json]
 *   node scripts/alfred-fox.mjs --story-shard --feature F2 --task T1 [--json]
 *   node scripts/alfred-fox.mjs --ide-rules [--json]
 *   node scripts/alfred-fox.mjs --environment-scan [--json]
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';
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
  runRequirementsCheck,
  runDesignGate,
  writeDesignCritique,
  writeImpeccableAudit,
  writeRenderedQualityEvidence,
  writeGateArtifact,
  hasSourceCode,
  orientationCacheValid,
  spotVerifyEvidence,
  buildRobinPayloads,
  writeReworkCheckpoint,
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
  mergeRobinWorktree,
  buildLeanManifest,
  stampContext7Resolved,
  mapCodebase,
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
  recordContextBytes,
  resetSessionContextBytes,
  readSessionState,
  computeContextSignal,
  scanPlatformBaselineGaps,
  scanSkillProcurementGaps,
  scanEnvironmentProcurementGaps,
  inferEnvironmentProcurementPlan,
  detectWorkspaceMcps,
  computeCodeFingerprint,
  hashEvidenceArtifacts,
  writeKickoffResearchBundle,
  tasksCoverAcceptanceCriteria,
} from './alfred-lib.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const getArg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
};

const jsonOut = flags.has('--json');
const quiet = flags.has('--quiet');

function log(...a) {
  if (!quiet && !jsonOut) console.log(...a);
}

function runNextQuiet() {
  spawnSync(process.execPath, ['scripts/alfred-next.mjs', '--quiet'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 20000,
  });
}

function orient() {
  if (!flags.has('--recompute')) {
    const cached = orientationCacheValid();
    if (cached) {
      cached.fox_tasks = ['orient-cached'];
      if (jsonOut) console.log(JSON.stringify(cached, null, 2));
      else if (!quiet) log('Fox orient — Bat-computer snapshot (cached, yaml unchanged)');
      return cached;
    }
  }

  runNextQuiet();
  const status = readStatus();
  const orientPayload = buildOrientation(status);
  orientPayload.fox_tasks = ['orient', 'alfred-next'];
  writeOrientation(orientPayload);
  if (jsonOut) console.log(JSON.stringify(orientPayload, null, 2));
  else if (!quiet) {
    log('Fox orient — Bat-computer online');
    log(`  ${orientPayload.phase ?? 'new'} · ${orientPayload.track} · gate ${orientPayload.gate_verdict}`);
    log(`  next: ${orientPayload.next}`);
    if (orientPayload.bruce_action === 'approve') log('  awaiting: Master Bruce — I approve');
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
    if (orientPayload.new_chat_required) log('  fresh patrol: start new chat — @preflight.json only');
    if (orientPayload.auto_proceed) log('  Bat-Loop: Alfred proceeds next sub-step while gates PASS');
    if (orientPayload.stuck) log(`  STUCK: ${(orientPayload.stuck_causes ?? []).join('; ')}`);
    if (orientPayload.context_quality === 'POOR') log('  context POOR — heavy sub-step blocked');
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

  let fixActions = [];
  if (fix && checks.some((c) => !c.ok && ['ponytail', 'scripts'].includes(c.id))) {
    const r = spawnSync(process.execPath, ['.cursor/skills/alfred/install.mjs', '--install'], {
      cwd: root,
      encoding: 'utf8',
    });
    fixActions.push({ install: r.status === 0 ? 'ok' : 'fail' });
  }

  const ok = checks.every((c) => c.ok || c.id === 'status');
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
  writeVerifyEvidence({
    claim,
    exit: exitCode,
    summary,
    source,
    feature,
    tdd_red_green: flags.has('--tdd'),
  });
  const result = { recorded: true, claim, exit: exitCode, summary, source, feature };
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox evidence logged: ${claim} exit ${exitCode} — ${summary}`);
  return result;
}

function spotVerify() {
  const result = spotVerifyEvidence();
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(result.message);
  if (!result.ok && result.claim) process.exitCode = 1;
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
    agent: 'Use browser MCP: snapshot PRD critical paths, save screenshots here',
    paths: [`gothamFiles/.gate/demo-${fid}/`],
    status: supplied.status ?? 'pending',
    ac_paths: supplied.ac_paths ?? [],
    screenshots: supplied.screenshots ?? [],
    screenshot_artifacts: hashEvidenceArtifacts(supplied.screenshots ?? []),
    source: supplied.source ?? (input ? input : 'pending'),
  };
  const prd = join(root, 'gothamFiles/docs/features');
  writeFileSync(join(dir, 'smoke-checklist.json'), JSON.stringify(checklist, null, 2));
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
  const spot = spotVerifyEvidence();
  if (!spot.ok && spot.claim) {
    const result = {
      verdict: 'FAIL',
      items: [{ level: 'fail', message: spot.message }],
      scope: 'converge',
      feature: fid,
    };
    writeGateArtifact('converge', fid, result);
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    else log(`Fox converge ${fid}: FAIL — ${spot.message}`);
    return result;
  }
  const result = runFeatureConverge(fid, status.text);
  writeGateArtifact('converge', fid, result);
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox converge ${fid}: ${result.verdict}${result.complete ? ' · complete' : ''}`);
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

function designCritiqueStamp() {
  const fid = getArg('feature') ?? readStatus()?.feature;
  if (!fid) {
    const result = { verdict: 'FAIL', error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const verdict = getArg('verdict') ?? 'PASS';
  const summary = getArg('summary') ?? '';
  const payload = writeDesignCritique(fid, verdict, summary);
  if (jsonOut) console.log(JSON.stringify(payload, null, 2));
  else log(`Fox design critique: ${fid} ${verdict}`);
  return payload;
}

function impeccableAuditStamp() {
  const fid = getArg('feature') ?? readStatus()?.feature;
  if (!fid) {
    const result = { verdict: 'FAIL', error: 'pass --feature F2' };
    if (jsonOut) console.log(JSON.stringify(result, null, 2));
    return result;
  }
  const verdict = getArg('verdict') ?? 'PASS';
  const summary = getArg('summary') ?? '';
  const payload = writeImpeccableAudit(fid, verdict, summary);
  if (jsonOut) console.log(JSON.stringify(payload, null, 2));
  else log(`Fox impeccable audit: ${fid} ${verdict}`);
  return payload;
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
  writeFileSync(outPath, JSON.stringify(payload, null, 2));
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
  const payload = writeReworkCheckpoint(fid, subStep, reason);
  if (jsonOut) console.log(JSON.stringify(payload, null, 2));
  else log(`Fox rework checkpoint: ${fid} resumes at sub-step ${subStep}`);
  return payload;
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
  if (passId) {
    const before = readFeatureTasks(fid);
    taskTitle = before?.tasks?.find((t) => t.id === passId)?.title ?? passId;
    markFeatureTaskPass(fid, passId);
  }
  const sync = syncFeatureTasksFromExecution(fid);
  const gate = runFeatureTasksGate(fid);
  let commit = null;
  if (passId) {
    const config = readAlfredConfig();
    const track = status?.text?.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
    const subStep = status?.text && fid ? nextFeatureSubStep(status.text, fid).step : null;
    commit = runAutoCommitForTask({
      feature: fid,
      taskId: passId,
      subStep,
      track,
      taskTitle,
      config,
    });
  }
  const result = { sync, gate, tasks: readFeatureTasks(fid), commit };
  // ponytail: not 'tasks' — that path is F1-tasks.json (task list ownership)
  writeGateArtifact('tasks-gate', fid, { verdict: gate.ok ? 'PASS' : 'FAIL', ...gate, commit });
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else {
    log(`Fox tasks ${fid}: ${gate.done}/${gate.total} complete`);
    if (commit?.ok) log(`  commit: ${commit.header} (${commit.sha})`);
    else if (commit && passId) log(`  commit skipped: ${commit.reason}`);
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
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else log(`Fox worktree merge: ${result.ok ? result.merged : result.reason}`);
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
  const skills = scanSkillProcurementGaps(status.text);
  for (const g of skills.gaps) gaps.push(g);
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
  if (flags.has('--tasks')) {
    tasksCmd();
    return;
  }
  if (flags.has('--wave')) {
    waveCmd();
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
  if (flags.has('--worktree-merge')) {
    worktreeMergeCmd();
    return;
  }
  if (flags.has('--lean-manifest')) {
    const path = buildLeanManifest();
    if (jsonOut) console.log(JSON.stringify({ path }, null, 2));
    else log(`Fox lean manifest: ${path}`);
    return;
  }
  if (flags.has('--stamp-context7')) {
    const pkgs = getArg('packages')?.split(',') ?? [];
    stampContext7Resolved(pkgs);
    if (jsonOut) console.log(JSON.stringify({ stamped: pkgs }, null, 2));
    else log(`Fox Context7 stamp: ${pkgs.length ? pkgs.join(', ') : 'ok'}`);
    return;
  }
  if (flags.has('--environment-scan')) {
    const status = readStatus();
    const plan = inferEnvironmentProcurementPlan(status?.text ?? '');
    const gaps = scanEnvironmentProcurementGaps(status?.text ?? '');
    const payload = {
      mcp_servers: detectWorkspaceMcps(),
      mcp_detected: plan.mcp_detected,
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
    const plan = tasksCoverAcceptanceCriteria(fid);
    if (jsonOut) console.log(JSON.stringify({ feature: fid, ...plan }, null, 2));
    else if (plan.ok) log(`Fox plan-check: ${fid} PASS — ${plan.covered}/${plan.total} ACs tasked`);
    else log(`Fox plan-check: ${fid} FAIL — missing ${plan.missing.join(', ')}`);
    process.exit(plan.ok ? 0 : 1);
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
