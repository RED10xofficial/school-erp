#!/usr/bin/env node
/**
 * Reference patrol executor — wires alfred-patrol.mjs to the Cursor SDK agent API.
 *
 * Interface contract (alfred-patrol.mjs calls this as a shell command):
 *
 *   STDIN   — patrol prompt (markdown, one bounded Alfred step)
 *   STDOUT  — optionally: ALFRED_RESULT <json>  on its own line, OR a valid JSON object
 *             The patrol driver also checks ALFRED_RESULT_FILE for structured output.
 *
 *   Exit 0  — step dispatched/completed successfully
 *   Exit 1  — hard failure; patrol will stop
 *
 *   Environment variables set by alfred-patrol.mjs:
 *     ALFRED_RUN_ID          — current patrol run UUID
 *     ALFRED_FEATURE         — active feature ID (e.g. F2)
 *     ALFRED_PHASE           — current phase string
 *     ALFRED_SUB_STEP        — current sub-step string
 *     ALFRED_PROMPT_FILE     — absolute path to the saved prompt markdown
 *     ALFRED_RESULT_FILE     — absolute path where this executor should write result JSON
 *     ALFRED_FRESH_CONTEXT   — '1' if Fox requests a fresh chat context
 *
 * Result JSON written to ALFRED_RESULT_FILE (all fields optional):
 *   { status: 'ok'|'error', usage: { input_tokens, output_tokens, cost_usd }, error?: string }
 *
 * Usage:
 *   node scripts/alfred-patrol.mjs --executor "node scripts/alfred-patrol-executor-example.mjs"
 *
 * Or in custom.toml:
 *   patrol_executor_command = "node scripts/alfred-patrol-executor-example.mjs"
 *
 * ponytail: this uses @cursor/sdk which must be installed (`npm i @cursor/sdk`).
 *   Upgrade path: swap the SDK call for any CLI that accepts a prompt on stdin
 *   (e.g. `cursor --headless`, a raw API call, or another agent runner).
 */

import { readFileSync, writeFileSync } from 'fs';
import { createInterface } from 'readline';

const resultFile = process.env.ALFRED_RESULT_FILE;
const runId = process.env.ALFRED_RUN_ID ?? 'unknown';
const feature = process.env.ALFRED_FEATURE ?? '';
const subStep = process.env.ALFRED_SUB_STEP ?? '';

function writeResult(payload) {
  if (resultFile) {
    try {
      writeFileSync(resultFile, JSON.stringify(payload, null, 2));
    } catch {
      /* non-fatal */
    }
  }
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return chunks.join('');
}

async function main() {
  const prompt = await readStdin();

  // ── Cursor SDK path ──────────────────────────────────────────────────────
  // Requires: npm install @cursor/sdk  (in scripts/ or project root)
  // The SDK is not bundled with Alfred to avoid pinning a version.
  let Agent;
  try {
    ({ Agent } = await import('@cursor/sdk'));
  } catch {
    writeResult({ status: 'error', error: '@cursor/sdk not installed — run: npm i @cursor/sdk' });
    process.stderr.write('[alfred-patrol-executor] @cursor/sdk not found. Install it or swap this executor for your own.\n');
    process.exit(1);
  }

  const run = Agent.create({ systemPrompt: 'You are Alfred Pennyworth. Follow the patrol prompt exactly.' });
  let inputTokens = 0;
  let outputTokens = 0;

  try {
    for await (const msg of run.stream(prompt)) {
      if (msg.type === 'usage') {
        inputTokens += msg.inputTokens ?? 0;
        outputTokens += msg.outputTokens ?? 0;
      }
    }
  } catch (err) {
    writeResult({ status: 'error', error: String(err?.message ?? err) });
    process.exit(1);
  }

  writeResult({
    status: 'ok',
    run_id: runId,
    feature,
    sub_step: subStep,
    usage: { input_tokens: inputTokens, output_tokens: outputTokens },
  });
}

main().catch((err) => {
  writeResult({ status: 'error', error: String(err?.message ?? err) });
  process.exit(1);
});
