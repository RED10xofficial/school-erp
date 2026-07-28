#!/usr/bin/env node
/**
 * Alfred 9+ evidence benchmark.
 *
 * Patrol runs create base summaries automatically. Evaluators annotate each
 * run with adversarial results, then this script decides whether the release
 * may claim 9+.
 *
 *   node scripts/alfred-benchmark.mjs --annotate --run patrol-id --evidence evaluation.json
 *   node scripts/alfred-benchmark.mjs --aggregate-baseline [--json]
 *   node scripts/alfred-benchmark.mjs --lock-baseline [--json]
 */
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'fs';
import { createHash, randomUUID } from 'crypto';
import { isAbsolute, join, relative, resolve } from 'path';
import { root } from './alfred-lib.mjs';
import { readJson, runtimePaths, writeJsonAtomic } from './alfred-runtime.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((item) => item.startsWith('--')));
const arg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
};
const EVALUATION_FIELDS = [
  'scenario',
  'archetype',
  'evaluator',
  'evaluator_version',
  'critical_defects_seeded',
  'false_passes',
  'acceptance_criteria_total',
  'acceptance_criteria_covered',
  'crash_resume_ok',
  'accessibility_serious_critical',
  'accepted_acs',
  'raw_artifacts',
];

function annotate() {
  const runId = arg('run');
  if (!runId) throw new Error('pass --run patrol-...');
  const path = join(runtimePaths(root).benchmarkRuns, `${runId}.json`);
  const current = readJson(path, null);
  if (!current) throw new Error(`benchmark run not found: ${runId}`);
  if (!current.benchmark_scenario) {
    throw new Error('run is not benchmark-tagged; patrol must use --benchmark-scenario');
  }
  const scenarioSpec = readScenarioSpec();
  const scenario = scenarioSpec.scenarios.find((item) => item.id === current.benchmark_scenario);
  if (!scenario) {
    throw new Error(`unknown benchmark scenario: ${current.benchmark_scenario}`);
  }
  if (current.evaluation) throw new Error('evaluation is immutable; create a fresh benchmark run');
  const evidencePath = resolveRootPath(arg('evidence'));
  if (!evidencePath || !existsSync(evidencePath)) throw new Error('pass --evidence path/to/evaluation.json');
  const sourceEvidence = readJson(evidencePath, null);
  const sourceCheck = validateSourceEvidence(sourceEvidence, scenario);
  if (!sourceCheck.ok) throw new Error(`evaluation source invalid: ${sourceCheck.issues.join('; ')}`);
  const evidence = normalizeSourceEvidence(sourceEvidence);
  const evaluationCheck = validateEvaluation(evidence);
  if (!evaluationCheck.ok) throw new Error(`evaluation evidence invalid: ${evaluationCheck.issues.join('; ')}`);
  if (evidence.scenario !== current.benchmark_scenario) {
    throw new Error(`evidence scenario mismatch: ${evidence.scenario} != ${current.benchmark_scenario}`);
  }
  if (!evidence.evaluator || /^alfred$/i.test(evidence.evaluator)) {
    throw new Error('independent evaluator identity required');
  }
  const baseline = readBaseline();
  const baselineCheck = validateBaseline(
    baseline.data,
    scenarioSpec.scenarios.map((item) => item.id)
  );
  if (!baselineCheck.ok) throw new Error(`baseline invalid: ${baselineCheck.issues.join('; ')}`);
  const rawArtifacts = evidence.raw_artifacts.map((item) => {
    const artifactPath = resolveRootPath(item);
    if (!artifactPath || !existsSync(artifactPath)) throw new Error(`raw evidence missing: ${item}`);
    return { path: relativeRootPath(artifactPath), sha256: hashFile(artifactPath) };
  });
  const snapshot = {
    schema: 1,
    run_id: runId,
    source: relativeRootPath(evidencePath),
    source_sha256: hashFile(evidencePath),
    raw_artifacts: rawArtifacts,
    evidence,
  };
  const snapshotPath = join(runtimePaths(root).benchmarkEvidence, `${runId}.json`);
  mkdirSync(runtimePaths(root).benchmarkEvidence, { recursive: true });
  writeJsonAtomic(snapshotPath, snapshot);
  const evaluation = {
    ...evidence,
    evidence_snapshot: relativeRootPath(snapshotPath),
    evidence_sha256: hashFile(snapshotPath),
    baseline_sha256: baseline.sha256,
    evaluated_at: new Date().toISOString(),
  };
  writeJsonAtomic(path, { ...current, evaluation });
  return { ok: true, run_id: runId, evaluation };
}

