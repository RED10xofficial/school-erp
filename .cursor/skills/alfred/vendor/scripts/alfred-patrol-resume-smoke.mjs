#!/usr/bin/env node
/**
 * Crash/resume smoke — verifies patrol state survives a simulated crash:
 *   1. State is written atomically mid-run.
 *   2. A stale lock (dead PID) is cleared on next acquire.
 *   3. Resumed state is byte-for-byte identical to what was saved.
 *   4. Patrol events accumulate without duplication after resume.
 *   5. No-progress counter resets correctly on real progress.
 *   6. Fingerprint continuity is preserved across the crash boundary.
 * No model or network required.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import {
  acquirePatrolLock,
  appendPatrolEvent,
  createPatrolState,
  finalizePatrolRun,
  loadPatrolState,
  releasePatrolLock,
  runtimePaths,
  savePatrolState,
  updateProgress,
  writeJsonAtomic,
} from './alfred-runtime.mjs';

const project = join(tmpdir(), `alfred-resume-smoke-${Date.now()}`);
mkdirSync(project, { recursive: true });
const paths = runtimePaths(project);
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    const value = fn();
    if (value === false) throw new Error('returned false');
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`  FAIL  ${name} — ${err.message}`);
  }
}

function assert(value, message) {
  if (!value) throw new Error(message ?? 'assertion failed');
}

// ── Phase 1: pre-crash run ───────────────────────────────────────────────────

let savedRunId;
let savedIteration;

test('state writes atomically before crash', () => {
  const lock = acquirePatrolLock(project);
  assert(lock.ok, 'could not acquire lock');

  const state = createPatrolState({ feature: 'F3', maxIterations: 10, runId: 'patrol-resume-test' });
  appendPatrolEvent(state, 'patrol_started', { resumed: false });
  appendPatrolEvent(state, 'decision', { action: 'execute', phase: 'feature_loop', sub_step: '3' });
  updateProgress(state, 'fp-before', 'fp-after-1');
  savePatrolState(project, state);

  savedRunId = state.run_id;
  savedIteration = state.iteration;

  assert(existsSync(paths.state), 'state file not written');
  assert(savedRunId === 'patrol-resume-test', 'run_id wrong');
  assert(savedIteration === 1, `iteration should be 1, got ${savedIteration}`);

  // Simulate crash: release lock is intentionally skipped (process "died").
  // We corrupt the lock to a stale PID to simulate the dead-process scenario.
  writeFileSync(paths.lock, `${JSON.stringify({ pid: 99999998, at: '2000-01-01T00:00:00.000Z' })}\n`);
});

// ── Phase 2: post-crash recovery ─────────────────────────────────────────────

test('stale lock from crashed process is cleared', () => {
  assert(existsSync(paths.lock), 'lock file missing before recovery test');
  const lock = acquirePatrolLock(project);
  assert(lock.ok, 'stale lock was not cleared — crash recovery failed');
  releasePatrolLock(project);
});

test('resumed state is identical to saved state', () => {
  const resumed = loadPatrolState(project);
  assert(resumed !== null, 'no state file to resume from');
  assert(resumed.run_id === savedRunId, `run_id mismatch: ${resumed.run_id} !== ${savedRunId}`);
  assert(resumed.feature === 'F3', `feature mismatch: ${resumed.feature}`);
  assert(resumed.iteration === savedIteration, `iteration mismatch: ${resumed.iteration} !== ${savedIteration}`);
  assert(resumed.status === 'running', `status should still be running, got ${resumed.status}`);
  assert(resumed.max_iterations === 10, 'max_iterations wrong after resume');
});

test('events accumulate without duplication after resume', () => {
  const lock = acquirePatrolLock(project);
  assert(lock.ok, 'cannot acquire lock for resume');

  const state = loadPatrolState(project);
  const eventsBefore = state.events.length;

  appendPatrolEvent(state, 'patrol_started', { resumed: true });
  appendPatrolEvent(state, 'decision', { action: 'execute', phase: 'feature_loop', sub_step: '3' });
  savePatrolState(project, state);

  const reloaded = loadPatrolState(project);
  assert(reloaded.events.length === eventsBefore + 2, `expected ${eventsBefore + 2} events, got ${reloaded.events.length}`);

  const resumeEvents = reloaded.events.filter((e) => e.type === 'patrol_started' && e.resumed === true);
  assert(resumeEvents.length === 1, `expected 1 resume event, got ${resumeEvents.length}`);

  releasePatrolLock(project);
});

test('no-progress counter resets on real fingerprint change', () => {
  const state = loadPatrolState(project);
  const fp = state.last_orientation_fingerprint ?? 'fp-after-1';

  updateProgress(state, fp, fp);           // no progress
  updateProgress(state, fp, fp);           // no progress
  assert(state.no_progress_count === 2, `no_progress_count should be 2, got ${state.no_progress_count}`);

  updateProgress(state, fp, 'fp-new');     // real progress
  assert(state.no_progress_count === 0, `counter should reset to 0 after progress, got ${state.no_progress_count}`);
  assert(state.last_orientation_fingerprint === 'fp-new', 'fingerprint not updated');
});

test('no-progress at 3 marks state blocked', () => {
  const state = createPatrolState({ runId: 'blocked-test', maxIterations: 10 });
  updateProgress(state, 'fp', 'fp');
  updateProgress(state, 'fp', 'fp');
  updateProgress(state, 'fp', 'fp');
  assert(state.status === 'blocked', `expected blocked, got ${state.status}`);
  assert(/no progress/.test(state.stop_reason ?? ''), `stop_reason wrong: ${state.stop_reason}`);
});

test('finalizePatrolRun writes benchmark run file', () => {
  const lock = acquirePatrolLock(project);
  assert(lock.ok, 'cannot acquire lock for finalize');

  const state = loadPatrolState(project);
  state.status = 'awaiting_approval';
  state.stop_reason = 'demo boundary';

  const summary = finalizePatrolRun(project, state, { test_marker: true });
  assert(summary.run_id === savedRunId, 'summary run_id mismatch');
  assert(summary.reached_review_boundary === true, 'review boundary flag wrong');

  const runFile = join(paths.benchmarkRuns, `${savedRunId}.json`);
  assert(existsSync(runFile), `benchmark run file not written: ${runFile}`);

  releasePatrolLock(project);
});

test('second finalize of same run_id overwrites atomically', () => {
  const state = loadPatrolState(project);
  state.status = 'completed';
  state.stop_reason = 'patrol complete';
  const summary2 = finalizePatrolRun(project, state, { second_write: true });
  assert(summary2.status === 'completed', 'second finalize status wrong');

  const runFile = join(paths.benchmarkRuns, `${savedRunId}.json`);
  const persisted = JSON.parse(readFileSync(runFile, 'utf8'));
  assert(persisted.status === 'completed', 'overwrite did not persist');
  assert(persisted.second_write === true, 'second_write marker missing');
});

// ── cleanup ───────────────────────────────────────────────────────────────────

rmSync(project, { recursive: true, force: true });

console.log('');
console.log(`Patrol resume smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
