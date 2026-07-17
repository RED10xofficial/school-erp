#!/usr/bin/env node
/**
 * Install Alfred git hooks (pre-commit gatekeeper).
 * Usage: node scripts/alfred-hooks.mjs install|uninstall
 */
import { existsSync, mkdirSync, writeFileSync, unlinkSync, chmodSync } from 'fs';
import { join } from 'path';
import { spawnSync } from 'child_process';

const root = process.cwd();
const hooksDir = join(root, '.githooks');
const hookPath = join(hooksDir, 'pre-commit');

const hookBody = `#!/bin/sh
# Alfred Gatekeeper — blocks commit when gates FAIL (or CONCERNS in strict mode)
node scripts/alfred-gate.mjs --strict
`;

const cmd = process.argv[2];

if (cmd === 'install') {
  mkdirSync(hooksDir, { recursive: true });
  writeFileSync(hookPath, hookBody, { mode: 0o755 });
  try {
    chmodSync(hookPath, 0o755);
  } catch {
    /* windows */
  }
  console.log('✅ Installed .githooks/pre-commit');

  const git = spawnSync('git', ['config', 'core.hooksPath', '.githooks'], {
    cwd: root,
    encoding: 'utf8',
    shell: false,
  });
  if ((git.status ?? 1) === 0) {
    console.log('✅ git config core.hooksPath .githooks');
  } else {
    console.log('');
    console.log('Enable (once per clone):');
    console.log('  git config core.hooksPath .githooks');
  }
  console.log('');
  console.log('CI equivalent:');
  console.log('  node scripts/alfred-gate.mjs --verify --strict');
} else if (cmd === 'uninstall') {
  if (existsSync(hookPath)) unlinkSync(hookPath);
  spawnSync('git', ['config', '--unset', 'core.hooksPath'], { cwd: root, shell: false });
  console.log('✅ Removed .githooks/pre-commit and unset core.hooksPath');
} else {
  console.log('Usage: node scripts/alfred-hooks.mjs install|uninstall');
  process.exit(1);
}
