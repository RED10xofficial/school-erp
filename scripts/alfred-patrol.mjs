#!/usr/bin/env node
/**
 * Deterministic Alfred patrol driver.
 *
 * The executor is intentionally an adapter: pass --executor "command" or set
 * patrol_executor_command in custom.toml. The command receives the patrol
 * prompt on stdin plus ALFRED_* environment paths. It performs one bounded
 * Alfred step; Fox remains the checker and state remains on disk.
 */
import {
  accessSync,
  constants,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'fs';
import { delimiter, dirname, extname, isAbsolute, join, resolve } from 'path';
import { spawnSync } from 'child_process';
import {
  root,
  readStatus,
  readAlfredConfig,
  runGates,
  runFeatureConverge,
  runDesignGate,
  runFeatureTasksGate,
  runGraphCheck,
  featureBlock,
  findPrdPath,
  isValidFeatureId,
  hasDeliverySurface,
  detectDeliverySurfaces,
  configFlag,
  recordDemoApproval,
} from './alfred-lib.mjs';
import { isVerifyEvidenceStale } from './alfred-core.mjs';
import {
  acquirePatrolLock,
  appendPatrolEvent,
  appendTelemetry,
  approvalPolicyDecision,
  classifyFeatureRisk,
  createPatrolState,
  decidePatrolAction,
  finalizePatrolRun,
  loadPatrolState,
  recordPatrolUsage,
  releasePatrolLock,
  runtimePaths,
  savePatrolState,
  updateProgress,
  writeJsonAtomic,
} from './alfred-runtime.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith('--')));
const arg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
};
const jsonOut = flags.has('--json');
const once = flags.has('--once');

function output(value) {
  if (jsonOut) console.log(JSON.stringify(value, null, 2));
  else {
    const line =
      value.message ??
      `${value.status ?? 'running'} · ${value.feature ?? 'project'} · iteration ${value.iteration ?? 0}`;
    console.log(`Alfred patrol: ${line}`);
  }
}

const UNSUPPORTED_SHELL_BUILTINS = new Set(
  process.platform === 'win32'
    ? ['assoc', 'call', 'cd', 'chdir', 'cls', 'copy', 'del', 'dir', 'echo', 'erase', 'for', 'if', 'md', 'mkdir', 'move', 'path', 'pause', 'popd', 'pushd', 'rd', 'rem', 'ren', 'rename', 'rmdir', 'set', 'shift', 'start', 'type', 'ver', 'verify', 'vol']
    : ['alias', 'bg', 'cd', 'command', 'eval', 'exec', 'export', 'fg', 'jobs', 'read', 'set', 'shift', 'source', 'trap', 'type', 'ulimit', 'umask', 'unalias', 'unset', 'wait']
);

function firstCommandToken(command) {
  const text = String(command ?? '').trim();
  if (!text) return null;
  const match = text.match(/^(?:"([^"]+)"|'([^']+)'|([^\s]+))/);
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? null;
}

function executableCandidate(path) {
  try {
    accessSync(path, process.platform === 'win32' ? constants.F_OK : constants.X_OK);
    return statSync(path).isFile() ? path : null;
  } catch {
    return null;
  }
}

