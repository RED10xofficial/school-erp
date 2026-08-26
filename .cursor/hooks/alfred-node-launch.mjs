#!/usr/bin/env node
/** Alfred hook launcher — uses Node path captured at install (nvm/fnm-safe). */
import { readFileSync, existsSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';

const launcherDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(launcherDir, '..', '..');
const cfgPath = join(root, '.cursor/bin/node-path.json');
let nodeBin = process.execPath;
try {
  if (existsSync(cfgPath)) {
    const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'));
    if (cfg.node && existsSync(cfg.node)) nodeBin = cfg.node;
  }
} catch {
  /* use process.execPath */
}

const rel = process.argv[2];
if (!rel) process.exit(1);
const target = join(root, rel);
const r = spawnSync(nodeBin, [target], { cwd: root, encoding: 'utf8', stdio: 'inherit' });
process.exit(r.status ?? 1);
