#!/usr/bin/env node
/**
 * preToolUse — Fox Lock: PRD required before code; sub-step from nextFeatureSubStep (not yaml lies).
 * Blocks Write/StrReplace/EditNotebook + scaffold Shell commands during planning.
 * bat-signal / nano / benchmark-smoke bypass. Malformed stdin → allow (fail open).
 */
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';

function readStdinSync() {
  if (process.stdin.isTTY) return '';
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function allow(extra = {}) {
  console.log(JSON.stringify({ permission: 'allow', ...extra }));
  process.exit(0);
}

function deny(message) {
  console.log(JSON.stringify({ permission: 'deny', user_message: message, agent_message: message }));
  process.exit(0);
}

function debugLog(message) {
  if (process.env.ALFRED_HOOK_DEBUG === '1') console.error(`[alfred-pre-source] ${message}`);
}

function isBenchmarkSmokeProject() {
  return (
    existsSync(join(process.cwd(), 'PROMPT-RUN.md')) && existsSync(join(process.cwd(), 'BRIEF.md'))
  );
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
  if (isBenchmarkSmokeProject()) return { permission: 'allow' };

  const isShell = /shell|terminal|run_terminal|bash|powershell/i.test(String(tool));
  const isEdit = /write|strreplace|editnotebook|applypatch|apply_patch/i.test(String(tool));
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
  const sourceShell =
    isShell &&
    /(?:^|[\s"'`])(?:src|apps|packages|lib|server|api|cmd|internal|tests?|__tests__)[\\/]|package\.json|\.(?:ts|tsx|js|jsx|py|go|rs|vue|svelte)\b/i.test(
      String(command)
    ) &&
    /(?:^|\s)(?:rm|del|erase|mv|move|cp|copy|mkdir|ni|new-item|set-content|add-content|out-file|tee)\b|>>?|&&|\|\s*(?:tee|set-content|out-file)\b/i.test(
      String(command)
    );
  const protectedOperation = product || test || scaffoldShell || sourceShell;

  if (!status) {
    if (protectedOperation) {
      return { permission: 'deny', reason: 'Fox Lock — Alfred scripts missing or PRD incomplete. Say Alfred ready.' };
    }
    return { permission: 'allow' };
  }

  if (status.track === 'bat-signal' || status.track === 'nano') return { permission: 'allow' };

  if (planning.includes(status.phase) && protectedOperation) {
    return {
      permission: 'deny',
      reason: `Fox Lock — complete PRD phase before code (currently ${status.phase}).`,
    };
  }

  if (protectedOperation && status.phase !== 'feature_loop') {
    return { permission: 'deny', reason: 'Fox Lock — PRD and cave PASS required before code.' };
  }

  return { permission: 'allow' };
}

async function loadLib() {
  const libPath = join(process.cwd(), 'scripts/alfred-lib.mjs');
  if (!existsSync(libPath)) return null;
  try {
    return await import(pathToFileURL(libPath).href);
  } catch {
    return null;
  }
}

async function main() {
  const raw = readStdinSync().trim();
  if (!raw) return allow();

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    debugLog('stdin parse failed');
    return allow();
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    debugLog('stdin not a plain object');
    return allow();
  }

  const lib = await loadLib();
  let tool;
  let path;
  let command;

  if (lib?.normalizeCursorPreToolEvent) {
    const normalized = lib.normalizeCursorPreToolEvent(parsed, process.cwd());
    if (!normalized) {
      debugLog('normalize failed');
      return allow();
    }
    tool = normalized.tool_name;
    path = normalized.path;
    command = normalized.command;
  } else {
    tool = String(parsed.tool_name ?? parsed.tool ?? parsed.name ?? '');
    path = extractPath(parsed);
    command = extractCommand(parsed);
  }

  const evaluate = lib?.evaluateFoxPreToolLock ?? null;
  if (!evaluate) {
    const status = readStatusFallback();
    const result = fallbackLock(tool, path, command, status);
    if (result.permission === 'deny') deny(result.reason);
    return allow();
  }

  let result;
  try {
    result = evaluate({ tool, path, command });
  } catch {
    const fallback = fallbackLock(tool, path, command, readStatusFallback());
    if (fallback.permission === 'deny') deny(fallback.reason);
    return allow();
  }

  if (result.permission === 'deny') deny(result.reason);
  return allow();
}

main().catch(() => allow());
