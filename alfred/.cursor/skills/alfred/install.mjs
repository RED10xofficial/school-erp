#!/usr/bin/env node
/**
 * Alfred installer — self-contained in the skill folder.
 * Copy `.cursor/skills/alfred/` into any repo, then:
 *   node .cursor/skills/alfred/install.mjs --install
 * Or say "Alfred ready" in Agent — Alfred runs this for you.
 *
 * Usage:
 *   node .cursor/skills/alfred/install.mjs --check [--json]
 *   node .cursor/skills/alfred/install.mjs --install [--json] [--prune-bundle]
 */
import {
  existsSync,
  mkdirSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  rmSync,
} from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import { printBatSignal, printSignalLost } from './vendor/bat-signal.mjs';
import { installAlfredRules } from './vendor/scripts/alfred-rules.mjs';

const skillRoot = dirname(fileURLToPath(import.meta.url));
const vendorRoot = join(skillRoot, 'vendor');
const projectRoot = process.cwd();
const args = new Set(process.argv.slice(2));
const jsonOut = args.has('--json');
const doInstall = args.has('--install');
const doCheck = args.has('--check') || (!doInstall && args.size === 0);
const pruneBundle = args.has('--prune-bundle');
const profileIdx = process.argv.indexOf('--profile');
const installProfile =
  profileIdx !== -1 && process.argv[profileIdx + 1] ? process.argv[profileIdx + 1].toLowerCase() : null;

function presetFileForProfile(profile) {
  const map = {
    api: 'express-api.toml',
    web: 'nextjs-saas.toml',
    mobile: 'react-native-mobile.toml',
    cli: 'firm-lite.toml',
    'firm-lite': 'firm-lite.toml',
  };
  return map[profile] ?? `${profile}.toml`;
}
const MAKER_ONLY_SCRIPTS = [
  'alfred-audit-smoke.mjs',
  'alfred-benchmark-smoke.mjs',
  'alfred-build-bundle.mjs',
  'alfred-ci.mjs',
  'alfred-deploy.mjs',
  'alfred-patrol-resume-smoke.mjs',
  'alfred-quality-smoke.mjs',
  'alfred-runtime-smoke.mjs',
  'alfred-scaffold-smoke.mjs',
];

const THEMED_OK = {
  skill: 'Alfred      · at your service',
  ponytail: 'Ponytail    · Manor discipline fitted',
  alfred_voice: 'Voice       · butler tone secured',
  tailwind_design: 'Design      · cave tokens secured',
  code_structure: 'Structure   · file boundaries secured',
  secrets_safety: 'Vault       · secrets discipline armed',
  gate_honesty: 'Gatekeeper  · honest verdicts bound',
  react_patterns: 'Frontend    · React patterns fitted',
  api_contracts: 'Contracts   · API boundaries set',
  graphify: 'Graph       · graph-first navigation',
  alfred_project: 'Manor       · Alfred project rule inscribed',
  hooks: 'Bat-signal  · session hooks armed',
  hook_scripts: 'Fox         · surveillance online',
  scripts: 'Bat-computer· patrol scripts deployed',
  gate_core_deps: 'Gatekeeper  · yaml sentinel ready',
  production_readiness: 'Solstice    · readiness watch standing',
  gotham: 'Archive     · gothamFiles established',
  lean_manifest: 'Bat-Loop    · lean manifest forged',
  ide_rules: 'Manor       · Alfred rule inscribed',
  presets: 'Presets     · stack kits in the cave',
  alfred_project_rule: 'Alfred      · project rule active',
  alfred_config: 'Bat-Loop    · patrol defaults seeded',
  alfred_project_config: 'Ledger      · alfred.toml at repo root',
  constitution: 'Charter     · Wayne constitution drafted',
  gitignore: 'Ledger      · .gitignore secured',
  cursorignore: 'Manor       · .cursorignore fitted',
  status: 'Ledger      · project-status opened',
  retrofit_context: 'Fox         · brownfield map started',
  retrofit_audit: 'Fox         · dependency patrol recorded',
  impeccable: 'Impeccable  · slop patrol enlisted',
  deploy_bundle: 'Satchel     · deploy bundle removed',
};

