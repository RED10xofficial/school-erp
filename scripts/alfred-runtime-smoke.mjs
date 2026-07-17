#!/usr/bin/env node
/**
 * Deterministic runtime smoke tests — no model or network required.
 */
import { mkdirSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import {
  acquirePatrolLock,
  appendTelemetry,
  approvalPolicyDecision,
  classifyFeatureRisk,
  createPatrolState,
  decidePatrolAction,
  readTelemetry,
  recordPatrolUsage,
  releasePatrolLock,
  savePatrolState,
  loadPatrolState,
  summarizeTelemetry,
  updateProgress,
} from './alfred-runtime.mjs';
import {
  diagnoseFailureLayer,
  distillSkillShard,
  needsObservabilityStep,
  skillProcurementExpressEligible,
  tasksCoverAcceptanceCriteria,
} from './alfred-lib.mjs';
import { mkdirSync as mkdirSyncFs, writeFileSync as writeFileSyncFs, rmSync as rmSyncFs } from 'fs';
import { join as pathJoin } from 'path';

const project = join(tmpdir(), `alfred-runtime-smoke-${Date.now()}`);
mkdirSync(project, { recursive: true });
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    const value = fn();
    if (value === false) throw new Error('returned false');
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  FAIL  ${name} — ${error.message}`);
  }
}

function assert(value, message) {
  if (!value) throw new Error(message);
}

test('state persists atomically', () => {
  const state = createPatrolState({
    feature: 'F2',
    maxIterations: 4,
    runId: 'patrol-smoke',
    benchmarkScenario: 'greenfield-web',
  });
  savePatrolState(project, state);
  const loaded = loadPatrolState(project);
  assert(loaded.run_id === 'patrol-smoke', 'run id mismatch');
  assert(loaded.max_iterations === 4, 'iteration cap mismatch');
  assert(loaded.benchmark_scenario === 'greenfield-web', 'benchmark scenario mismatch');
});

test('runtime lock is exclusive', () => {
  const first = acquirePatrolLock(project);
  const second = acquirePatrolLock(project);
  assert(first.ok, 'first lock failed');
  assert(!second.ok, 'second lock should fail');
  releasePatrolLock(project);
});

test('stale runtime lock is recovered', () => {
  const lockPath = join(project, 'gothamFiles', '.gate', 'patrol-runtime.lock');
  mkdirSync(join(project, 'gothamFiles', '.gate'), { recursive: true });
  writeFileSync(lockPath, `${JSON.stringify({ pid: 99999999, at: '2000-01-01T00:00:00.000Z' })}\n`);
  const recovered = acquirePatrolLock(project);
  assert(recovered.ok, 'stale lock was not replaced');
  releasePatrolLock(project);
});

test('Bruce approval remains default', () => {
  const decision = approvalPolicyDecision({
    risk: 'low',
    config: {},
    evidence: { gate_pass: true, verify_fresh: true, converge_pass: true, tasks_pass: true },
  });
  assert(decision.action === 'ask_bruce', 'default behavior changed');
});

test('risk policy auto-approves only complete low-risk evidence', () => {
  const config = { approval_policy: 'risk', machine_approval: 'true' };
  const evidence = { gate_pass: true, verify_fresh: true, converge_pass: true, tasks_pass: true };
  assert(approvalPolicyDecision({ risk: 'low', config, evidence }).action === 'machine_approve', 'low risk blocked');
  assert(approvalPolicyDecision({ risk: 'high', config, evidence }).action === 'ask_bruce', 'high risk auto-approved');
  assert(
    approvalPolicyDecision({ risk: 'low', config, evidence: { ...evidence, verify_fresh: false } }).action ===
      'ask_bruce',
    'missing evidence auto-approved'
  );
});

test('risk classifier is conservative', () => {
  assert(classifyFeatureRisk(null, 'simple copy change') === 'medium', 'missing risk became low');
  assert(classifyFeatureRisk('low', 'add OAuth session refresh') === 'high', 'auth stayed low');
  assert(classifyFeatureRisk('low', 'copy-only heading update') === 'low', 'explicit safe change was raised');
});

test('token budget hard-stops patrol', () => {
  const state = createPatrolState({ maxIterations: 20 });
  recordPatrolUsage(state, { input_tokens: 700, output_tokens: 400 });
  const decision = decidePatrolAction(
    { gate_verdict: 'PASS', next: 'continue' },
    state,
    { patrol_max_tokens: '1000' }
  );
  assert(decision.action === 'stop' && decision.reason === 'token budget reached', 'budget did not stop');
});

test('cost and iteration budgets hard-stop patrol', () => {
  const costState = createPatrolState({ maxIterations: 20 });
  costState.usage.cost_usd = 1.25;
  assert(
    decidePatrolAction({ next: 'continue' }, costState, { patrol_max_cost_usd: '1' }).reason ===
      'cost budget reached',
    'cost budget did not stop'
  );
  const iterationState = createPatrolState({ maxIterations: 2 });
  iterationState.iteration = 2;
  assert(
    decidePatrolAction({ next: 'continue' }, iterationState, {}).reason === 'max iterations reached',
    'iteration budget did not stop'
  );
});

test('gate failure repairs while demo and Bruce blocks stop', () => {
  const state = createPatrolState();
  assert(
    decidePatrolAction({ gate_verdict: 'FAIL' }, state, {}).action === 'execute',
    'gate failure did not dispatch repair'
  );
  assert(
    decidePatrolAction({ sub_step: '5' }, state, {}).action === 'review',
    'demo boundary did not await review'
  );
  assert(
    decidePatrolAction({ bruce_action: 'block' }, state, {}).action === 'stop',
    'Bruce block did not stop patrol'
  );
});

test('code review patrol has a hard cycle cap', () => {
  const state = createPatrolState();
  state.review_cycles = 3;
  const decision = decidePatrolAction(
    { sub_step: '4.5', next: 'continue' },
    state,
    { patrol_max_review_cycles: '3' }
  );
  assert(decision.action === 'stop' && /review exceeded 3/.test(decision.reason), 'review cycle cap did not stop');
});

test('missing telemetry blocks strict patrol', () => {
  const state = createPatrolState();
  recordPatrolUsage(state, {});
  const decision = decidePatrolAction(
    { gate_verdict: 'PASS', next: 'continue' },
    state,
    { telemetry_required: 'true' }
  );
  assert(decision.action === 'stop', 'unmeasured run continued');
});

test('three unchanged orientations trigger STUCK', () => {
  const state = createPatrolState();
  updateProgress(state, 'same', 'same');
  updateProgress(state, 'same', 'same');
  updateProgress(state, 'same', 'same');
  assert(state.status === 'blocked', 'no-progress breaker did not fire');
});

test('telemetry aggregates by phase', () => {
  appendTelemetry(project, {
    type: 'agent_run',
    phase: 'feature_loop',
    usage: { input_tokens: 100, output_tokens: 50, cost_usd: 0.01 },
  });
  appendTelemetry(project, {
    type: 'agent_run',
    phase: 'feature_loop',
    usage: { input_tokens: 80, output_tokens: 20, cost_usd: 0.02 },
  });
  const report = summarizeTelemetry(readTelemetry(project));
  assert(report.totals.total_tokens === 250, `expected 250 tokens, got ${report.totals.total_tokens}`);
  assert(report.by_phase.feature_loop.runs === 2, 'phase run count mismatch');
});

test('failure layer triage classifies intent vs spec vs code', () => {
  assert(
    diagnoseFailureLayer({ openQuestionsCount: 1, phase: 'feature_loop', subStep: '3' }) === 'intent',
    'open questions should be intent'
  );
  assert(
    diagnoseFailureLayer({
      gateIssues: [{ message: 'OpenAPI path missing /v1/' }],
      phase: 'feature_loop',
      subStep: '3',
    }) === 'spec',
    'OpenAPI failure should be spec'
  );
  assert(
    diagnoseFailureLayer({
      causes: ['lint exit 1'],
      phase: 'feature_loop',
      subStep: '4',
    }) === 'code',
    'lint failure should be code'
  );
  assert(
    diagnoseFailureLayer({ intentDebt: true, phase: 'feature_loop', subStep: '4' }) === 'intent',
    'intent debt should be intent'
  );
});

test('lean distill keeps butler identity signal', () => {
  const distilled = distillSkillShard(
    'voice-economy.md',
    '# Voice\n\n## Identity (non-negotiable)\n\nYou are Alfred Pennyworth.\n\n## Long essay\n\nPadding '.repeat(80),
    800
  );
  assert(/Alfred Pennyworth|Identity/i.test(distilled), 'identity lost in distill');
  assert(distilled.length < 2000, 'distill not compact');
});

test('lite express skips observability by default', () => {
  assert(
    needsObservabilityStep('project:\n  track: gotham-lite\n', { skip_observability_lite: 'true' }) === false,
    'lite should skip obs'
  );
  assert(
    needsObservabilityStep('project:\n  track: oracle\n', { skip_observability_lite: 'true' }) === true,
    'oracle keeps obs'
  );
  assert(
    skillProcurementExpressEligible('project:\n  track: gotham-lite\n', {
      skill_procurement_express: 'true',
    }) === true,
    'lite express eligible'
  );
});

test('plan-check requires AC coverage in tasks', () => {
  // PRDs live under gothamFiles/docs/features/ (findPrdPath)
  const features = pathJoin(process.cwd(), 'gothamFiles', 'docs', 'features');
  const gate = pathJoin(process.cwd(), 'gothamFiles', '.gate');
  mkdirSyncFs(features, { recursive: true });
  mkdirSyncFs(gate, { recursive: true });
  const prd = pathJoin(features, 'F99-prd.md');
  const tasks = pathJoin(gate, 'F99-tasks.json');
  writeFileSyncFs(prd, `# F99\n\n## Acceptance Criteria\n\n1. User can login\n2. User can logout\n`);
  writeFileSyncFs(
    tasks,
    JSON.stringify({
      feature: 'F99',
      tasks: [{ id: 'T1', title: 'AC 1: User can login', passes: false, ac: '1' }],
    })
  );
  try {
    const partial = tasksCoverAcceptanceCriteria('F99');
    assert(partial.ok === false && partial.uncovered.includes('2'), 'should flag missing AC-2');
    writeFileSyncFs(
      tasks,
      JSON.stringify({
        feature: 'F99',
        tasks: [
          { id: 'T1', title: 'AC 1: User can login', passes: false, ac: '1' },
          { id: 'T2', title: 'AC 2: User can logout', passes: false, ac: '2' },
        ],
      })
    );
    assert(tasksCoverAcceptanceCriteria('F99').ok === true, 'full AC coverage should pass');
  } finally {
    try {
      rmSyncFs(prd, { force: true });
      rmSyncFs(tasks, { force: true });
    } catch {
      /* cleanup best-effort */
    }
  }
});

rmSync(project, { recursive: true, force: true });
console.log('');
console.log(`Runtime smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
