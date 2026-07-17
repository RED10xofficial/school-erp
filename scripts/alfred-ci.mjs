#!/usr/bin/env node
/**
 * Alfred source repo CI — verify skills source, portable bundle, scaffold, and gate.
 * Usage: node scripts/alfred-ci.mjs [--verify] [--strict]
 *
 * Gate verify runs automatically whenever project-status.yml is present;
 * --verify and --strict are additive (strict mode on top of verify).
 */
import { spawnSync } from 'child_process';
import { existsSync } from 'fs';
import { join } from 'path';

const root = process.cwd();
const strict = process.argv.includes('--strict');

function run(script, extra = []) {
  const r = spawnSync(process.execPath, [join('scripts', script), ...extra], {
    cwd: root,
    encoding: 'utf8',
    shell: false,
    stdio: 'inherit',
  });
  return r.status ?? 1;
}

const skillSrc = join(root, 'skills/.cursor/skills/alfred/SKILL.md');
if (!existsSync(skillSrc)) {
  console.error('alfred-ci: skills source missing at skills/.cursor/skills/alfred/');
  process.exit(1);
}

let code = 0;
code = Math.max(code, run('alfred-build-bundle.mjs', ['--check']));
code = Math.max(code, run('alfred-audit-smoke.mjs'));
code = Math.max(code, run('alfred-runtime-smoke.mjs'));
code = Math.max(code, run('alfred-quality-smoke.mjs'));
code = Math.max(code, run('alfred-benchmark-smoke.mjs'));
code = Math.max(code, run('alfred-benchmark.mjs', ['--check-baseline']));
code = Math.max(code, run('alfred-scaffold-smoke.mjs'));
code = Math.max(code, run('alfred-patrol-resume-smoke.mjs'));

const bundleSkill = join(root, 'alfred/.cursor/skills/alfred/SKILL.md');
if (!existsSync(bundleSkill)) {
  console.error('alfred-ci: portable bundle missing — run node scripts/alfred-build-bundle.mjs');
  process.exit(1);
}

// Gate verify runs whenever project-status.yml exists — not only when --verify is passed.
if (existsSync(join(root, 'project-status.yml'))) {
  code = Math.max(code, run('alfred-gate.mjs', ['--verify']));
  if (strict) code = Math.max(code, run('alfred-gate.mjs', ['--strict']));
} else {
  console.log('alfred-ci: gate verify skipped (no project-status.yml)');
}

console.log('alfred-ci: source skills OK · portable alfred/ bundle present');
process.exit(code);