function themedLine(item, action) {
  if (['skip', 'fail'].includes(action)) return null;
  return THEMED_OK[item] ?? null;
}

function printSecureRoster() {
  console.log('  Wayne Manor · secure');
  console.log('  Alfred      · at post');
  console.log('  Fox         · cave systems online');
  console.log('  Robins      · briefed and standing by');
  console.log('  Barbara     · Tower watch active');
  console.log('  Oracle      · compliance desk ready');
  console.log('  Gotham      · safe');
  console.log('  Bat-Loop    · armed');
}

function collectErrors(result) {
  const errors = [];
  if (result.error) errors.push(result.error);
  for (const a of result.actions ?? []) {
    if (a.action === 'fail') errors.push(a.message ?? `${a.item} failed`);
    if (a.action === 'skip' && a.reason && a.item === 'skill') errors.push(a.reason);
  }
  for (const id of result.check?.missing_required ?? []) {
    errors.push(`Required component missing: ${id}`);
  }
  return [...new Set(errors)];
}

const CHECKS = [
  { id: 'skill', label: 'Alfred skill', path: '.cursor/skills/alfred/SKILL.md', required: true },
  { id: 'ponytail', label: 'Ponytail rule', path: '.cursor/rules/ponytail.mdc', required: true },
  {
    id: 'alfred_voice',
    label: 'Alfred voice rule',
    path: '.cursor/rules/alfred-voice.mdc',
    required: true,
  },
  {
    id: 'secrets_safety',
    label: 'Secrets safety rule',
    path: '.cursor/rules/secrets-safety.mdc',
    required: true,
  },
  {
    id: 'gate_honesty',
    label: 'Gate honesty rule',
    path: '.cursor/rules/gate-honesty.mdc',
    required: true,
  },
  {
    id: 'tailwind_design',
    label: 'Tailwind v4 design rule',
    path: '.cursor/rules/tailwind-design.mdc',
    required: false,
  },
  {
    id: 'react_patterns',
    label: 'React patterns rule',
    path: '.cursor/rules/react-patterns.mdc',
    required: false,
  },
  {
    id: 'api_contracts',
    label: 'API contracts rule',
    path: '.cursor/rules/api-contracts.mdc',
    required: false,
  },
  {
    id: 'graphify',
    label: 'Graphify rule',
    path: '.cursor/rules/graphify.mdc',
    required: false,
  },
  {
    id: 'alfred_project',
    label: 'Alfred project rule',
    path: '.cursor/rules/alfred-project.mdc',
    required: true,
  },
  {
    id: 'code_structure',
    label: 'Code structure rule',
    path: '.cursor/rules/code-structure.mdc',
    required: true,
  },
  { id: 'hooks', label: 'Cursor hooks', path: '.cursor/hooks.json', required: true },
  {
    id: 'hook_scripts',
    label: 'Hook scripts',
    path: '.cursor/hooks/alfred-session.mjs',
    required: true,
  },
  { id: 'scripts', label: 'Bat-computer scripts', path: 'scripts/alfred-next.mjs', required: true },
  { id: 'gate_core', label: 'Gate core package', path: 'scripts/package.json', required: true },
  { id: 'fox', label: 'Fox scripts', path: 'scripts/alfred-fox.mjs', required: true },
  { id: 'patrol', label: 'Deterministic patrol runtime', path: 'scripts/alfred-patrol.mjs', required: true },
  { id: 'benchmark', label: '9+ evidence benchmark', path: 'scripts/alfred-benchmark.mjs', required: true },
  { id: 'alfred_spec', label: 'Spec query CLI', path: 'scripts/alfred-spec.mjs', required: true },
  { id: 'gotham', label: 'gothamFiles tree', path: 'gothamFiles/.gate', required: true },
  {
    id: 'alfred_project_config',
    label: 'alfred.toml (project config)',
    path: 'alfred.toml',
    required: false,
  },
  {
    id: 'status',
    label: 'project-status.yml',
    path: 'project-status.yml',
    required: false,
  },
  {
    id: 'impeccable',
    label: 'Impeccable slop hook',
    path: '.cursor/skills/impeccable/scripts/hook-before-edit.mjs',
    required: false,
  },
  {
    id: 'production_readiness',
    label: 'Solstice production-readiness skill',
    path: '.cursor/skills/production-readiness/SKILL.md',
    required: true,
  },
];