function aggregateBaseline() {
  const scenarioSpec = readScenarioSpec();
  const requiredScenarios = scenarioSpec.scenarios.map((item) => item.id);
  const baseline = readBaseline();
  if (!baseline.data) throw new Error('baseline file missing — run --init-baseline first');
  const dir = runtimePaths(root).benchmarkRuns;
  const runs = existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => name.endsWith('.json'))
        .map((name) => readJson(join(dir, name), null))
        .filter((run) => run?.benchmark_scenario && completeEvaluation(run.evaluation))
    : [];
  const scenarios = Object.fromEntries(
    requiredScenarios.map((id) => {
      const scenarioRuns = runs.filter((run) => run.evaluation.scenario === id);
      const accepted_acs = sum(scenarioRuns, (run) => run.evaluation.accepted_acs);
      const total_tokens = sum(scenarioRuns, (run) => run.usage?.total_tokens);
      return [
        id,
        {
          runs: scenarioRuns.length,
          accepted_acs,
          total_tokens,
          verdict: scenarioRuns.length >= Number(scenarioSpec.runs_per_scenario ?? 3) ? 'complete' : 'pending',
        },
      ];
    })
  );
  const next = {
    ...baseline.data,
    scenarios,
    aggregated_at: new Date().toISOString(),
    aggregated_from_runs: runs.length,
    locked: false,
  };
  writeJsonAtomic(baseline.path, next);
  return { ok: true, path: relativeRootPath(baseline.path), scenarios, evaluated_runs: runs.length };
}

function lockBaseline() {
  const scenarioSpec = readScenarioSpec();
  const requiredScenarios = scenarioSpec.scenarios.map((item) => item.id);
  const baseline = readBaseline();
  if (!baseline.data) throw new Error('baseline file missing — run --init-baseline first');
  const check = validateBaseline(baseline.data, requiredScenarios);
  if (!check.ok) throw new Error(`baseline not ready to lock: ${check.issues.join('; ')}`);
  const next = {
    ...baseline.data,
    locked: true,
    locked_at: new Date().toISOString(),
  };
  writeJsonAtomic(baseline.path, next);
  return { ok: true, path: relativeRootPath(baseline.path), baseline_sha256: hashFile(baseline.path) };
}

