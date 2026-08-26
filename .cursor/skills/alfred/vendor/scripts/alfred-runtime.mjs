#!/usr/bin/env node
/**
 * Alfred patrol runtime primitives.
 *
 * Ponytail ceiling: this module owns durable control-flow, budgets, telemetry,
 * and approval policy. Agent execution remains an adapter supplied by
 * alfred-patrol.mjs so Alfred's skills and Fox gates stay the source of truth.
 */
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'fs';
import { dirname, join } from 'path';
import { randomUUID } from 'crypto';

export const PATROL_RUNTIME_VERSION = 1;
export const DEFAULT_MAX_ITERATIONS = 20;
const ownedPatrolLocks = new Map();

export function runtimePaths(projectRoot) {
  const gate = join(projectRoot, 'gothamFiles', '.gate');
  return {
    gate,
    state: join(gate, 'patrol-runtime.json'),
    lock: join(gate, 'patrol-runtime.lock'),
    telemetry: join(gate, 'telemetry.jsonl'),
    benchmarkRuns: join(gate, 'benchmark-runs'),
      benchmarkEvidence: join(gate, 'benchmark-evidence'),
  };
}

export function readJson(path, fallback = null) {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return fallback;
  }
}

export function writeJsonAtomic(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.tmp`;
  writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`);
  renameSync(temp, path);
  return path;
}

export function acquirePatrolLock(projectRoot) {
  const paths = runtimePaths(projectRoot);
  mkdirSync(paths.gate, { recursive: true });
  const token = randomUUID();
  try {
    const fd = openSync(paths.lock, 'wx');
    writeFileSync(fd, `${JSON.stringify({ pid: process.pid, token, at: new Date().toISOString() })}\n`);
    closeSync(fd);
    ownedPatrolLocks.set(paths.lock, token);
    return { ok: true, path: paths.lock, token };
  } catch {
    const holder = readJson(paths.lock, null);
    if (staleLock(holder)) {
      try {
        if (!sameLockHolder(holder, readJson(paths.lock, null))) {
          return { ok: false, path: paths.lock, holder: readJson(paths.lock, null) };
        }
        unlinkSync(paths.lock);
        return acquirePatrolLock(projectRoot);
      } catch {
        // Another patrol may have replaced the stale lock first.
      }
    }
    return { ok: false, path: paths.lock, holder };
  }
}

export function releasePatrolLock(projectRoot) {
  const path = runtimePaths(projectRoot).lock;
  const token = ownedPatrolLocks.get(path);
  if (!token || !existsSync(path)) return;
  try {
    if (readJson(path, null)?.token !== token) return;
    unlinkSync(path);
  } catch {
    // A stale lock is safer than deleting another live patrol's lock.
  } finally {
    ownedPatrolLocks.delete(path);
  }
}

export function createPatrolState(options = {}) {
  const now = new Date().toISOString();
  return {
    version: PATROL_RUNTIME_VERSION,
    run_id: options.runId ?? `patrol-${randomUUID()}`,
    feature: options.feature ?? null,
    benchmark_scenario: options.benchmarkScenario ?? null,
    status: 'running',
    stop_reason: null,
    iteration: 0,
    max_iterations: positiveInt(options.maxIterations, DEFAULT_MAX_ITERATIONS),
    started_at: now,
    updated_at: now,
    last_orientation_fingerprint: null,
    no_progress_count: 0,
    approvals: 0,
    clarifications: 0,
    usage: {
      input_tokens: 0,
      output_tokens: 0,
      cache_read_tokens: 0,
      cache_write_tokens: 0,
      total_tokens: 0,
      cost_usd: 0,
      measured_runs: 0,
      unmeasured_runs: 0,
    },
    events: [],
  };
}

export function loadPatrolState(projectRoot) {
  return readJson(runtimePaths(projectRoot).state, null);
}

export function savePatrolState(projectRoot, state) {
  state.updated_at = new Date().toISOString();
  writeJsonAtomic(runtimePaths(projectRoot).state, state);
  return state;
}

export function appendPatrolEvent(state, type, detail = {}) {
  state.events ??= [];
  state.events.push({ at: new Date().toISOString(), type, ...detail });
  if (state.events.length > 100) state.events = state.events.slice(-100);
  return state;
}

export function normalizeUsage(raw = {}) {
  const input = nonNegativeNumber(raw.input_tokens ?? raw.inputTokens);
  const output = nonNegativeNumber(raw.output_tokens ?? raw.outputTokens);
  const cacheRead = nonNegativeNumber(raw.cache_read_tokens ?? raw.cacheReadTokens);
  const cacheWrite = nonNegativeNumber(raw.cache_write_tokens ?? raw.cacheWriteTokens);
  // Cache counters are subsets/pricing metadata for input, not extra context.
  const total = nonNegativeNumber(raw.total_tokens ?? raw.totalTokens) || input + output;
  return {
    input_tokens: input,
    output_tokens: output,
    cache_read_tokens: cacheRead,
    cache_write_tokens: cacheWrite,
    total_tokens: total,
    cost_usd: nonNegativeNumber(raw.cost_usd ?? raw.costUsd),
    measured: Boolean(input || output || cacheRead || cacheWrite || total || raw.measured === true),
  };
}

