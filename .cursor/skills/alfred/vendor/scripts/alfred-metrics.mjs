#!/usr/bin/env node
/**
 * Alfred token/cost telemetry.
 * Usage:
 *   node scripts/alfred-metrics.mjs --report [--json]
 *   node scripts/alfred-metrics.mjs --record --phase feature_loop --feature F2
 *     --input 1000 --output 300 --cache-read 500 --cache-write 0 --cost 0.02
 */
import { root } from './alfred-lib.mjs';
import {
  appendTelemetry,
  normalizeUsage,
  readTelemetry,
  summarizeTelemetry,
} from './alfred-runtime.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((item) => item.startsWith('--')));
const arg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
};
const json = flags.has('--json');

function record() {
  const usage = normalizeUsage({
    input_tokens: arg('input'),
    output_tokens: arg('output'),
    cache_read_tokens: arg('cache-read'),
    cache_write_tokens: arg('cache-write'),
    total_tokens: arg('total'),
    cost_usd: arg('cost'),
  });
  const event = appendTelemetry(root, {
    type: 'agent_run',
    run_id: arg('run') ?? 'manual',
    iteration: Number(arg('iteration') ?? 0),
    feature: arg('feature'),
    phase: arg('phase') ?? 'unknown',
    sub_step: arg('sub-step'),
    model: arg('model'),
    status: arg('status') ?? 'finished',
    usage,
  });
  console.log(JSON.stringify(event, null, 2));
}

function report() {
  const summary = summarizeTelemetry(readTelemetry(root));
  if (json) {
    console.log(JSON.stringify(summary, null, 2));
    return;
  }
  const totals = summary.totals;
  console.log('Alfred token ledger');
  console.log(`  runs: ${totals.runs} (${Math.round(totals.measurement_coverage * 100)}% measured)`);
  console.log(`  input: ${Math.round(totals.input_tokens)}`);
  console.log(`  output: ${Math.round(totals.output_tokens)}`);
  console.log(`  cache read/write: ${Math.round(totals.cache_read_tokens)} / ${Math.round(totals.cache_write_tokens)}`);
  console.log(`  total: ${Math.round(totals.total_tokens)}`);
  console.log(`  cost: $${totals.cost_usd.toFixed(4)}`);
  for (const [phase, values] of Object.entries(summary.by_phase)) {
    console.log(`  ${phase}: ${values.runs} run(s) · ${Math.round(values.total_tokens)} tokens · $${values.cost_usd.toFixed(4)}`);
  }
}

if (flags.has('--record')) record();
else report();