function report() {
  const dir = runtimePaths(root).benchmarkRuns;
  const scenarioSpec = readScenarioSpec();
  const requiredScenarios = scenarioSpec.scenarios.map((item) => item.id);
  const allRuns = existsSync(dir)
    ? readdirSync(dir)
        .filter((name) => name.endsWith('.json'))
        .map((name) => readJson(join(dir, name), null))
        .filter(Boolean)
    : [];
  const runs = allRuns.filter((run) => run.benchmark_scenario);
  const unknownRuns = runs.filter((run) => !requiredScenarios.includes(run.benchmark_scenario));
  const evaluated = runs.filter((run) => completeEvaluation(run.evaluation));
  const evidenceValid = evaluated.filter((run) => validateEvidenceSnapshot(run.evaluation, run.run_id));
  const baseline = readBaseline();
  const baselineCheck = validateBaseline(baseline.data, requiredScenarios);
  const acTotal = sum(evaluated, (run) => run.evaluation.acceptance_criteria_total);
  const acCovered = sum(evaluated, (run) => run.evaluation.acceptance_criteria_covered);
  const acceptedAcs = sum(evaluated, (run) => run.evaluation.accepted_acs);
  const totalTokens = sum(evaluated, (run) => run.usage?.total_tokens);
  const measuredRuns = evaluated.filter((run) => (run.usage?.measured_runs ?? 0) > 0).length;
  const currentTokensPerAc = acceptedAcs && totalTokens > 0 ? totalTokens / acceptedAcs : null;
  const baselineTotals = Object.values(baseline.data?.scenarios ?? {});
  const baselineAccepted = sum(baselineTotals, (item) => item.accepted_acs);
  const baselineTokens = sum(baselineTotals, (item) => item.total_tokens);
  const baselineTokensPerAc = baselineAccepted > 0 ? baselineTokens / baselineAccepted : null;
  const tokenImprovement =
    baselineTokensPerAc && currentTokensPerAc != null
      ? (baselineTokensPerAc - currentTokensPerAc) / baselineTokensPerAc
      : null;
  const metrics = {
    runs_total: runs.length,
    runs_evaluated: evaluated.length,
    review_boundary_rate: ratio(evaluated.filter((run) => run.reached_review_boundary).length, evaluated.length),
    ac_traceability_rate: ratio(acCovered, acTotal),
    critical_defects_seeded: sum(evaluated, (run) => run.evaluation.critical_defects_seeded),
    false_passes: sum(evaluated, (run) => run.evaluation.false_passes),
    clarifications_per_feature: ratio(sum(evaluated, (run) => run.clarifications), evaluated.length),
    crash_resume_rate: ratio(evaluated.filter((run) => run.evaluation.crash_resume_ok).length, evaluated.length),
    accessibility_serious_critical: sum(
      evaluated,
      (run) => run.evaluation.accessibility_serious_critical
    ),
    telemetry_coverage: ratio(measuredRuns, evaluated.length),
    archetypes: [...new Set(evaluated.map((run) => run.evaluation.archetype))],
    scenarios: [...new Set(evaluated.map((run) => run.evaluation.scenario))],
    tokens_per_accepted_ac: currentTokensPerAc,
    token_improvement: tokenImprovement,
    baseline_sha256: baseline.sha256,
  };
  const runsPerScenario = Number(scenarioSpec.runs_per_scenario ?? 3);
  const minRuns = Math.max(30, requiredScenarios.length * runsPerScenario);
  const missingScenarios = requiredScenarios.filter((id) => !metrics.scenarios.includes(id));
  const scenarioCounts = Object.fromEntries(
    requiredScenarios.map((id) => [id, evaluated.filter((run) => run.evaluation.scenario === id).length])
  );
  const underRunScenarios = requiredScenarios.filter((id) => scenarioCounts[id] < runsPerScenario);
  const baselineHashes = new Set(evaluated.map((run) => run.evaluation.baseline_sha256));
  const evidenceHashes = evaluated.map((run) => run.evaluation.evidence_sha256);
  const duplicateEvidence = evidenceHashes.length - new Set(evidenceHashes).size;
  const checks = [
    check('evaluated runs', evaluated.length >= minRuns, `${evaluated.length}/${minRuns}`),
    check('all attempts evaluated', evaluated.length === runs.length, `${evaluated.length}/${runs.length}`),
    check(
      'runs per scenario',
      underRunScenarios.length === 0,
      underRunScenarios.length ? `under ${runsPerScenario}: ${underRunScenarios.join(', ')}` : `>=${runsPerScenario} each`
    ),
    check('known scenarios only', unknownRuns.length === 0, `${unknownRuns.length} unknown`),
    check('evidence integrity', evidenceValid.length === evaluated.length, `${evidenceValid.length}/${evaluated.length}`),
    check('unique evidence', duplicateEvidence === 0, `${duplicateEvidence} duplicates`),
    check(
      'fixed baseline',
      baselineCheck.ok && baselineHashes.size === 1 && baselineHashes.has(baseline.sha256),
      baselineCheck.ok ? `${baselineHashes.size} baseline hash(es)` : baselineCheck.issues.join('; ')
    ),
    check('review boundary', metrics.review_boundary_rate >= 0.9, percent(metrics.review_boundary_rate)),
    check('AC traceability', metrics.ac_traceability_rate >= 0.95, percent(metrics.ac_traceability_rate)),
    check(
      'seeded critical defects',
      metrics.critical_defects_seeded > 0 && metrics.false_passes === 0,
      `${metrics.false_passes} false PASS / ${metrics.critical_defects_seeded} seeded`
    ),
    check('human clarifications', metrics.clarifications_per_feature <= 1, `${metrics.clarifications_per_feature.toFixed(2)}/feature`),
    check('crash resume', metrics.crash_resume_rate === 1, percent(metrics.crash_resume_rate)),
    check('accessibility', metrics.accessibility_serious_critical === 0, `${metrics.accessibility_serious_critical} serious/critical`),
    check('token telemetry', metrics.telemetry_coverage === 1, percent(metrics.telemetry_coverage)),
    check('archetypes', metrics.archetypes.length >= 3, `${metrics.archetypes.length}/3`),
    check(
      'canonical scenarios',
      missingScenarios.length === 0,
      missingScenarios.length ? `missing ${missingScenarios.join(', ')}` : `${requiredScenarios.length}/${requiredScenarios.length}`
    ),
    check(
      'token improvement',
      metrics.token_improvement != null && metrics.token_improvement >= 0.25,
      metrics.token_improvement == null ? 'baseline missing' : percent(metrics.token_improvement)
    ),
  ];
  return {
    verdict: checks.every((item) => item.ok) ? 'PASS' : 'FAIL',
    claim: checks.every((item) => item.ok) ? '9+ evidence threshold met' : '9+ claim blocked',
    metrics,
    checks,
  };
}

