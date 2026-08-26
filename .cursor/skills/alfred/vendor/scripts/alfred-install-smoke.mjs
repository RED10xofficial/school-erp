#!/usr/bin/env node
/**
 * Install.mjs smoke tests — root resolution, ignore merge, brownfield detection, gate deps.
 */
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'fs';
import { join, dirname } from 'path';
import { tmpdir } from 'os';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoSkillRoot = join(repoRoot, 'skills/.cursor/skills/alfred');

function runInstall(cwd, extraArgs = []) {
  const installScript = join(cwd, '.cursor/skills/alfred/install.mjs');
  return spawnSync(process.execPath, [installScript, '--install', '--json', ...extraArgs], {
    cwd,
    encoding: 'utf8',
    timeout: 180000,
    env: { ...process.env, CI: '1' },
  });
}

function copyTree(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const name of readdirSync(src)) {
    const from = join(src, name);
    const to = join(dest, name);
    if (existsSync(from) && statSync(from).isDirectory()) copyTree(from, to);
    else {
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(from, to);
    }
  }
}

function copyMinimalSkill(destRoot) {
  const from = repoSkillRoot;
  const to = join(destRoot, '.cursor/skills/alfred');
  mkdirSync(to, { recursive: true });
  for (const name of ['SKILL.md', 'install.mjs']) {
    copyFileSync(join(from, name), join(to, name));
  }
  const vendorFrom = join(from, 'vendor');
  const vendorTo = join(to, 'vendor');
  mkdirSync(vendorTo, { recursive: true });
  for (const rel of ['hooks.json', 'bat-signal.mjs']) {
    const src = join(vendorFrom, rel);
    if (!existsSync(src)) continue;
    const dst = join(vendorTo, rel);
    mkdirSync(join(dst, '..'), { recursive: true });
    copyFileSync(src, dst);
  }
  for (const sub of ['hooks', 'scripts', 'skills', 'agents', 'commands']) {
    const srcDir = join(vendorFrom, sub);
    if (!existsSync(srcDir)) continue;
    copyTree(srcDir, join(vendorTo, sub));
  }
  for (const rel of [
    'ponytail.mdc',
    'alfred-voice.mdc',
    'code-structure.mdc',
    'secrets-safety.mdc',
    'gate-honesty.mdc',
  ]) {
    const src = join(vendorFrom, rel);
    if (!existsSync(src)) continue;
    copyFileSync(src, join(vendorTo, rel));
  }
  const templatesFrom = join(from, 'templates');
  const templatesTo = join(to, 'templates');
  mkdirSync(templatesTo, { recursive: true });
  for (const name of [
    '.gitignore.stub',
    '.cursorignore.stub',
    'project-status.yml.stub',
    'alfred.toml.stub',
    'alfred-project.mdc.stub',
    'CONSTITUTION.md.stub',
  ]) {
    copyFileSync(join(templatesFrom, name), join(templatesTo, name));
  }
}

const project = join(tmpdir(), `alfred-install-smoke-${Date.now()}`);

