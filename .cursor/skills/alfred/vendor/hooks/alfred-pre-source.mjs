#!/usr/bin/env node
/**
 * preToolUse — Fox Lock: PRD required before code; sub-step from nextFeatureSubStep (not yaml lies).
 * Blocks Write/StrReplace/EditNotebook + scaffold Shell commands during planning.
 * bat-signal / nano bypass. Import errors on product paths → deny (fail closed).
 */
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';

async function readStdin() {
  if (process.stdin.isTTY) return '';
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

function allow() {
  console.log(JSON.stringify({ permission: 'allow' }));
  process.exit(0);
}

function deny(message) {
  console.log(JSON.stringify({ permission: 'deny', user_message: message, agent_message: message }));
  process.exit(0);
}

function extractPath(input) {
  const ti = input.tool_input ?? input.input ?? input.arguments ?? {};
  return String(ti.path ?? ti.file_path ?? ti.target_notebook ?? '').replace(/\\/g, '/');
}

function extractCommand(input) {
  const ti = input.tool_input ?? input.input ?? input.arguments ?? {};
  return String(ti.command ?? ti.cmd ?? ti.script ?? '');
}

function readStatusFallback() {
  const statusPath = join(process.cwd(), 'project-status.yml');
  if (!existsSync(statusPath)) return null;
  const text = readFileSync(statusPath, 'utf8');
  const trim = (s) => (s ?? '').replace(/\r/g, '').trim();
  const phase = trim(text.match(/^current_phase:\s*["']?([^"'\n#]+)["']?/m)?.[1]);
  const feature = trim(text.match(/^current_feature:\s*["']?([^"'\n#]+)["']?/m)?.[1]);
  const track = trim(text.match(/^\s+track:\s*(\S+)/m)?.[1]) || 'gotham';
  return { phase: phase || null, feature: feature || null, track, text };
}

/** Minimal deny when alfred-lib unavailable — planning phases + obvious product paths. */
function fallbackLock(tool, path, command, status) {
  const isShell = /shell|terminal|run_terminal|bash|powershell/i.test(String(tool));
  const isEdit = /Write|StrReplace|EditNotebook/i.test(String(tool));
  if (!isShell && !isEdit) return { permission: 'allow' };

  const planning = ['discovery', 'prd', 'architecture', 'design_system'];
  const product =
    /^(src|apps|packages|lib|server|api|cmd|internal)\//.test(path) ||
    /package\.json$/.test(path) ||
    /\.(ts|tsx|js|jsx|py|go|rs|vue|svelte)$/.test(path);
  const test = /\.(test|spec)\./i.test(path) || /^(tests|test|__tests__|e2e)\//.test(path);
  const scaffoldShell =
    isShell &&
    /\b(npm\s+create|npx\s+create-|yarn\s+create|alfred-scaffold|mkdir[^\n]*(apps|src))\b/i.test(
      String(command)
    );

  if (!status) {
    if (product || test || scaffoldShell) {
      return { permission: 'deny', reason: 'Fox Lock — Alfred scripts missing or PRD incomplete. Say Alfred ready.' };
    }
    return { permission: 'allow' };
  }

  if (status.track === 'bat-signal' || status.track === 'nano') return { permission: 'allow' };

  if (planning.includes(status.phase) && (product || test || scaffoldShell)) {
    return {
      permission: 'deny',
      reason: `Fox Lock — complete PRD phase before code (currently ${status.phase}).`,
    };
  }

  if ((product || test || scaffoldShell) && status.phase !== 'feature_loop') {
    return { permission: 'deny', reason: 'Fox Lock — PRD and cave PASS required before code.' };
  }

  return { permission: 'allow' };
}

async function loadEvaluate() {
  const libPath = join(process.cwd(), 'scripts/alfred-lib.mjs');
  if (!existsSync(libPath)) return null;
  try {
    const mod = await import(pathToFileURL(libPath).href);
    return mod.evaluateFoxPreToolLock ?? null;
  } catch {
    return null;
  }
}

let input = {};
try {
  const raw = await readStdin();
  if (raw.trim()) input = JSON.parse(raw);
} catch {
  allow();
}

const tool = String(input.tool_name ?? input.tool ?? input.name ?? '');
const path = extractPath(input);
const command = extractCommand(input);

const evaluate = await loadEvaluate();
if (!evaluate) {
  const status = readStatusFallback();
  const result = fallbackLock(tool, path, command, status);
  if (result.permission === 'deny') deny(result.reason);
  allow();
}

const result = evaluate({ tool, path, command });
if (result.permission === 'deny') deny(result.reason);
allow();