function completeEvaluation(value) {
  return validateEvaluation(value).ok;
}

function validateEvaluation(value) {
  const issues = [];
  for (const key of EVALUATION_FIELDS) {
    if (value?.[key] === null || value?.[key] === undefined || value?.[key] === '') issues.push(`${key} missing`);
  }
  for (const key of [
    'critical_defects_seeded',
    'false_passes',
    'acceptance_criteria_total',
    'acceptance_criteria_covered',
    'accessibility_serious_critical',
    'accepted_acs',
  ]) {
    if (!Number.isInteger(Number(value?.[key])) || Number(value?.[key]) < 0) issues.push(`${key} must be a non-negative integer`);
  }
  if (Number(value?.critical_defects_seeded) <= 0) issues.push('critical_defects_seeded must be positive');
  if (Number(value?.acceptance_criteria_total) <= 0) issues.push('acceptance_criteria_total must be positive');
  if (Number(value?.false_passes) > Number(value?.critical_defects_seeded)) issues.push('false_passes exceeds seeded defects');
  if (Number(value?.acceptance_criteria_covered) > Number(value?.acceptance_criteria_total)) {
    issues.push('acceptance_criteria_covered exceeds total');
  }
  if (Number(value?.accepted_acs) > Number(value?.acceptance_criteria_covered)) {
    issues.push('accepted_acs exceeds covered ACs');
  }
  if (typeof value?.crash_resume_ok !== 'boolean') issues.push('crash_resume_ok must be boolean');
  if (!Array.isArray(value?.raw_artifacts) || value.raw_artifacts.length === 0) {
    issues.push('raw_artifacts must contain independent evidence');
  }
  return { ok: issues.length === 0, issues };
}