function test(name, fn) {
  try {
    fn();
    console.log(`  ok  ${name}`);
    return true;
  } catch (err) {
    console.error(`  FAIL ${name}: ${err.message}`);
    return false;
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

let passed = 0;
let failed = 0;

function record(ok) {
  if (ok) passed += 1;
  else failed += 1;
}

mkdirSync(project, { recursive: true });

record(
  test('seedIgnoreFile merges Alfred patterns when node_modules already present', () => {
    const isolated = join(project, 'ignore-merge');
    mkdirSync(isolated, { recursive: true });
    writeFileSync(join(isolated, '.gitignore'), 'node_modules/\n');
    copyMinimalSkill(isolated);
    const r = runInstall(isolated);
    assert(r.status === 0, `install failed: ${r.stderr || r.stdout}`);
    const gitignore = readFileSync(join(isolated, '.gitignore'), 'utf8');
    assert(gitignore.includes('.cursor/bin/cbm/'), 'missing CBM gitignore pattern');
    assert(gitignore.includes('.env'), 'missing .env gitignore pattern');
  }),
);

record(
  test('stub FEATURE_LIST does not block RETROFIT on brownfield install', () => {
    const isolated = join(project, 'brownfield-stub-fl');
    mkdirSync(join(isolated, 'src'), { recursive: true });
    writeFileSync(join(isolated, 'src/a.ts'), 'export const a = 1\n');
    writeFileSync(join(isolated, 'src/b.ts'), 'export const b = 2\n');
    writeFileSync(join(isolated, 'src/c.ts'), 'export const c = 3\n');
    mkdirSync(join(isolated, 'gothamFiles/docs'), { recursive: true });
    writeFileSync(join(isolated, 'gothamFiles/docs/FEATURE_LIST.md'), '# TODO\nplaceholder only\n');
    copyMinimalSkill(isolated);
    const r = runInstall(isolated);
    assert(r.status === 0, `install failed: ${r.stderr || r.stdout}`);
    const payload = JSON.parse(r.stdout);
    const statusAction = payload.actions?.find((a) => a.item === 'status')?.action;
    assert(
      statusAction === 'created-retrofit' || statusAction === 'retrofit-mode',
      `expected RETROFIT status, got ${statusAction}`,
    );
    const status = readFileSync(join(isolated, 'project-status.yml'), 'utf8');
    assert(/^mode:\s*RETROFIT/m.test(status), 'project-status mode not RETROFIT');
  }),
);

record(
  test('install fails when gate-core yaml dependency cannot install', () => {
    const isolated = join(project, 'gate-fail');
    mkdirSync(isolated, { recursive: true });
    copyMinimalSkill(isolated);
    writeFileSync(
      join(isolated, '.cursor/skills/alfred/vendor/scripts/package.json'),
      JSON.stringify({ name: '@alfred/gate-core', private: true, dependencies: { 'not-a-real-pkg-alfred-smoke': '99.0.0' } }) +
        '\n',
    );
    const r = runInstall(isolated);
    assert(r.status !== 0, 'install should fail when gate deps fail');
    const payload = JSON.parse(r.stdout);
    assert(payload.ok === false, 'payload.ok should be false');
    assert(
      (payload.check?.missing_required ?? []).includes('gate_yaml'),
      'check should report missing gate_yaml',
    );
    assert(payload.gate_deps_recovery?.includes('--gate-deps-only'), 'should include recovery command');
    assert(existsSync(join(isolated, 'gothamFiles/.gate')), 'gotham scaffold should exist despite gate-deps failure');
    assert(existsSync(join(isolated, 'gothamFiles/.alfred/install-manifest.json')), 'install manifest should be stamped');
  }),
);

record(
  test('hooks.json uses alfred-node-launch.mjs wrapper', () => {
    const isolated = join(project, 'hooks-launcher');
    mkdirSync(isolated, { recursive: true });
    copyMinimalSkill(isolated);
    const r = runInstall(isolated);
    assert(r.status === 0, `install failed: ${r.stderr || r.stdout}`);
    const hooks = readFileSync(join(isolated, '.cursor/hooks.json'), 'utf8');
    assert(hooks.includes('alfred-node-launch.mjs'), 'hooks.json missing node launcher');
    assert(existsSync(join(isolated, '.cursor/bin/node-path.json')), 'node-path.json missing');
    const check = spawnSync(
      process.execPath,
      [join(isolated, '.cursor/skills/alfred/install.mjs'), '--check', '--json'],
      { cwd: isolated, encoding: 'utf8' },
    );
    assert(check.status === 0, `--check failed: ${check.stderr || check.stdout}`);
    const payload = JSON.parse(check.stdout);
    assert(!payload.missing_required?.includes('hooks_launcher'), 'hooks_launcher should pass --check');
    assert(!payload.missing_required?.includes('node_launcher'), 'node_launcher should pass --check');
  }),
);

record(
  test('--root blocked in Alfred maker workspace', () => {
    const isolated = join(project, 'maker-guard');
    mkdirSync(isolated, { recursive: true });
    copyMinimalSkill(isolated);
    const installScript = join(isolated, '.cursor/skills/alfred/install.mjs');
    const r = spawnSync(process.execPath, [installScript, '--install', '--json', '--root', repoRoot], {
      cwd: isolated,
      encoding: 'utf8',
      timeout: 60000,
    });
    assert(r.status !== 0, 'install should refuse maker workspace via --root');
    const payload = JSON.parse(r.stdout);
    assert(payload.ok === false, 'payload.ok should be false');
  }),
);

record(
  test('upgrade backs up existing Fox scripts before overwrite', () => {
    const isolated = join(project, 'upgrade-backup');
    mkdirSync(isolated, { recursive: true });
    copyMinimalSkill(isolated);
    const first = runInstall(isolated);
    assert(first.status === 0, `first install failed: ${first.stderr || first.stdout}`);
    const foxPath = join(isolated, 'scripts/alfred-fox.mjs');
    writeFileSync(foxPath, `${readFileSync(foxPath, 'utf8')}\n// smoke marker\n`);
    const second = runInstall(isolated);
    assert(second.status === 0, `upgrade install failed: ${second.stderr || second.stdout}`);
    const backupDir = join(isolated, 'gothamFiles/.alfred/backups/scripts');
    assert(existsSync(backupDir), 'backup dir missing');
    const backups = readdirSync(backupDir).filter((n) => n.startsWith('alfred-fox.mjs.'));
    assert(backups.length > 0, 'alfred-fox backup missing');
    assert(readFileSync(foxPath, 'utf8').includes('// smoke marker') === false, 'script should be overwritten');
  }),
);

record(
  test('--gate-deps-only recovers after gate-deps failure', () => {
    const isolated = join(project, 'gate-recover');
    mkdirSync(isolated, { recursive: true });
    copyMinimalSkill(isolated);
    writeFileSync(
      join(isolated, '.cursor/skills/alfred/vendor/scripts/package.json'),
      JSON.stringify({
        name: '@alfred/gate-core',
        private: true,
        dependencies: { 'not-a-real-pkg-alfred-smoke': '99.0.0' },
      }) + '\n',
    );
    const fail = runInstall(isolated);
    assert(fail.status !== 0, 'install should fail with bad gate deps');
    writeFileSync(
      join(isolated, '.cursor/skills/alfred/vendor/scripts/package.json'),
      readFileSync(join(repoSkillRoot, 'vendor/scripts/package.json'), 'utf8'),
    );
    copyFileSync(
      join(repoSkillRoot, 'vendor/scripts/package.json'),
      join(isolated, 'scripts/package.json'),
    );
    const recover = spawnSync(
      process.execPath,
      [join(isolated, '.cursor/skills/alfred/install.mjs'), '--gate-deps-only', '--json'],
      { cwd: isolated, encoding: 'utf8', timeout: 180000 },
    );
    assert(recover.status === 0, `gate-deps-only failed: ${recover.stderr || recover.stdout}`);
    const payload = JSON.parse(recover.stdout);
    assert(payload.ok === true, 'gate-deps-only should pass after fixing package.json');
    assert(existsSync(join(isolated, 'scripts/node_modules/yaml/package.json')), 'yaml should be installed');
  }),
);

record(
  test('upgrade migrates missing project-status fields from stub', () => {
    const isolated = join(project, 'status-migrate');
    mkdirSync(isolated, { recursive: true });
    copyMinimalSkill(isolated);
    const first = runInstall(isolated);
    assert(first.status === 0, `first install failed: ${first.stderr || first.stdout}`);
    const statusPath = join(isolated, 'project-status.yml');
    writeFileSync(
      statusPath,
      `version: 2
mode: NEW
project:
  name: smoke
  type: web-app
current_phase: discovery
phases:
  kickoff:
    status: pending
features: []
`,
    );
    const second = runInstall(isolated);
    assert(second.status === 0, `upgrade failed: ${second.stderr || second.stdout}`);
    const payload = JSON.parse(second.stdout);
    const migration = payload.actions?.find((a) => a.item === 'status_migration');
    assert(migration?.action === 'migrated', `expected status migration on upgrade, got ${migration?.action}`);
    const status = readFileSync(statusPath, 'utf8');
    assert(/delivery_surfaces:/m.test(status), 'delivery_surfaces should be restored');
    assert(/^version: 3/m.test(status), 'version should bump to 3');
  }),
);

record(
  test('upgrade audit flags max_parallel_tasks=0 in alfred.toml', () => {
    const isolated = join(project, 'upgrade-audit');
    mkdirSync(isolated, { recursive: true });
    copyMinimalSkill(isolated);
    const first = runInstall(isolated);
    assert(first.status === 0, `first install failed: ${first.stderr || first.stdout}`);
    writeFileSync(join(isolated, 'alfred.toml'), 'max_parallel_tasks = 0\n');
    const second = runInstall(isolated);
    assert(second.status === 0, `upgrade failed: ${second.stderr || second.stdout}`);
    const payload = JSON.parse(second.stdout);
    assert(payload.upgrade_audit?.hanging_risk === true, 'upgrade audit should flag hanging risk');
  }),
);

record(
  test('legacy alfred project backfilled as upgrade on first install', () => {
    const isolated = join(project, 'legacy-backfill');
    mkdirSync(isolated, { recursive: true });
    copyMinimalSkill(isolated);
    writeFileSync(
      join(isolated, 'project-status.yml'),
      readFileSync(join(repoSkillRoot, 'templates/project-status.yml.stub'), 'utf8'),
    );
    mkdirSync(join(isolated, 'scripts'), { recursive: true });
    copyFileSync(
      join(repoSkillRoot, 'vendor/scripts/alfred-fox.mjs'),
      join(isolated, 'scripts/alfred-fox.mjs'),
    );
    mkdirSync(join(isolated, 'gothamFiles/.gate'), { recursive: true });
    writeFileSync(join(isolated, 'gothamFiles/.gate/orientation.json'), '{"workflow_current":"discovery"}\n');
    assert(!existsSync(join(isolated, 'gothamFiles/.alfred/install-manifest.json')), 'manifest must start absent');
    const r = runInstall(isolated);
    assert(r.status === 0, `install failed: ${r.stderr || r.stdout}`);
    const payload = JSON.parse(r.stdout);
    assert(payload.upgrade?.is_upgrade === true, 'legacy project should be upgrade');
    assert(payload.upgrade?.legacy_backfill === true, 'should flag legacy backfill');
    assert(!existsSync(join(isolated, 'gothamFiles/.gate/orientation.json')), 'orientation should be cleared');
    const manifest = JSON.parse(
      readFileSync(join(isolated, 'gothamFiles/.alfred/install-manifest.json'), 'utf8'),
    );
    assert(manifest.legacy_backfill === true, 'manifest should record legacy_backfill');
  }),
);

record(
  test('upgrade clears orientation.json and records bundle fingerprint with --bundle-sync', () => {
    const isolated = join(project, 'orient-clear');
    mkdirSync(isolated, { recursive: true });
    copyMinimalSkill(isolated);
    mkdirSync(join(isolated, 'gothamFiles/.gate'), { recursive: true });
    writeFileSync(join(isolated, 'gothamFiles/.gate/orientation.json'), '{"workflow_current":"feature_loop"}\n');
    const bundleSync = join(isolated, 'bundle-sync.json');
    writeFileSync(
      bundleSync,
      JSON.stringify({
        bundle_fingerprint: 'smoke-test-fingerprint-abc',
        built_at: '2026-01-01T00:00:00.000Z',
      }) + '\n',
    );
    const first = runInstall(isolated);
    assert(first.status === 0, `first install failed: ${first.stderr || first.stdout}`);
    writeFileSync(join(isolated, 'gothamFiles/.gate/orientation.json'), '{"stale":true}\n');
    const second = spawnSync(
      process.execPath,
      [
        join(isolated, '.cursor/skills/alfred/install.mjs'),
        '--install',
        '--json',
        '--bundle-sync',
        bundleSync,
      ],
      { cwd: isolated, encoding: 'utf8', timeout: 180000 },
    );
    assert(second.status === 0, `upgrade failed: ${second.stderr || second.stdout}`);
    const payload = JSON.parse(second.stdout);
    assert(payload.upgrade?.is_upgrade === true, 'second run should be upgrade');
    assert(!existsSync(join(isolated, 'gothamFiles/.gate/orientation.json')), 'orientation cleared on upgrade');
    const manifest = JSON.parse(
      readFileSync(join(isolated, 'gothamFiles/.alfred/install-manifest.json'), 'utf8'),
    );
    assert(manifest.bundle_fingerprint === 'smoke-test-fingerprint-abc', 'fingerprint should be recorded');
  }),
);

const pnpmAvailable =
  spawnSync('pnpm', ['--version'], { shell: true, encoding: 'utf8' }).status === 0;
if (pnpmAvailable) {
  record(
    test('pnpm-lock.yaml selects pnpm for gate-core deps', () => {
      const isolated = join(project, 'pnpm-gate');
      mkdirSync(isolated, { recursive: true });
      copyMinimalSkill(isolated);
      writeFileSync(join(isolated, 'pnpm-lock.yaml'), 'lockfileVersion: 9.0\n');
      const r = runInstall(isolated);
      assert(r.status === 0, `install failed: ${r.stderr || r.stdout}`);
      const payload = JSON.parse(r.stdout);
      const gate = payload.actions?.find((a) => a.item === 'gate_core_deps');
      assert(gate?.pm === 'pnpm', `expected pnpm, got ${gate?.pm}`);
    }),
  );
}

try {
  rmSync(project, { recursive: true, force: true });
} catch {
  /* best effort */
}

console.log(`alfred-install-smoke: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
