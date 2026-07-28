#!/usr/bin/env node
/**
 * postToolUse — Fox Lock: verify reminder after feature_loop source edits (sub-steps 3/4).
 * Hard blocks live in alfred-pre-source.mjs (preToolUse).
 * laptop_mode: skip per-edit verify/orient during scaffold (demo still runs full verify).
 */
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';
import { spawnSync } from 'child_process';

function extractPath(input) {
  const ti = input.tool_input ?? input.input ?? input.arguments ?? {};
  return String(ti.path ?? ti.file_path ?? ti.target_notebook ?? '').replace(/\\/g, '/');
}

function isProductSourcePath(path) {
  if (!path) return false;
  const norm = path.replace(/\\/g, '/');
  if (norm === 'package.json' || norm.endsWith('/package.json')) return true;
  if (/^(src|lib|server|api|apps|packages)\//.test(norm)) return true;
  return /\.(java|ts|tsx|js|jsx|py|go|rs|vue|svelte)$/.test(norm);
}

function readStatusPhase() {
  const statusPath = join(process.cwd(), 'project-status.yml');
  if (!existsSync(statusPath)) return { phase: null, feature: null, hasStatus: false, text: '' };
  const text = readFileSync(statusPath, 'utf8');
  const trim = (s) => (s ?? '').replace(/\r/g, '').trim();
  const phase = trim(text.match(/^current_phase:\s*["']?([^"'\n#]+)["']?/m)?.[1]) || null;
  const feature = trim(text.match(/^current_feature:\s*["']?([^"'\n#]+)["']?/m)?.[1]) || null;
  return { phase, feature, hasStatus: true, text };
}

function featureBlock(text, fid) {
  const blockRe = new RegExp(`- id:\\s*${fid}[\\s\\S]*?(?=\\n  - id:|\\nfeatures:\\s*\\[\\]|$)`, 'm');
  return text.match(blockRe)?.[0] ?? '';
}

function readFeatureSubStep(text, feature) {
  if (!feature || feature === 'null') return null;
  const block = featureBlock(text, feature);
  if (!block) return null;
  if (/backend:\s*true/m.test(block) && !/observability:\s*true/m.test(block)) return '3';
  if (/frontend:\s*true/m.test(block) && !/code_review:\s*true/m.test(block)) return '4';
  if (!/backend:\s*true/m.test(block)) return null;
  return '3';
}

async function loadLaptopSkip(phase, feature, text, subStep) {
  const libPath = join(process.cwd(), 'scripts/alfred-lib.mjs');
  if (!existsSync(libPath)) return false;
  try {
    const mod = await import(pathToFileURL(libPath).href);
    const config = mod.readAlfredConfig();
    return mod.laptopModeSkipsHookVerify(config, phase, subStep, text, feature);
  } catch {
    return false;
  }
}

let input = {};
try {
  const raw = readFileSync(0, 'utf8').trim();
  if (raw) input = JSON.parse(raw);
} catch {
  console.log('{}');
  process.exit(0);
}

const tool = String(input.tool_name ?? input.tool ?? input.name ?? '');
if (!/Write|StrReplace|EditNotebook/i.test(tool)) {
  console.log('{}');
  process.exit(0);
}

const path = extractPath(input);
if (!path || !isProductSourcePath(path)) {
  console.log('{}');
  process.exit(0);
}

const { phase, feature, hasStatus, text } = readStatusPhase();
if (!hasStatus || phase !== 'feature_loop' || !feature || feature === 'null') {
  console.log('{}');
  process.exit(0);
}

const subStep = readFeatureSubStep(text, feature);
if (!subStep || !['3', '4'].includes(subStep)) {
  console.log('{}');
  process.exit(0);
}

const skipHeavy = await loadLaptopSkip(phase, feature, text, subStep);
if (skipHeavy) {
  console.log(
    JSON.stringify({
      additional_context: `Laptop mode — skipped per-edit verify @ ${path.split('/').pop()}; run Fox verify before demo.`,
    })
  );
  process.exit(0);
}

const verify = spawnSync(
  process.execPath,
  ['scripts/alfred-gate.mjs', '--verify', '--feature', feature, '--json'],
  { cwd: process.cwd(), encoding: 'utf8', timeout: 120000 }
);

let line = `Fox Lock — source edit @ ${path.split('/').pop()} — run verify before Receipt PASS`;
if (verify.stdout?.trim()) {
  try {
    const result = JSON.parse(verify.stdout);
    line = `Fox Lock verify ${result.verdict} after ${path.split('/').pop()} — ${result.items?.[0]?.message ?? 'see verify-last.json'}`;
    if (result.verdict === 'FAIL') line += ' — fix before claiming Gate PASS';
  } catch {
    /* keep default */
  }
}

spawnSync(process.execPath, ['scripts/alfred-fox.mjs', '--orient', '--recompute', '--quiet'], {
  cwd: process.cwd(),
  encoding: 'utf8',
  timeout: 30000,
});

console.log(JSON.stringify({ additional_context: line }));
