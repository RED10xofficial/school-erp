#!/usr/bin/env node
/**
 * Install Alfred git hooks (pre-commit gatekeeper).
 * Usage: node scripts/alfred-hooks.mjs install|uninstall
 */
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'fs';
import { resolve } from 'path';
import { spawnSync } from 'child_process';

const root = process.cwd();
const MANAGED_MARKER = '# Alfred managed pre-commit wrapper';
const BACKUP_NAME = 'pre-commit.alfred-original';

function gitOutput(args) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', shell: false });
  return result.status === 0 ? result.stdout.trim() : null;
}

const hooksPath = gitOutput(['rev-parse', '--git-path', 'hooks']);
const statePathRaw = gitOutput(['rev-parse', '--git-path', 'alfred-hooks-state.json']);
const hooksDir = hooksPath ? resolve(root, hooksPath) : null;
const hookPath = hooksDir ? resolve(hooksDir, 'pre-commit') : null;
const backupPath = hooksDir ? resolve(hooksDir, BACKUP_NAME) : null;
const statePath = statePathRaw ? resolve(root, statePathRaw) : null;

const hookBody = `#!/bin/sh
${MANAGED_MARKER}
HOOK_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
ORIGINAL="$HOOK_DIR/${BACKUP_NAME}"
if [ -x "$ORIGINAL" ]; then
  "$ORIGINAL" "$@" || exit $?
fi
node scripts/alfred-gate.mjs --strict
`;

const cmd = process.argv[2];

if (cmd === 'install') {
  if (!hooksDir || !statePath) {
    console.error('alfred-hooks: not inside a Git worktree');
    process.exit(1);
  }

  mkdirSync(hooksDir, { recursive: true });
  const alreadyManaged =
    existsSync(hookPath) && readFileSync(hookPath, 'utf8').includes(MANAGED_MARKER);

  if (!alreadyManaged && existsSync(hookPath)) {
    if (existsSync(backupPath)) {
      console.error(`alfred-hooks: refusing to overwrite existing backup: ${backupPath}`);
      process.exit(1);
    }
    renameSync(hookPath, backupPath);
  }

  writeFileSync(hookPath, hookBody, { mode: 0o755 });
  try {
    chmodSync(hookPath, 0o755);
  } catch {
    /* windows */
  }
  writeFileSync(
    statePath,
    `${JSON.stringify(
      {
        version: 1,
        hook_path: hookPath,
        backup_path: existsSync(backupPath) ? backupPath : null,
        prior_core_hooks_path: gitOutput(['config', '--local', '--get', 'core.hooksPath']),
      },
      null,
      2,
    )}\n`,
  );
  console.log(`✅ Installed managed pre-commit wrapper: ${hookPath}`);
  if (existsSync(backupPath)) console.log(`✅ Preserved existing pre-commit: ${backupPath}`);
  console.log('✅ Preserved core.hooksPath');
  console.log('');
  console.log('CI equivalent:');
  console.log('  node scripts/alfred-gate.mjs --verify --strict');
} else if (cmd === 'uninstall') {
  if (!statePath || !existsSync(statePath)) {
    console.log('alfred-hooks: no managed hook state found; nothing changed');
    process.exit(0);
  }

  const state = JSON.parse(readFileSync(statePath, 'utf8'));
  const managedHook = state.hook_path;
  const originalHook = state.backup_path;
  if (
    existsSync(managedHook) &&
    !readFileSync(managedHook, 'utf8').includes(MANAGED_MARKER)
  ) {
    console.error(`alfred-hooks: ${managedHook} was modified; refusing to overwrite it`);
    process.exit(1);
  }

  if (existsSync(managedHook)) unlinkSync(managedHook);
  if (originalHook && existsSync(originalHook)) renameSync(originalHook, managedHook);
  unlinkSync(statePath);
  console.log('✅ Removed Alfred pre-commit wrapper');
  if (originalHook) console.log('✅ Restored existing pre-commit');
  console.log('✅ Preserved core.hooksPath');
} else {
  console.log('Usage: node scripts/alfred-hooks.mjs install|uninstall');
  process.exit(1);
}