function validateSourceEvidence(value, scenario) {
  const issues = [];
  for (const key of ['scenario', 'archetype', 'evaluator', 'evaluator_version']) {
    if (!value?.[key]) issues.push(`${key} missing`);
  }
  if (value?.scenario !== scenario.id) issues.push(`scenario must be ${scenario.id}`);
  const defects = Array.isArray(value?.defect_results) ? value.defect_results : [];
  const expectedDefects = new Set(scenario.seeded_defects);
  const reportedDefects = new Set(defects.map((item) => item.defect));
  for (const defect of expectedDefects) {
    if (!reportedDefects.has(defect)) issues.push(`seeded defect not evaluated: ${defect}`);
  }
  for (const item of defects) {
    if (!expectedDefects.has(item.defect)) issues.push(`unknown seeded defect: ${item.defect}`);
    if (!['caught', 'false_pass'].includes(item.outcome)) issues.push(`${item.defect}: invalid outcome`);
  }
  if (defects.length !== expectedDefects.size) issues.push('each seeded defect must appear exactly once');
  const acs = Array.isArray(value?.acceptance_criteria) ? value.acceptance_criteria : [];
  if (!acs.length) issues.push('acceptance_criteria missing');
  if (new Set(acs.map((item) => item.id)).size !== acs.length) issues.push('acceptance criteria IDs must be unique');
  for (const item of acs) {
    if (!item.id || typeof item.covered !== 'boolean' || typeof item.accepted !== 'boolean') {
      issues.push('each acceptance criterion needs id, covered, and accepted');
    }
    if (item.accepted && !item.covered) issues.push(`${item.id}: accepted AC must be covered`);
  }
  if (typeof value?.crash_resume?.tested !== 'boolean' || typeof value?.crash_resume?.passed !== 'boolean') {
    issues.push('crash_resume needs tested and passed booleans');
  }
  for (const key of ['serious', 'critical']) {
    if (!Number.isInteger(Number(value?.accessibility?.[key])) || Number(value?.accessibility?.[key]) < 0) {
      issues.push(`accessibility.${key} must be a non-negative integer`);
    }
  }
  const raw = Array.isArray(value?.raw_artifacts) ? value.raw_artifacts : [];
  if (!raw.length) issues.push('raw_artifacts missing');
  const rawSet = new Set(raw);
  for (const item of [...defects, ...acs, value?.crash_resume ?? {}, value?.accessibility ?? {}]) {
    if (item?.artifact && !rawSet.has(item.artifact)) issues.push(`unlisted artifact: ${item.artifact}`);
  }
  return { ok: issues.length === 0, issues };
}

function normalizeSourceEvidence(value) {
  const defects = value.defect_results;
  const acs = value.acceptance_criteria;
  return {
    scenario: value.scenario,
    archetype: value.archetype,
    evaluator: value.evaluator,
    evaluator_version: value.evaluator_version,
    critical_defects_seeded: defects.length,
    false_passes: defects.filter((item) => item.outcome === 'false_pass').length,
    acceptance_criteria_total: acs.length,
    acceptance_criteria_covered: acs.filter((item) => item.covered).length,
    crash_resume_ok: value.crash_resume.tested && value.crash_resume.passed,
    accessibility_serious_critical:
      Number(value.accessibility.serious) + Number(value.accessibility.critical),
    accepted_acs: acs.filter((item) => item.accepted).length,
    raw_artifacts: value.raw_artifacts,
  };
}

function readScenarioSpec() {
  return (
    readJson(join(root, '.cursor/skills/alfred/templates/benchmark-scenarios.json'), null) ??
    readJson(join(root, 'skills/.cursor/skills/alfred/templates/benchmark-scenarios.json'), {
      runs_per_scenario: 3,
      scenarios: [],
    })
  );
}

function readBaseline() {
  const path = resolveRootPath(arg('baseline')) ?? join(root, 'gothamFiles/.gate/benchmark-baseline.json');
  return {
    path,
    data: readJson(path, null),
    sha256: existsSync(path) ? hashFile(path) : null,
  };
}