function abs(rel) {
  return join(projectRoot, rel);
}

function present(rel) {
  return existsSync(abs(rel));
}

const SOURCE_ROOT_DIRS = ['src', 'apps', 'lib', 'cmd', 'internal', 'packages', 'server', 'api'];
const SOURCE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|cs|php|rb|swift|vue|svelte)$/i;

/** Count real source files — bare package.json / empty src ≠ brownfield. */
function countEstateSourceFiles(limit = 40) {
  let count = 0;
  const walk = (dir, depth = 0) => {
    if (count >= limit || depth > 8 || !existsSync(dir)) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (['node_modules', '.git', 'dist', 'build', '.next', 'coverage', 'gothamFiles', '.cursor'].includes(e.name)) {
        continue;
      }
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p, depth + 1);
      else if (SOURCE_EXT.test(e.name)) {
        count += 1;
        if (count >= limit) return;
      }
    }
  };
  for (const d of SOURCE_ROOT_DIRS) walk(abs(d));
  return count;
}

function hasSubstantialSource() {
  if (SOURCE_ROOT_DIRS.some((d) => d !== 'src' && existsSync(abs(d))) && countEstateSourceFiles(8) >= 1) {
    return true;
  }
  if (countEstateSourceFiles(8) >= 3) return true;
  const nonNode = ['pyproject.toml', 'go.mod', 'Cargo.toml', 'pom.xml', 'composer.json', 'Gemfile'].some((f) =>
    existsSync(abs(f))
  );
  return nonNode && countEstateSourceFiles(8) >= 1;
}

function isBrownfield() {
  return hasSubstantialSource() && !present('gothamFiles/docs/FEATURE_LIST.md');
}

function stampProjectMode(text, mode) {
  if (/^mode:\s*\S+/m.test(text)) {
    return text.replace(/^mode:\s*\S+/m, `mode: ${mode}`);
  }
  return text.replace(/^version:\s*\d+\s*\n/m, (m) => `${m}\nmode: ${mode}\n`);
}

function stampEngagementMode(text, engagement) {
  if (/^\s+engagement_mode:\s*\S+/m.test(text)) {
    return text.replace(/^\s+engagement_mode:\s*\S+/m, `  engagement_mode: ${engagement}`);
  }
  if (/^\s+track:\s*\S+/m.test(text)) {
    return text.replace(/^(\s+track:\s*\S+)/m, `$1\n  engagement_mode: ${engagement}`);
  }
  return text;
}

function seedProjectStatus(stubPath, destPath) {
  let text = readFileSync(stubPath, 'utf8');
  if (isBrownfield()) {
    text = stampProjectMode(text, 'RETROFIT');
    text = stampEngagementMode(text, 'retrofit');
    const note = `${new Date().toISOString().slice(0, 10)} install brownfield RETROFIT until substantive FEATURE_LIST`;
    if (/^notes:\s*\[\]\s*$/m.test(text)) {
      text = text.replace(/^notes:\s*\[\]\s*$/m, `notes:\n  - "${note}"`);
    }
  } else {
    text = stampProjectMode(text, 'NEW');
    text = stampEngagementMode(text, 'greenfield');
  }
  writeFileSync(destPath, text);
}

function patchExistingProjectMode() {
  const statusPath = abs('project-status.yml');
  if (!existsSync(statusPath)) return null;
  let text = readFileSync(statusPath, 'utf8');
  if (!isBrownfield()) return null;
  let next = stampProjectMode(text, 'RETROFIT');
  next = stampEngagementMode(next, 'retrofit');
  if (next === text) return null;
  writeFileSync(statusPath, next);
  return 'RETROFIT';
}

function copyFile(src, dest) {
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(src, dest);
}

function copyTree(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const from = join(src, entry.name);
    const to = join(dest, entry.name);
    if (entry.isDirectory()) copyTree(from, to);
    else copyFile(from, to);
  }
}