export function recordPatrolUsage(state, rawUsage = {}) {
  const usage = normalizeUsage(rawUsage);
  const totals = state.usage ?? createPatrolState().usage;
  for (const key of [
    'input_tokens',
    'output_tokens',
    'cache_read_tokens',
    'cache_write_tokens',
    'total_tokens',
    'cost_usd',
  ]) {
    totals[key] = nonNegativeNumber(totals[key]) + usage[key];
  }
  if (usage.measured) totals.measured_runs = (totals.measured_runs ?? 0) + 1;
  else totals.unmeasured_runs = (totals.unmeasured_runs ?? 0) + 1;
  state.usage = totals;
  return usage;
}

export function appendTelemetry(projectRoot, event) {
  const path = runtimePaths(projectRoot).telemetry;
  mkdirSync(dirname(path), { recursive: true });
  const payload = { at: new Date().toISOString(), schema: 1, ...event };
  writeFileSync(path, `${JSON.stringify(payload)}\n`, { flag: 'a' });
  return payload;
}

export function readTelemetry(projectRoot) {
  const path = runtimePaths(projectRoot).telemetry;
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split('\n')
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    });
}

export function summarizeTelemetry(events = []) {
  const totals = {
    runs: 0,
    measured_runs: 0,
    input_tokens: 0,
    output_tokens: 0,
    cache_read_tokens: 0,
    cache_write_tokens: 0,
    total_tokens: 0,
    cost_usd: 0,
  };
  const byPhase = {};
  for (const event of events.filter((item) => item.type === 'agent_run')) {
    totals.runs += 1;
    const usage = normalizeUsage(event.usage ?? {});
    if (usage.measured) totals.measured_runs += 1;
    for (const key of [
      'input_tokens',
      'output_tokens',
      'cache_read_tokens',
      'cache_write_tokens',
      'total_tokens',
      'cost_usd',
    ]) {
      totals[key] += usage[key];
    }
    const phase = event.phase ?? 'unknown';
    byPhase[phase] ??= { runs: 0, total_tokens: 0, cost_usd: 0 };
    byPhase[phase].runs += 1;
    byPhase[phase].total_tokens += usage.total_tokens;
    byPhase[phase].cost_usd += usage.cost_usd;
  }
  totals.measurement_coverage = totals.runs ? totals.measured_runs / totals.runs : 0;
  return { totals, by_phase: byPhase };
}

export function approvalPolicyDecision({ risk = 'low', config = {}, evidence = {} } = {}) {
  const policy = String(config.approval_policy ?? 'bruce').toLowerCase();
  const machineEnabled = configFlag(config, 'machine_approval', false);
  if (policy !== 'risk' || !machineEnabled) {
    return { action: 'ask_bruce', reason: 'Bruce approval remains the configured default' };
  }
  if (risk !== 'low') {
    return { action: 'ask_bruce', reason: `${risk}-risk features require Bruce` };
  }
  const required = ['gate_pass', 'verify_fresh', 'converge_pass', 'tasks_pass'];
  if (evidence.web_app) required.push('design_pass');
  if (configFlag(config, 'runtime_proof_required', false)) required.push('runtime_proof');
  if (configFlag(config, 'rendered_quality_required', false)) required.push('rendered_quality');
  // Graph engineering is opt-in; when enabled, machine approval must not skip pre-demo honesty.
  if (configFlag(config, 'graph_engineering', false)) required.push('graph_pass');
  const missing = required.filter((key) => evidence[key] !== true);
  if (missing.length) {
    return { action: 'ask_bruce', reason: `machine approval evidence missing: ${missing.join(', ')}`, missing };
  }
  return { action: 'machine_approve', reason: 'low risk and every configured hard gate passed' };
}

export function classifyFeatureRisk(explicitRisk = null, corpus = '') {
  const explicit = ['low', 'medium', 'high'].includes(explicitRisk) ? explicitRisk : null;
  const text = String(corpus).toLowerCase();
  if (
    explicit === 'high' ||
    /\b(auth|oauth|session|billing|payment|money|pii|personal data|migration|schema|delete|drop|encryption|secret|tenant)\b/.test(
      text
    )
  ) {
    return 'high';
  }
  if (
    explicit === 'medium' ||
    /\b(external api|upload|webhook|background job|queue|cache|search|notification)\b/.test(text)
  ) {
    return 'medium';
  }
  // Missing classification is uncertainty, not low risk.
  return explicit === 'low' ? 'low' : 'medium';
}