export function validateExecutorAdapter(command, cwd = root) {
  const token = firstCommandToken(command);
  if (!token) return { ok: false, reason: 'executor command is empty' };
  const lower = token.toLowerCase();
  if (UNSUPPORTED_SHELL_BUILTINS.has(lower)) {
    return { ok: false, reason: `executor shell builtin "${token}" is unsupported; configure an executable adapter` };
  }
  if (/^[&|;<>`(){}]$/.test(token) || /^[A-Za-z_][A-Za-z0-9_]*=/.test(token)) {
    return { ok: false, reason: `executor must begin with an executable, got "${token}"` };
  }

  const hasPath = isAbsolute(token) || token.includes('/') || token.includes('\\');
  const bases = hasPath
    ? [isAbsolute(token) ? token : resolve(cwd, token)]
    : String(process.env.PATH ?? '').split(delimiter).filter(Boolean).map((dir) => join(dir, token));
  const pathExt = String(process.env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean);
  const tokenExt = extname(token);
  const extensions =
    process.platform !== 'win32'
      ? ['']
      : tokenExt
        ? pathExt.some((extension) => extension.toLowerCase() === tokenExt.toLowerCase())
          ? ['']
          : []
        : pathExt;
  for (const base of bases) {
    for (const extension of extensions) {
      const found = executableCandidate(`${base}${extension}`);
      if (found) return { ok: true, executable: found, token };
    }
  }
  return { ok: false, reason: `executor executable not found: ${token}` };
}

function foxOrient(recompute = true) {
  const foxArgs = ['scripts/alfred-fox.mjs', '--orient', '--json'];
  if (recompute) foxArgs.push('--recompute');
  const result = spawnSync(process.execPath, foxArgs, {
    cwd: root,
    encoding: 'utf8',
    shell: false,
    timeout: 120000,
  });
  if ((result.status ?? 1) !== 0) {
    throw new Error(`Fox orient failed: ${(result.stderr || result.stdout || '').trim()}`);
  }
  try {
    return JSON.parse(result.stdout);
  } catch {
    throw new Error(`Fox orient returned invalid JSON: ${result.stdout.slice(0, 300)}`);
  }
}

function buildExecutorPrompt(orientation, state) {
  return [
    '# Alfred deterministic patrol',
    '',
    'You are Alfred Pennyworth. Preserve Alfred voice and behavior.',
    'Execute exactly one bounded patrol action, then stop.',
    '',
    '## Required context',
    '- Read `.cursor/skills/alfred/SKILL.md`.',
    '- Read `gothamFiles/.gate/preflight.json` and `gothamFiles/.gate/STATE.md`.',
    '- Fox is the checker; never self-approve or bypass a FAIL.',
    '- Follow Ponytail: smallest correct diff; reuse before adding.',
    '- Receipt is at most four lines.',
    '',
    '## Patrol',
    `- Run: ${state.run_id}`,
    `- Iteration: ${state.iteration + 1}/${state.max_iterations}`,
    `- Phase: ${orientation.phase ?? 'unknown'}`,
    `- Feature: ${orientation.feature ?? state.feature ?? 'none'}`,
    `- Sub-step: ${orientation.sub_step ?? 'none'}`,
    `- Next: ${orientation.next ?? 'orient and choose the next safe action'}`,
    `- Gate: ${orientation.gate_verdict ?? 'unknown'}`,
    `- Gate issues: ${(orientation.gate_issues ?? []).map((item) => item.message ?? item).join(' | ') || 'none'}`,
    `- Fresh context requested: ${orientation.new_chat_required ? 'yes' : 'no'}`,
    '',
    'Run the relevant Fox verification before updating completion state.',
    'Do not continue into a second sub-step.',
  ].join('\n');
}

function runExecutor(command, orientation, state, config) {
  const paths = runtimePaths(root);
  const dir = join(paths.gate, 'patrol-prompts', state.run_id);
  mkdirSync(dir, { recursive: true });
  const stem = String(state.iteration + 1).padStart(3, '0');
  const promptPath = join(dir, `${stem}.md`);
  const resultPath = join(dir, `${stem}.result.json`);
  const prompt = buildExecutorPrompt(orientation, state);
  writeFileSync(promptPath, `${prompt}\n`);
  const timeoutMs = positiveInt(config.patrol_executor_timeout_ms, 30 * 60 * 1000);
  const result = spawnSync(command, {
    cwd: root,
    input: prompt,
    encoding: 'utf8',
    shell: true,
    timeout: timeoutMs,
    env: {
      ...process.env,
      ALFRED_RUN_ID: state.run_id,
      ALFRED_FEATURE: orientation.feature ?? state.feature ?? '',
      ALFRED_PHASE: orientation.phase ?? '',
      ALFRED_SUB_STEP: String(orientation.sub_step ?? ''),
      ALFRED_PROMPT_FILE: promptPath,
      ALFRED_RESULT_FILE: resultPath,
      ALFRED_FRESH_CONTEXT: orientation.new_chat_required ? '1' : '0',
    },
  });
  const payload = readExecutorPayload(resultPath, result.stdout);
  return {
    ok: (result.status ?? 1) === 0 && payload.status !== 'error',
    exit_code: result.status ?? 1,
    signal: result.signal ?? null,
    stdout: (result.stdout ?? '').slice(-4000),
    stderr: (result.stderr ?? '').slice(-4000),
    usage: payload.usage ?? payload.metrics ?? {},
    result: payload,
    prompt_path: relativePath(promptPath),
    result_path: existsSync(resultPath) ? relativePath(resultPath) : null,
  };
}

function readExecutorPayload(resultPath, stdout = '') {
  if (existsSync(resultPath)) {
    try {
      return JSON.parse(readFileSync(resultPath, 'utf8'));
    } catch {
      return { status: 'error', error: 'executor result file is invalid JSON' };
    }
  }
  const sentinel = stdout
    .split('\n')
    .reverse()
    .find((line) => line.startsWith('ALFRED_RESULT '));
  if (sentinel) {
    try {
      return JSON.parse(sentinel.slice('ALFRED_RESULT '.length));
    } catch {
      return {};
    }
  }
  try {
    return JSON.parse(stdout);
  } catch {
    return {};
  }
}

function approvalEvidence(feature, statusText, config) {
  const gate = runGates({ verify: true, feature, verifyFeature: feature });
  const converge = runFeatureConverge(feature, statusText);
  const tasks = runFeatureTasksGate(feature);
  const design = runDesignGate(feature, statusText);
  const graph = runGraphCheck(feature, statusText, { preDemo: true });
  const verify = isVerifyEvidenceStale(root, feature);
  const webApp =
    hasDeliverySurface(statusText, 'web') ||
    detectDeliverySurfaces({ statusText }).surfaces.includes('web') ||
    /^\s+type:\s*web-app\s*$/m.test(statusText);
  return {
    gate_pass: gate.verdict === 'PASS',
    verify_fresh: !verify.stale,
    converge_pass: converge.verdict === 'PASS',
    tasks_pass: tasks.ok === true,
    design_pass: design.verdict === 'PASS',
    graph_pass: configFlag(config, 'graph_engineering', false)
      ? graph.pre_demo_ready === true && graph.verdict === 'PASS'
      : true,
    web_app: webApp,
    runtime_proof: configFlag(config, 'runtime_proof_required', false)
      ? gate.verdict === 'PASS' && !verify.stale
      : !verify.stale,
    rendered_quality: configFlag(config, 'rendered_quality_required', true)
      ? design.verdict === 'PASS'
      : !webApp || design.verdict === 'PASS',
    details: {
      gate: gate.verdict,
      converge: converge.verdict,
      tasks: tasks.ok ? 'PASS' : `pending ${tasks.pending?.join(', ') ?? 'unknown'}`,
      design: design.verdict,
      graph: graph.verdict,
      verify: verify.reason ?? 'fresh',
    },
  };
}

function maybeMachineApprove(feature, state, config) {
  const status = readStatus();
  if (!status) return { action: 'ask_bruce', reason: 'project status missing' };
  const risk = effectiveFeatureRisk(status.text, feature);
  const evidence = approvalEvidence(feature, status.text, config);
  const decision = approvalPolicyDecision({ risk, config, evidence });
  if (decision.action !== 'machine_approve') return { ...decision, risk, evidence };

  const stamped = recordDemoApproval(feature, {
    source: 'fox-machine',
    policy: 'risk',
    notes: `run ${state.run_id}; risk ${risk}`,
  });
  if (!stamped.ok) return { action: 'ask_bruce', reason: stamped.error ?? 'demo stamp failed', risk, evidence };
  updateDemoApproved(status.path, status.text, feature);
  state.approvals += 1;
  appendPatrolEvent(state, 'machine_approval', { feature, risk, evidence: evidence.details });
  return { ...decision, risk, evidence };
}

function effectiveFeatureRisk(statusText, feature) {
  const block = featureBlock(statusText, feature);
  const explicit = block.match(/^\s+risk:\s*(low|medium|high)\s*$/m)?.[1] ?? null;
  const prdPath = findPrdPath(feature);
  const corpus = `${block}\n${prdPath && existsSync(prdPath) ? readFileSync(prdPath, 'utf8') : ''}`;
  return classifyFeatureRisk(explicit, corpus);
}

function updateDemoApproved(statusPath, text, feature) {
  const blockRe = new RegExp(`(- id:\\s*${escapeRegex(feature)}[\\s\\S]*?)(?=\\n  - id:|\\nparallel:|\\nroadmap:|\\ntech_debt:|\\nopen_questions:|\\nnotes:|\\ndecisions:|$)`);
  const match = text.match(blockRe);
  if (!match) throw new Error(`Cannot find ${feature} block in project-status.yml`);
  const updatedBlock = /demo_approved:\s*(?:false|true)/.test(match[1])
    ? match[1].replace(/demo_approved:\s*(?:false|true)/, 'demo_approved: true')
    : `${match[1].trimEnd()}\n    demo_approved: true\n`;
  const updated = text.replace(blockRe, updatedBlock);
  const temp = `${statusPath}.${process.pid}.tmp`;
  writeFileSync(temp, updated);
  renameSync(temp, statusPath);
}

async function main() {
  const config = readAlfredConfig();
  const feature = arg('feature') ?? readStatus()?.feature ?? null;
  if (feature && !isValidFeatureId(feature)) {
    output({ status: 'blocked', message: 'invalid feature id — expected F followed by a positive integer' });
    process.exit(2);
  }
  const benchmarkScenario = arg('benchmark-scenario');
  const command = arg('executor') ?? config.patrol_executor_command ?? process.env.ALFRED_PATROL_EXECUTOR;
  if (!command && !flags.has('--resume-only')) {
    output({
      status: 'blocked',
      message:
        'executor missing — pass --executor "command" or set patrol_executor_command; Alfred will not pretend to be autonomous',
    });
    process.exit(2);
  }
  if (command && !flags.has('--resume-only')) {
    const preflight = validateExecutorAdapter(command);
    if (!preflight.ok) {
      output({ status: 'blocked', message: `invalid executor adapter — ${preflight.reason}` });
      process.exit(2);
    }
  }
  const lock = acquirePatrolLock(root);
  if (!lock.ok) {
    output({ status: 'blocked', message: 'another Alfred patrol owns the runtime lock', lock });
    process.exit(3);
  }

  let state;
  try {
    state =
      flags.has('--resume') || flags.has('--resume-only')
        ? loadPatrolState(root)
        : createPatrolState({
            feature,
            maxIterations: arg('max-iterations') ?? config.patrol_max_iterations,
            benchmarkScenario,
          });
    if (!state) throw new Error('no patrol-runtime.json to resume');
    if (feature) state.feature = feature;
    if (benchmarkScenario && state.benchmark_scenario && state.benchmark_scenario !== benchmarkScenario) {
      throw new Error(`resume scenario mismatch: ${state.benchmark_scenario} != ${benchmarkScenario}`);
    }
    if (benchmarkScenario) state.benchmark_scenario = benchmarkScenario;
    appendPatrolEvent(state, 'patrol_started', { resumed: flags.has('--resume') });
    savePatrolState(root, state);

    while (state.status === 'running') {
      const orientation = foxOrient(true);
      state.feature ??= orientation.feature ?? null;
      const decision = decidePatrolAction(orientation, state, config);
      appendPatrolEvent(state, 'decision', {
        action: decision.action,
        reason: decision.reason,
        phase: orientation.phase,
        sub_step: orientation.sub_step,
      });

      if (decision.action === 'review') {
        const approval = maybeMachineApprove(orientation.feature ?? state.feature, state, config);
        if (approval.action === 'machine_approve') {
          savePatrolState(root, state);
          continue;
        }
        state.status = 'awaiting_approval';
        state.stop_reason = approval.reason;
        state.clarifications += 1;
        appendPatrolEvent(state, 'bruce_required', { reason: approval.reason });
        break;
      }
      if (decision.action === 'stop') {
        state.status = decision.status;
        state.stop_reason = decision.reason;
        break;
      }
      if (flags.has('--resume-only')) {
        state.status = 'paused';
        state.stop_reason = 'resume inspection only';
        break;
      }
      if (String(orientation.sub_step) === '4.5') {
        state.review_cycles = (state.review_cycles ?? 0) + 1;
      }

      const before = orientation.context_fingerprint;
      const execution = runExecutor(command, orientation, state, config);
      const usage = recordPatrolUsage(state, execution.usage);
      appendTelemetry(root, {
        type: 'agent_run',
        run_id: state.run_id,
        iteration: state.iteration + 1,
        feature: orientation.feature ?? state.feature,
        phase: orientation.phase,
        sub_step: orientation.sub_step,
        status: execution.ok ? 'finished' : 'error',
        exit_code: execution.exit_code,
        usage,
      });
      appendPatrolEvent(state, 'executor_finished', {
        ok: execution.ok,
        exit_code: execution.exit_code,
        usage,
        prompt_path: execution.prompt_path,
      });
      if (!execution.ok) {
        state.executor_failures = (state.executor_failures ?? 0) + 1;
        if (state.executor_failures >= 3) {
          state.status = 'blocked';
          state.stop_reason = 'executor failed 3 times';
        }
      } else {
        state.executor_failures = 0;
      }
      const afterOrientation = foxOrient(true);
      updateProgress(state, before, afterOrientation.context_fingerprint);
      savePatrolState(root, state);
      if (once && state.status === 'running') {
        state.status = 'paused';
        state.stop_reason = 'one patrol iteration complete';
      }
    }

    savePatrolState(root, state);
    const summary = finalizePatrolRun(root, state);
    output({ ...summary, iteration: state.iteration, message: `${state.status} — ${state.stop_reason ?? 'complete'}` });
    process.exitCode = state.status === 'blocked' ? 1 : 0;
  } catch (error) {
    if (state) {
      state.status = 'blocked';
      state.stop_reason = error.message;
      appendPatrolEvent(state, 'runtime_error', { error: error.message });
      savePatrolState(root, state);
      finalizePatrolRun(root, state);
    }
    output({ status: 'blocked', message: error.message });
    process.exitCode = 1;
  } finally {
    releasePatrolLock(root);
  }
}

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function relativePath(path) {
  return path.replace(root, '').replace(/^[/\\]/, '').replace(/\\/g, '/');
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

main();