/** Idempotent ignore file — create from stub or append missing lines. */
function seedIgnoreFile(stubName, destRel) {
  const stubPath = join(skillRoot, 'templates', stubName);
  const destPath = abs(destRel);
  if (!existsSync(stubPath)) return { action: 'skip', reason: `${stubName} missing` };

  const stub = readFileSync(stubPath, 'utf8');
  if (!existsSync(destPath)) {
    writeFileSync(destPath, stub.endsWith('\n') ? stub : `${stub}\n`);
    return { action: 'created' };
  }

  const existing = readFileSync(destPath, 'utf8');
  const mustHave = ['node_modules/', 'node_modules'];
  const missing = mustHave.some((line) => !existing.includes(line));
  if (!missing) return { action: 'present' };

  const append = stub
    .split('\n')
    .filter((line) => line.trim() && !line.startsWith('#'))
    .filter((line) => !existing.includes(line.trim()));
  if (append.length === 0) return { action: 'present' };

  const prefix = existing.endsWith('\n') ? existing : `${existing}\n`;
  writeFileSync(destPath, `${prefix}\n# Alfred — added missing patterns\n${append.join('\n')}\n`);
  return { action: 'patched' };
}

function mergeHooksJson() {
  const vendorPath = join(vendorRoot, 'hooks.json');
  const destPath = abs('.cursor/hooks.json');
  if (!existsSync(vendorPath)) return { action: 'skip', reason: 'vendor hooks.json missing' };

  const vendor = JSON.parse(readFileSync(vendorPath, 'utf8'));
  if (!existsSync(destPath)) {
    copyFile(vendorPath, destPath);
    return { action: 'created' };
  }

  const existing = JSON.parse(readFileSync(destPath, 'utf8'));
  const merged = { version: existing.version ?? vendor.version ?? 1, hooks: { ...existing.hooks } };
  for (const [event, entries] of Object.entries(vendor.hooks ?? {})) {
    const list = Array.isArray(entries) ? entries : [];
    const current = Array.isArray(merged.hooks[event]) ? [...merged.hooks[event]] : [];
    for (const entry of list) {
      const cmd = entry?.command;
      if (cmd && !current.some((e) => e?.command === cmd)) current.push(entry);
    }
    merged.hooks[event] = current;
  }
  writeFileSync(destPath, `${JSON.stringify(merged, null, 2)}\n`);
  return { action: 'merged' };
}

/** Alfred source repo keeps alfred/ for redistribution; other workspaces drop the bundle. */
function isAlfredSourceProject() {
  return existsSync(abs('scripts/alfred-build-bundle.mjs'));
}

/** Remove root alfred/ deploy bundle after skill is installed under .cursor/. */
function pruneDeployBundle() {
  if (isAlfredSourceProject()) {
    return { action: 'skip', reason: 'alfred source project — bundle kept for redistribution' };
  }

  const bundleDir = abs('alfred');
  const deployScript = join(bundleDir, 'deploy.mjs');
  const bundledSkill = join(bundleDir, '.cursor', 'skills', 'alfred', 'SKILL.md');
  const installedSkill = abs('.cursor/skills/alfred/SKILL.md');

  if (!existsSync(deployScript) || !existsSync(bundledSkill)) {
    return { action: 'skip', reason: 'no deploy bundle' };
  }
  if (!existsSync(installedSkill)) {
    return { action: 'skip', reason: 'skill not installed yet' };
  }

  rmSync(bundleDir, { recursive: true, force: true });
  return { action: 'removed', path: 'alfred/' };
}

function runCheck() {
  const items = CHECKS.map((c) => ({
    id: c.id,
    label: c.label,
    path: c.path,
    required: c.required,
    ok: present(c.path),
  }));
  const missingRequired = items.filter((i) => i.required && !i.ok).map((i) => i.id);
  const missingOptional = items.filter((i) => !i.required && !i.ok).map((i) => i.id);
  const installed = missingRequired.length === 0;
  const ready = installed && missingOptional.length === 0;
  return {
    installed,
    ready,
    skill_present: present('.cursor/skills/alfred/SKILL.md'),
    missing_required: missingRequired,
    missing_optional: missingOptional,
    items,
    install_command: 'node .cursor/skills/alfred/install.mjs --install',
    reload_cursor: 'Reload Cursor after install so session hooks register (Settings → Hooks).',
  };
}

