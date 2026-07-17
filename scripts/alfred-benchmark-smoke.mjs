#!/usr/bin/env node
/**
 * Benchmark integrity smoke tests — no model or network required.
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { createHash } from 'crypto';
import { join } from 'path';
import { tmpdir } from 'os';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const repoRoot = join(fileURLToPath(import.meta.url), '..', '..');
const project = join(tmpdir(), `alfred-benchmark-smoke-${Date.now()}`);
const gate = join(project, 'gothamFiles', '.gate');
const runsDir = join(gate, 'benchmark-runs');
const evidenceDir = join(gate, 'benchmark-evidence');
const templateDir = join(project, 'skills', '.cursor', 'skills', 'alfred', 'templates');
for (const dir of [join(project, 'scripts'), runsDir, evidenceDir, templateDir]) {
  mkdirSync(dir, { recursive: true });
}
for (const name of ['alfred-benchmark.mjs', 'alfred-runtime.mjs', 'alfred-lib.mjs', 'alfred-core.mjs', 'package.json']) {
  copyFileSync(join(repoRoot, 'scripts', name), join(project, 'scripts', name));
}
copyFileSync(
  join(repoRoot, 'skills', '.cursor', 'skills', 'alfred', 'templates', 'benchmark-scenarios.json'),
  join(templateDir, 'benchmark-scenarios.json')
);
const scenarioSpec = JSON.parse(readFileSync(join(templateDir, 'benchmark-scenarios.json'), 'utf8'));
const baseline = {
  schema: 1,
  locked: true,
  baseline_id: 'smoke-baseline',
  model: 'fixed-model',
  model_version: '1',
  runtime: 'fixed-runtime',
  prompt_sha256: 'a'.repeat(64),
  config_sha256: 'b'.repeat(64),
  scenarios: Object.fromEntries(
    scenarioSpec.scenarios.map((scenario) => [
      scenario.id,
      { runs: 3, accepted_acs: 30, total_tokens: 3000 },
    ])
  ),
};
const baselinePath = join(gate, 'benchmark-baseline.json');
writeJson(baselinePath, baseline);
const baselineHash = hashFile(baselinePath);

for (const scenario of scenarioSpec.scenarios) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const runId = `${scenario.id}-${attempt}`;
    const rawPath = join(gate, `${runId}-raw.json`);
    writeJson(rawPath, { run_id: runId, checks: ['gate', 'a11y', 'traceability'] });
    const evaluation = {
      scenario: scenario.id,
      archetype: scenario.archetype,
      evaluator: 'benchmark-smoke-evaluator',
      evaluator_version: '1',
      critical_defects_seeded: scenario.seeded_defects.length,
      false_passes: 0,
      acceptance_criteria_total: 10,
      acceptance_criteria_covered: 10,
      crash_resume_ok: true,
      accessibility_serious_critical: 0,
      accepted_acs: 10,
      raw_artifacts: [`gothamFiles/.gate/${runId}-raw.json`],
    };
    const snapshotPath = join(evidenceDir, `${runId}.json`);
    writeJson(snapshotPath, {
      schema: 1,
      run_id: runId,
      source: `gothamFiles/.gate/${runId}-evaluation.json`,
      source_sha256: hashText(JSON.stringify(evaluation)),
      raw_artifacts: [{ path: evaluation.raw_artifacts[0], sha256: hashFile(rawPath) }],
      evidence: evaluation,
    });
    writeJson(join(runsDir, `${runId}.json`), {
      run_id: runId,
      benchmark_scenario: scenario.id,
      reached_review_boundary: true,
      clarifications: 0,
      usage: { total_tokens: 700, measured_runs: 1 },
      evaluation: {
        ...evaluation,
        evidence_snapshot: `gothamFiles/.gate/benchmark-evidence/${runId}.json`,
        evidence_sha256: hashFile(snapshotPath),
        baseline_sha256: baselineHash,
        evaluated_at: new Date().toISOString(),
      },
    });
  }
}

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    if (!fn()) throw new Error('assertion failed');
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  FAIL  ${name} — ${error.message}`);
  }
}

function report() {
  const result = benchmark(['--json']);
  return { status: result.status, data: JSON.parse(result.stdout) };
}

function benchmark(extra) {
  return spawnSync(process.execPath, ['scripts/alfred-benchmark.mjs', ...extra], {
    cwd: project,
    encoding: 'utf8',
    timeout: 30000,
  });
}

test('complete canonical evidence passes', () => {
  const result = report();
  return result.status === 0 && result.data.verdict === 'PASS';
});

test('unevaluated attempt blocks cherry-picking', () => {
  const path = join(runsDir, `${scenarioSpec.scenarios[0].id}-1.json`);
  const run = JSON.parse(readFileSync(path, 'utf8'));
  const evaluation = run.evaluation;
  delete run.evaluation;
  writeJson(path, run);
  const result = report();
  run.evaluation = evaluation;
  writeJson(path, run);
  return result.status === 1 && result.data.checks.some((check) => check.name === 'all attempts evaluated' && !check.ok);
});

test('annotation snapshots evidence once and is immutable', () => {
  const scenario = scenarioSpec.scenarios[0];
  const runId = 'annotation-test';
  const raw = `gothamFiles/.gate/${runId}-raw.json`;
  const evidence = `gothamFiles/.gate/${runId}-evaluation.json`;
  writeJson(join(project, raw), { run_id: runId, independent: true });
  const evaluationSource = {
    scenario: scenario.id,
    archetype: scenario.archetype,
    evaluator: 'benchmark-smoke-evaluator',
    evaluator_version: '1',
    defect_results: scenario.seeded_defects.map((defect) => ({ defect, outcome: 'caught', artifact: raw })),
    acceptance_criteria: [{ id: 'AC-1', covered: true, accepted: true, artifact: raw }],
    crash_resume: { tested: true, passed: true, artifact: raw },
    accessibility: { serious: 0, critical: 0, artifact: raw },
    raw_artifacts: [raw],
  };
  writeJson(join(project, evidence), {
    ...evaluationSource,
    defect_results: evaluationSource.defect_results.slice(1),
  });
  writeJson(join(runsDir, `${runId}.json`), {
    run_id: runId,
    benchmark_scenario: scenario.id,
    reached_review_boundary: true,
    clarifications: 0,
    usage: { total_tokens: 700, measured_runs: 1 },
  });
  const incomplete = benchmark(['--annotate', '--run', runId, '--evidence', evidence]);
  writeJson(join(project, evidence), evaluationSource);
  const first = benchmark(['--annotate', '--run', runId, '--evidence', evidence]);
  const second = benchmark(['--annotate', '--run', runId, '--evidence', evidence]);
  return (
    incomplete.status === 1 &&
    /seeded defect not evaluated/.test(incomplete.stderr) &&
    first.status === 0 &&
    second.status === 1 &&
    /immutable/.test(second.stderr)
  );
});

test('baseline mutation invalidates all run provenance', () => {
  writeJson(baselinePath, { ...baseline, model_version: 'changed' });
  const result = report();
  return result.status === 1 && result.data.checks.some((check) => check.name === 'fixed baseline' && !check.ok);
});

rmSync(project, { recursive: true, force: true });
console.log('');
console.log(`Benchmark smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function hashFile(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function hashText(value) {
  return createHash('sha256').update(value).digest('hex');
}