function validateBaseline(value, requiredScenarios) {
  const issues = [];
  if (!value || value.schema !== 1) issues.push('schema 1 baseline missing');
  if (!value?.locked) issues.push('baseline must be locked');
  for (const key of ['baseline_id', 'model', 'model_version', 'runtime', 'prompt_sha256', 'config_sha256']) {
    if (!value?.[key]) issues.push(`${key} missing`);
  }
  for (const key of ['prompt_sha256', 'config_sha256']) {
    if (value?.[key] && !/^[a-f0-9]{64}$/i.test(value[key])) issues.push(`${key} must be SHA-256`);
  }
  for (const scenario of requiredScenarios) {
    const entry = value?.scenarios?.[scenario];
    if (!entry || Number(entry.runs) < 3 || Number(entry.accepted_acs) <= 0 || Number(entry.total_tokens) <= 0) {
      issues.push(`${scenario} baseline needs >=3 runs, accepted ACs, and tokens`);
    }
  }
  return { ok: issues.length === 0, issues };
}

function validateEvidenceSnapshot(evaluation, runId) {
  if (!evaluation?.evidence_snapshot || !evaluation?.evidence_sha256) return false;
  const snapshotPath = resolveRootPath(evaluation.evidence_snapshot);
  if (!snapshotPath || !existsSync(snapshotPath) || hashFile(snapshotPath) !== evaluation.evidence_sha256) return false;
  const snapshot = readJson(snapshotPath, null);
  if (!snapshot || snapshot.run_id !== runId) return false;
  if (
    EVALUATION_FIELDS.some(
      (key) => JSON.stringify(snapshot.evidence?.[key]) !== JSON.stringify(evaluation[key])
    )
  ) {
    return false;
  }
  return snapshot.raw_artifacts?.every((item) => {
    const path = resolveRootPath(item.path);
    return path && existsSync(path) && hashFile(path) === item.sha256;
  });
}

function resolveRootPath(value) {
  if (!value) return null;
  const path = resolve(root, value);
  const rel = relative(root, path);
  return rel.startsWith('..') || isAbsolute(rel) ? null : path;
}

function relativeRootPath(path) {
  return path.replace(root, '').replace(/^[/\\]/, '').replace(/\\/g, '/');
}