function mergeCustomTomlStub(stubPath, destPath) {
  if (!existsSync(stubPath) || !existsSync(destPath)) return { merged: false, added: [] };
  const stubText = readFileSync(stubPath, 'utf8');
  const stubEntries = new Map();
  for (const line of stubText.split('\n')) {
    const m = line.match(/^\s*([a-z_][a-z0-9_]*)\s*=/i);
    if (m) stubEntries.set(m[1], line.trimEnd());
  }
  const destText = readFileSync(destPath, 'utf8');
  const destKeys = new Set();
  for (const line of destText.split('\n')) {
    const m = line.match(/^\s*([a-z_][a-z0-9_]*)\s*=/i);
    if (m) destKeys.add(m[1]);
  }
  const added = [...stubEntries.entries()].filter(([key]) => !destKeys.has(key)).map(([, line]) => line);
  if (!added.length) return { merged: false, added: [] };
  writeFileSync(destPath, `${destText.trimEnd()}\n\n# Merged from alfred.toml.stub on install\n${added.join('\n')}\n`);
  return { merged: true, added: added.map((line) => line.split('=')[0].trim()) };
}

function installRulesHarness() {
  return installAlfredRules({
    root: projectRoot,
    vendorRoot,
    skillRoot,
    profile: installProfile,
    prune: true,
  });
}