export function decidePatrolAction(orientation = {}, state = {}, config = {}) {
  if (state.iteration >= state.max_iterations) {
    return { action: 'stop', status: 'blocked', reason: 'max iterations reached' };
  }
  const maxTokens = positiveInt(config.patrol_max_tokens, 0);
  if (maxTokens && nonNegativeNumber(state.usage?.total_tokens) >= maxTokens) {
    return { action: 'stop', status: 'blocked', reason: 'token budget reached' };
  }
  const maxCost = nonNegativeNumber(config.patrol_max_cost_usd);
  if (maxCost && nonNegativeNumber(state.usage?.cost_usd) >= maxCost) {
    return { action: 'stop', status: 'blocked', reason: 'cost budget reached' };
  }
  const maxReviewCycles = positiveInt(config.patrol_max_review_cycles, 3);
  if (String(orientation.sub_step) === '4.5' && (state.review_cycles ?? 0) >= maxReviewCycles) {
    return {
      action: 'stop',
      status: 'blocked',
      reason: `code review exceeded ${maxReviewCycles} patrol cycles`,
    };
  }
  if (orientation.stuck) return { action: 'stop', status: 'blocked', reason: 'Fox STUCK' };
  if (orientation.graph_repair_required) {
    return {
      action: 'execute',
      fresh_context: Boolean(orientation.new_chat_required),
      reason: 'repair graph pre-demo gaps before demo',
    };
  }
  if (orientation.gate_verdict === 'FAIL') {
    return {
      action: 'execute',
      fresh_context: Boolean(orientation.new_chat_required),
      reason: 'repair Fox gate failures before advancing',
    };
  }
  if (orientation.bruce_action === 'block') {
    return { action: 'stop', status: 'blocked', reason: 'Bruce decision required to unblock intent or scope' };
  }
  if (orientation.context_quality === 'POOR' && orientation.new_chat_required) {
    return { action: 'execute', fresh_context: true, reason: 'rotate saturated context' };
  }
  if (
    orientation.bruce_action === 'approve' ||
    orientation.bruce_action === 'commit' ||
    String(orientation.sub_step) === '5' ||
    String(orientation.sub_step) === '5.1'
  ) {
    return {
      action: 'review',
      status: 'awaiting_approval',
      reason: orientation.bruce_action === 'commit' ? 'commit boundary' : 'demo boundary',
    };
  }
  if (['done', 'post_ship'].includes(orientation.phase) && !orientation.next) {
    return { action: 'stop', status: 'completed', reason: 'patrol complete' };
  }
  if (configFlag(config, 'telemetry_required', false) && (state.usage?.unmeasured_runs ?? 0) > 0) {
    return { action: 'stop', status: 'blocked', reason: 'executor omitted required token telemetry' };
  }
  return {
    action: 'execute',
    fresh_context: Boolean(orientation.new_chat_required),
    reason: orientation.next ?? 'next Alfred patrol step',
  };
}

export function updateProgress(state, beforeFingerprint, afterFingerprint) {
  state.iteration += 1;
  if (beforeFingerprint && beforeFingerprint === afterFingerprint) state.no_progress_count += 1;
  else state.no_progress_count = 0;
  state.last_orientation_fingerprint = afterFingerprint ?? beforeFingerprint ?? null;
  if (state.no_progress_count >= 3) {
    state.status = 'blocked';
    state.stop_reason = 'no progress across 3 executor runs';
  }
  return state;
}

export function finalizePatrolRun(projectRoot, state, extra = {}) {
  const summary = {
    schema: 1,
    run_id: state.run_id,
    feature: state.feature,
    benchmark_scenario: state.benchmark_scenario ?? null,
    status: state.status,
    stop_reason: state.stop_reason,
    iterations: state.iteration,
    approvals: state.approvals,
    clarifications: state.clarifications,
    usage: state.usage,
    started_at: state.started_at,
    finished_at: new Date().toISOString(),
    reached_review_boundary: state.status === 'awaiting_approval' || state.status === 'completed',
    ...extra,
  };
  const dir = runtimePaths(projectRoot).benchmarkRuns;
  mkdirSync(dir, { recursive: true });
  writeJsonAtomic(join(dir, `${state.run_id}.json`), summary);
  appendTelemetry(projectRoot, { type: 'patrol_finished', ...summary });
  return summary;
}

export function configFlag(config, key, defaultValue = false) {
  const raw = config?.[key];
  if (raw === undefined || raw === '') return defaultValue;
  return raw === true || raw === 'true' || raw === '1' || raw === 'yes';
}

function positiveInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function nonNegativeNumber(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function staleLock(holder) {
  if (!holder?.pid || !holder?.at) return true;
  try {
    process.kill(Number(holder.pid), 0);
    return false;
  } catch {
    return true;
  }
}

function sameLockHolder(left, right) {
  if (!left || !right) return left === right;
  if (left.token || right.token) return left.token === right.token;
  return left.pid === right.pid && left.at === right.at;
}
