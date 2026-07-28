#!/usr/bin/env node
/**
 * Wayne Enterprises bootstrap — thin wrapper around skill installer.
 * Usage: node scripts/alfred-bootstrap.mjs
 *
 * In consumer projects: node .cursor/skills/alfred/install.mjs --install
 * In this source repo: node alfred/deploy.mjs --target /path/to/test-project
 */
import { existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const bundleInstall = join(projectRoot, 'alfred/.cursor/skills/alfred/install.mjs');
const installed = join(projectRoot, '.cursor/skills/alfred/install.mjs');
const installPath = existsSync(installed) ? installed : bundleInstall;

if (!existsSync(installPath)) {
  console.error('Alfred skill missing — rebuild bundle or deploy into a test project first.');
  console.error('  node scripts/alfred-build-bundle.mjs');
  console.error('  node alfred/deploy.mjs --target /path/to/test-project');
  process.exit(1);
}

const result = spawnSync(process.execPath, [installPath, '--install'], {
  cwd: projectRoot,
  stdio: 'inherit',
});
process.exit(result.status ?? 1);