function runInstall() {
  const actions = [];
  if (!existsSync(vendorRoot)) {
    return { ok: false, error: 'vendor/ missing inside skill folder — reinstall Alfred skill pack' };
  }
  const requiredPayload = [
    'hooks.json',
    'hooks/alfred-session.mjs',
    'scripts/alfred-next.mjs',
    'scripts/alfred-fox.mjs',
    'scripts/package.json',
    'skills/production-readiness/SKILL.md',
  ];
  const missingPayload = requiredPayload.filter((rel) => !existsSync(join(vendorRoot, rel)));
  if (missingPayload.length > 0) {
    return {
      ok: false,
      error: `Alfred skill payload incomplete (${missingPayload.join(', ')}). Copy the complete skill folder or use the deploy bundle.`,
    };
  }

  if (present('.cursor/skills/alfred/SKILL.md')) {
    actions.push({ item: 'skill', action: 'present' });
  } else {
    actions.push({ item: 'skill', action: 'fail', message: 'Copy .cursor/skills/alfred/ into this repo first' });
    return { ok: false, actions };
  }

  const hooksMerge = mergeHooksJson();
  actions.push({ item: 'hooks', ...hooksMerge });

  const hookDir = join(vendorRoot, 'hooks');
  if (existsSync(hookDir)) {
    for (const name of readdirSync(hookDir)) {
      if (!name.endsWith('.mjs')) continue;
      copyFile(join(hookDir, name), abs(join('.cursor/hooks', name)));
    }
    actions.push({ item: 'hook_scripts', action: 'installed' });
  }

  const scriptDir = join(vendorRoot, 'scripts');
  if (existsSync(scriptDir)) {
    for (const name of MAKER_ONLY_SCRIPTS) {
      const stale = abs(join('scripts', name));
      if (existsSync(stale)) rmSync(stale, { force: true });
    }
    for (const name of readdirSync(scriptDir)) {
      if (!name.endsWith('.mjs') && name !== 'package.json') continue;
      copyFile(join(scriptDir, name), abs(join('scripts', name)));
    }
    actions.push({ item: 'scripts', action: 'installed' });
    const scriptsPkg = abs('scripts/package.json');
    if (existsSync(scriptsPkg)) {
      const yarnBin = spawnSync('yarn', ['--version'], { cwd: projectRoot, shell: true, encoding: 'utf8' });
      const installer = yarnBin.status === 0 ? 'yarn' : 'npm';
      const installArgs =
        installer === 'yarn' ? ['install', '--cwd', abs('scripts')] : ['install', '--prefix', abs('scripts')];
      const dep = spawnSync(installer, installArgs, { cwd: projectRoot, stdio: 'pipe', shell: true });
      actions.push({
        item: 'gate_core_deps',
        action: dep.status === 0 ? 'installed' : 'skip',
        ...(dep.status !== 0 && {
          reason: `run manually: ${installer} install in scripts/ (yaml parser for gate-core)`,
        }),
      });
    }
  }

  const solsticeSkill = join(vendorRoot, 'skills', 'production-readiness');
  if (existsSync(join(solsticeSkill, 'SKILL.md'))) {
    const solsticeDest = abs('.cursor/skills/production-readiness');
    rmSync(solsticeDest, { recursive: true, force: true });
    copyTree(solsticeSkill, solsticeDest);
    actions.push({ item: 'production_readiness', action: 'installed' });
  } else {
    actions.push({ item: 'production_readiness', action: 'skip', reason: 'vendor skill missing' });
  }

  const gothamDirs = [
    'gothamFiles/docs/features',
    'gothamFiles/docs/adr',
    'gothamFiles/docs/spikes',
    'gothamFiles/docs/retro',
    'gothamFiles/openapi',
    'gothamFiles/design',
    'gothamFiles/.approvals',
    'gothamFiles/.gate',
    'gothamFiles/changes',
    'gothamFiles/specs',
    'gothamFiles/.alfred',
  ];
  for (const d of gothamDirs) {
    mkdirSync(abs(d), { recursive: true });
  }
  actions.push({ item: 'gotham', action: 'installed' });

  if (existsSync(abs('scripts/alfred-fox.mjs'))) {
    const lean = spawnSync(process.execPath, ['scripts/alfred-fox.mjs', '--lean-manifest', '--quiet'], {
      cwd: projectRoot,
      encoding: 'utf8',
      timeout: 15000,
    });
    actions.push({ item: 'lean_manifest', action: lean.status === 0 ? 'compiled' : 'skip' });
  }

  const presetSrc = join(skillRoot, 'templates/presets');
  const presetDest = abs('gothamFiles/.alfred/presets');
  if (existsSync(presetSrc)) {
    mkdirSync(presetDest, { recursive: true });
    for (const name of readdirSync(presetSrc)) {
      if (!name.endsWith('.toml')) continue;
      copyFile(join(presetSrc, name), join(presetDest, name));
    }
    actions.push({ item: 'presets', action: 'installed' });
  }

  const alfredStub = join(skillRoot, 'templates/alfred.toml.stub');
  const alfredDest = abs('alfred.toml');
  if (existsSync(alfredStub) && !existsSync(alfredDest)) {
    writeFileSync(alfredDest, readFileSync(alfredStub, 'utf8'));
    actions.push({ item: 'alfred_project_config', action: 'created' });
  } else if (existsSync(alfredStub) && existsSync(alfredDest)) {
    const merged = mergeCustomTomlStub(alfredStub, alfredDest);
    actions.push({
      item: 'alfred_project_config',
      action: merged.merged ? 'merged' : 'present',
      ...(merged.added.length && { keys: merged.added.join(', ') }),
    });
  }

  if (installProfile && existsSync(alfredDest)) {
    const presetName = presetFileForProfile(installProfile);
    const presetPath = join(skillRoot, 'templates/presets', presetName);
    if (existsSync(presetPath)) {
      const merged = mergeCustomTomlStub(presetPath, alfredDest);
      actions.push({
        item: 'profile_preset',
        action: merged.merged ? 'merged' : 'present',
        profile: installProfile,
        ...(merged.added.length && { keys: merged.added.join(', ') }),
      });
    } else {
      actions.push({
        item: 'profile_preset',
        action: 'skip',
        reason: `no preset file ${presetName}`,
      });
    }
  }

  const constitutionStub = join(skillRoot, 'templates/CONSTITUTION.md.stub');
  const constitutionDest = abs('gothamFiles/docs/CONSTITUTION.md');
  if (existsSync(constitutionStub) && !existsSync(constitutionDest)) {
    mkdirSync(dirname(constitutionDest), { recursive: true });
    writeFileSync(constitutionDest, readFileSync(constitutionStub, 'utf8'));
    actions.push({ item: 'constitution', action: 'created' });
  }

  actions.push({ item: 'gitignore', ...seedIgnoreFile('.gitignore.stub', '.gitignore') });
  actions.push({ item: 'cursorignore', ...seedIgnoreFile('.cursorignore.stub', '.cursorignore') });

  const stub = join(skillRoot, 'templates/project-status.yml.stub');
  const statusPath = abs('project-status.yml');
  if (!existsSync(statusPath) && existsSync(stub)) {
    seedProjectStatus(stub, statusPath);
    actions.push({ item: 'status', action: isBrownfield() ? 'created-retrofit' : 'created' });
  } else if (existsSync(statusPath)) {
    const patched = patchExistingProjectMode();
    actions.push({
      item: 'status',
      action: patched ? 'retrofit-mode' : 'present',
    });
  } else {
    actions.push({ item: 'status', action: 'skip', reason: 'stub missing' });
  }

  if (isBrownfield() && existsSync(abs('scripts/alfred-fox.mjs'))) {
    const ctx = spawnSync(process.execPath, ['scripts/alfred-fox.mjs', '--map', '--quiet'], {
      cwd: projectRoot,
      encoding: 'utf8',
      timeout: 120000,
    });
    actions.push({
      item: 'retrofit_context',
      action: ctx.status === 0 ? 'mapped' : 'skip',
      ...(ctx.status !== 0 && { reason: 'run manually: node scripts/alfred-fox.mjs --map' }),
    });
    const audit = spawnSync(process.execPath, ['scripts/alfred-fox.mjs', '--dependency-audit', '--quiet'], {
      cwd: projectRoot,
      encoding: 'utf8',
      timeout: 180000,
    });
    actions.push({
      item: 'retrofit_audit',
      action: audit.status === 0 ? 'recorded' : 'skip',
      ...(audit.status !== 0 && { reason: 'dependency audit found critical issues or could not run; inspect DEPENDENCY_AUDIT.md' }),
    });
  }

  // impeccable slop detector + Cursor pre-edit hook (zero tokens at runtime).
  // The alfred bundle ships impeccable; deploy copies it before install runs, so this
  // branch should only trigger on bare alfred-only installs (no bundle deploy).
  // ponytail: falls back to npx when bundle is absent — versions may drift.
  // Upgrade path: always deploy via alfred bundle to guarantee version parity.
  if (!present('.cursor/skills/impeccable/scripts/hook-before-edit.mjs')) {
    const imp = spawnSync(
      'npx',
      ['impeccable', 'install', '--providers=cursor', '--scope=project'],
      { cwd: projectRoot, stdio: 'pipe', shell: true },
    );
    actions.push({
      item: 'impeccable',
      action: imp.status === 0 ? 'installed-via-npx' : 'skip',
      ...(imp.status !== 0 && { reason: 'run manually: npx impeccable install --providers=cursor --scope=project' }),
    });
  } else {
    actions.push({ item: 'impeccable', action: 'present' });
  }

  if (pruneBundle) {
    actions.push({ item: 'deploy_bundle', ...pruneDeployBundle() });
  }

  const rulesResult = installRulesHarness();
  actions.push(...(rulesResult.actions ?? []));

  const check = runCheck();
  return { ok: check.installed, actions, check };
}

function main() {
  if (doInstall) {
    const result = runInstall();
    if (jsonOut) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.ok) {
      printBatSignal('CAVE READY');
      for (const a of result.actions ?? []) {
        const line = themedLine(a.item, a.action);
        if (line) console.log(`  ${line}`);
      }
      console.log('');
      printSecureRoster();
      console.log('');
      console.log('  Reload Cursor once. Then say: Alfred ready');
      console.log('  Master Bruce — the cave awaits your command.');
    } else {
      printSignalLost();
      for (const err of collectErrors(result)) {
        console.error(`  ${err}`);
      }
    }
    process.exit(result.ok ? 0 : 1);
    return;
  }

  if (doCheck) {
    const check = runCheck();
    if (jsonOut) {
      console.log(JSON.stringify(check, null, 2));
    } else if (check.installed) {
      printBatSignal('PATROL CHECK');
      printSecureRoster();
    } else {
      printSignalLost();
      for (const id of check.missing_required) {
        console.error(`  Missing: ${id}`);
      }
      console.error(`  Run: ${check.install_command}`);
    }
    process.exit(check.installed ? 0 : 1);
  }
}

main();
