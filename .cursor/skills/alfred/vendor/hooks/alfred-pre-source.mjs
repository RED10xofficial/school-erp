#!/usr/bin/env node
/**
 * preToolUse — Fox Lock: PRD required before code; sub-step from nextFeatureSubStep (not yaml lies).
 * Blocks Write/StrReplace/EditNotebook + scaffold Shell commands during planning.
 * bat-signal / nano / benchmark-smoke bypass.
 * Fail-closed when Alfred runtime is installed: empty/malformed stdin → deny protected ops.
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

function alfredRuntimeInstalled() {
  return (
    existsSync(join(process.cwd(), 'scripts/alfred-lib.mjs')) ||
    existsSync(join(process.cwd(), 'project-status.yml'))
  );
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

function looksProtected(tool, path, command) {
  const isShell = /shell|terminal|run_terminal|bash|powershell/i.test(String(tool));
  const isEdit =
    /write|strreplace|searchreplace|editnotebook|\bedit\b|multiedit|applypatch|apply_patch/i.test(String(tool));
  if (!isShell && !isEdit) return false;
  const product =
    /^(src|apps|packages|lib|server|api|cmd|internal)\//.test(path) ||
    /package\.json$/.test(path) ||
    /\.(ts|tsx|js|jsx|py|go|rs|vue|svelte|java|cs|php)$/.test(path);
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
  const infraPath =
    /^(?:\.\/)?(?:\.cursor\/(?:skills\/(?:alfred|impeccable|production-readiness)|hooks(?:\.json)?|rules)|\.agents\/skills\/caveman|scripts\/alfred-|alfred\/)/i;
  const infraShellMutate =
    isShell &&
    infraPath.test(String(command)) &&
    /(?:>>?|\b(?:rm|del|erase|mv|move|cp|copy|set-content|add-content|out-file|tee|echo|printf)\b)/i.test(
      String(command)
    );
  return product || test || scaffoldShell || sourceShell || (isEdit && infraPath.test(path)) || infraShellMutate;
}

function failClosedDeny(reason) {
  if (!alfredRuntimeInstalled() || isBenchmarkSmokeProject()) return allow();
  return deny(reason);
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
  const isEdit =
    /write|strreplace|searchreplace|editnotebook|\bedit\b|multiedit|applypatch|apply_patch/i.test(String(tool));
  if (!isShell && !isEdit) return { permission: 'allow' };

  const infraPath =
    /^(?:\.\/)?(?:\.cursor\/(?:skills\/(?:alfred|impeccable|production-readiness)|hooks(?:\.json)?|rules)|\.agents\/skills\/caveman|scripts\/alfred-|alfred\/)/i;
  const infraShellMutate =
    isShell &&
    infraPath.test(String(command)) &&
    /(?:>>?|\b(?:rm|del|erase|mv|move|cp|copy|set-content|add-content|out-file|tee|echo|printf)\b)/i.test(
      String(command)
    ) &&
    !/^\s*(?:node|yarn|npm|npx|pnpm)\s+[^\n]*scripts\/alfred-[a-z0-9.-]+\.mjs\b/i.test(String(command));
  if ((isEdit && infraPath.test(path)) || infraShellMutate) {
    return {
      permission: 'deny',
      reason:
        'Fox Lock — Alfred infrastructure is read-only. Edit alfred.toml, project-status.yml, or gothamFiles/ — never skills/hooks/scripts/alfred-*.',
    };
  }

  const approvalPath = /gothamFiles\/\.approvals\/(?:F\d+\.(?:demo|client)|CR-\d+\.cr|BS-[a-z0-9-]+\.fix)$/i.test(
    String(path)
  );
  const approvalShell =
    isShell &&
    /gothamFiles\/\.approvals/i.test(String(command)) &&
    /(?:>>?|\b(?:set-content|add-content|out-file|tee|echo|printf)\b)/i.test(String(command)) &&
    !/scripts\/alfred-fox\.mjs\b[^\n]*--(?:demo-approve|client-accept|fix-approve|cr-approve|fix-pending)/i.test(
      String(command)
    );
  if ((isEdit && approvalPath) || approvalShell) {
    return {
      permission: 'deny',
      reason:
        'Fox Lock — approval stamps are Fox-only. After Bruce says I approve, run node scripts/alfred-fox.mjs --demo-approve --feature FN.',
    };
  }

  if (isBenchmarkSmokeProject()) return { permission: 'allow' };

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

  if (protectedOperation && status.phase === 'feature_loop') {
    return {
      permission: 'deny',
      reason:
        'Fox Lock — evaluator unavailable; source and test edits are fail-closed until Alfred scripts load correctly.',
    };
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
  if (!raw) {
    debugLog('empty stdin — fail-closed when Alfred installed');
    return failClosedDeny('Fox Lock — empty hook stdin (fail-closed). Retry the edit.');
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    debugLog('stdin parse failed — fail-closed');
    return failClosedDeny('Fox Lock — malformed hook stdin (fail-closed). Retry the edit.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    debugLog('stdin not a plain object — fail-closed');
    return failClosedDeny('Fox Lock — invalid hook event (fail-closed). Retry the edit.');
  }

  const lib = await loadLib();
  let tool;
  let path;
  let command;
  let pattern = '';

  if (lib?.normalizeCursorPreToolEvent) {
    const normalized = lib.normalizeCursorPreToolEvent(parsed, process.cwd());
    if (!normalized) {
      debugLog('normalize failed — fail-closed for protected shapes');
      tool = String(parsed.tool_name ?? parsed.tool ?? parsed.name ?? '');
      path = extractPath(parsed);
      command = extractCommand(parsed);
      if (looksProtected(tool, path, command)) {
        return deny('Fox Lock — could not normalize tool event (fail-closed). Retry or say Alfred ready.');
      }
      return allow();
    }
    tool = normalized.tool_name;
    path = normalized.path;
    command = normalized.command;
    pattern = normalized.pattern;
  } else {
    tool = String(parsed.tool_name ?? parsed.tool ?? parsed.name ?? '');
    path = extractPath(parsed);
    command = extractCommand(parsed);
    pattern = String(
      (parsed.tool_input ?? parsed.input ?? parsed.arguments ?? {})?.pattern ?? ''
    );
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
    result = evaluate({ tool, path, command, pattern });
  } catch (err) {
    debugLog(`evaluate threw: ${err?.message ?? err}`);
    const fallback = fallbackLock(tool, path, command, readStatusFallback());
    if (fallback.permission === 'deny') deny(fallback.reason);
    // Evaluator crashed — fail-closed on protected paths
    if (looksProtected(tool, path, command)) {
      return deny('Fox Lock — evaluator error (fail-closed). Fix Alfred scripts or retry.');
    }
    return allow();
  }

  if (result.permission === 'deny') deny(result.reason);
  return allow();
}

main().catch((err) => {
  debugLog(`main catch: ${err?.message ?? err}`);
  if (alfredRuntimeInstalled() && !isBenchmarkSmokeProject()) {
    deny('Fox Lock — hook failure (fail-closed). Retry the edit.');
    return;
  }
  allow();
});