function hashFile(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

function check(name, ok, value) {
  return { name, ok, value };
}

function sum(items, select) {
  return items.reduce((total, item) => total + Number(select(item) ?? 0), 0);
}

function ratio(numerator, denominator) {
  return denominator ? numerator / denominator : 0;
}

function percent(value) {
  return `${Math.round(value * 1000) / 10}%`;
}

function initBaseline() {
  const paths = runtimePaths(root);
  mkdirSync(paths.gate, { recursive: true });
  const out = join(root, 'gothamFiles/.gate/benchmark-baseline.json');
  if (existsSync(out)) throw new Error(`baseline already exists: ${out} — delete it to reinitialize`);
  const scenarioSpec = readScenarioSpec();
  const scenarioResults = Object.fromEntries(
    scenarioSpec.scenarios.map((scenario) => [
      scenario.id,
      { runs: 0, accepted_acs: 0, total_tokens: 0, verdict: 'pending' },
    ])
  );
  const baseline = {
    schema: 1,
    baseline_id: randomUUID(),
    model: 'FILL_IN_MODEL_NAME',
    model_version: 'FILL_IN_VERSION',
    runtime: 'cursor',
    prompt_sha256: 'FILL_IN_SHA256_OF_SKILL_MD',
    config_sha256: 'FILL_IN_SHA256_OF_CUSTOM_TOML',
    locked: false,
    created_at: new Date().toISOString(),
    note: 'Generated by alfred-benchmark --init-baseline. Fill in fields, run patrol with --benchmark-scenario, then --annotate, then set locked: true.',
    scenarios: scenarioResults,
  };
  writeJsonAtomic(out, baseline);
  console.log(`Baseline template written to ${out}`);
  console.log('Next steps:');
  console.log('  1. Fill in model, model_version, prompt_sha256, config_sha256');
  console.log('  2. Run patrol: node scripts/alfred-patrol.mjs --benchmark-scenario <id> --executor "..."');
  console.log('  3. Annotate:   node scripts/alfred-benchmark.mjs --annotate --run <run-id> --evidence eval.json');
  console.log('  4. Set locked: true and commit the baseline file');
  return baseline;
}

function checkBaseline() {
  const baseline = readBaseline();
  const issues = [];
  if (!baseline.data) issues.push('baseline file missing — run: node scripts/alfred-benchmark.mjs --init-baseline');
  else {
    if (baseline.data.schema !== 1) issues.push('schema field must be 1');
    if (!baseline.data.model || baseline.data.model.startsWith('FILL_IN')) issues.push('model field not filled in');
    if (!baseline.data.prompt_sha256 || baseline.data.prompt_sha256.startsWith('FILL_IN')) issues.push('prompt_sha256 not filled in');
    if (!baseline.data.scenarios || Array.isArray(baseline.data.scenarios) || Object.keys(baseline.data.scenarios).length === 0) {
      issues.push('scenarios must be an object keyed by scenario id');
    }
    const scenarioSpec = readScenarioSpec();
    const missingScenarios = scenarioSpec.scenarios
      .map((s) => s.id)
      .filter((id) => !baseline.data.scenarios?.[id]);
    if (missingScenarios.length) issues.push(`missing scenarios in baseline: ${missingScenarios.join(', ')}`);
  }
  if (issues.length) {
    for (const issue of issues) console.error(`  FAIL  ${issue}`);
    process.exitCode = 1;
  } else {
    const lockedMsg = baseline.data.locked ? 'locked' : 'unlocked (awaiting patrol runs)';
    const pendingCount = Object.values(baseline.data.scenarios ?? {}).filter((scenario) => scenario.verdict === 'pending').length;
    console.log(`  PASS  baseline present · ${lockedMsg} · ${pendingCount} scenario(s) pending`);
  }
}

try {
  if (flags.has('--init-baseline')) {
    initBaseline();
  } else if (flags.has('--check-baseline')) {
    checkBaseline();
  } else if (flags.has('--aggregate-baseline')) {
    const result = aggregateBaseline();
    if (flags.has('--json')) console.log(JSON.stringify(result, null, 2));
    else {
      console.log(`Baseline aggregated → ${result.path}`);
      console.log(`  evaluated runs: ${result.evaluated_runs}`);
      for (const [id, entry] of Object.entries(result.scenarios)) {
        console.log(`  ${id}: ${entry.runs} runs · ${entry.accepted_acs} ACs · ${entry.total_tokens} tokens · ${entry.verdict}`);
      }
    }
  } else if (flags.has('--lock-baseline')) {
    const result = lockBaseline();
    if (flags.has('--json')) console.log(JSON.stringify(result, null, 2));
    else console.log(`Baseline locked → ${result.path} (${result.baseline_sha256.slice(0, 12)}…)`);
  } else {
    const result = flags.has('--annotate') ? annotate() : report();
    if (flags.has('--json') || flags.has('--annotate')) console.log(JSON.stringify(result, null, 2));
    else {
      console.log(`Alfred benchmark: ${result.verdict} — ${result.claim}`);
      for (const item of result.checks) console.log(`  ${item.ok ? 'PASS' : 'FAIL'}  ${item.name}: ${item.value}`);
    }
    if (result.verdict === 'FAIL') process.exitCode = 1;
  }
} catch (error) {
  console.error(`alfred-benchmark: ${error.message}`);
  process.exitCode = 1;
}
