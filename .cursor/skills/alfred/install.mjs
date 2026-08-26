#!/usr/bin/env node
/**
 * Alfred installer — self-contained in the skill folder.
 * Copy `.cursor/skills/alfred/` into any repo, then:
 *   node .cursor/skills/alfred/install.mjs --install
 * Or say "Alfred ready" in Agent — Alfred runs this for you.
 *
 * Usage:
 *   node .cursor/skills/alfred/install.mjs --check [--json]
 *   node .cursor/skills/alfred/install.mjs --install [--json] [--prune-bundle] [--root <path>]
 *   node .cursor/skills/alfred/install.mjs --gate-deps-only [--json]
 *
 * Requires Node.js 18+.
 */
import {
  existsSync,
  mkdirSync,
  copyFileSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  rmSync,
  statSync,
  chmodSync,
} from 'fs';
import { join, dirname, resolve, basename } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { spawnSync } from 'child_process';
import { printBatSignal, printSignalLost } from './vendor/bat-signal.mjs';
import { installAlfredRules } from './vendor/scripts/alfred-rules.mjs';

const MIN_NODE_MAJOR = 18;
const skillRoot = dirname(fileURLToPath(import.meta.url));
const vendorRoot = join(skillRoot, 'vendor');
const args = new Set(process.argv.slice(2));
const jsonOut = args.has('--json');
const doInstall = args.has('--install');
const doCheck = args.has('--check') || (!doInstall && !args.has('--gate-deps-only') && args.size === 0);
const pruneBundle = args.has('--prune-bundle');
const gateDepsOnly = args.has('--gate-deps-only');
const bundleSyncIdx = process.argv.indexOf('--bundle-sync');
const bundleSyncArg =
  bundleSyncIdx !== -1 && process.argv[bundleSyncIdx + 1]
    ? resolve(process.argv[bundleSyncIdx + 1])
    : null;

const GATE_DEPS_RECOVERY = 'node .cursor/skills/alfred/install.mjs --gate-deps-only';

function isMakerWorkspace(dir) {
  return (
    existsSync(join(dir, 'scripts/alfred-build-bundle.mjs')) &&
    existsSync(join(dir, 'skills/.cursor/skills/alfred/SKILL.md'))
  );
}

function resolveInstallRoot() {
  const rootFlag = process.argv.indexOf('--root');
  if (rootFlag !== -1 && process.argv[rootFlag + 1]) {
    const explicit = resolve(process.argv[rootFlag + 1]);
    if (isMakerWorkspace(explicit)) return { error: 'maker', root: explicit };
    return { root: explicit };
  }

  const cwd = process.cwd();

  if (basename(cwd) === 'alfred' && existsSync(join(cwd, 'deploy.mjs'))) {
    const parent = dirname(cwd);
    if (isMakerWorkspace(parent)) return { error: 'maker', root: parent };
    return { root: parent };
  }

  if (existsSync(join(cwd, '.cursor/skills/alfred/SKILL.md'))) {
    if (isMakerWorkspace(cwd)) return { error: 'maker', root: cwd };
    return { root: cwd };
  }

  let dir = cwd;
  for (let depth = 0; depth < 12; depth += 1) {
    if (existsSync(join(dir, '.cursor/skills/alfred/SKILL.md'))) {
      if (isMakerWorkspace(dir)) return { error: 'maker', root: dir };
      return { root: dir };
    }
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  const implied = resolve(skillRoot, '..', '..', '..');
  if (existsSync(join(implied, '.cursor/skills/alfred/SKILL.md'))) {
    if (isMakerWorkspace(implied)) return { error: 'maker', root: implied };
    return { root: implied };
  }

  return { root: cwd };
}

const resolvedRoot = resolveInstallRoot();
const projectRoot = resolvedRoot.root;
if (!resolvedRoot.error) {
  try {
    process.chdir(projectRoot);
  } catch {
    /* keep original cwd */
  }
}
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

const NON_UI_INSTALL_PROFILES = new Set([
  'api',
  'cli',
  'library',
  'firm-lite',
  'express-api',
  'fastapi-api',
]);
const UI_INSTALL_PROFILES = new Set(['web', 'mobile', 'saas', 'nextjs-saas', 'react-native-mobile']);

function readProjectStatusText() {
  const p = abs('project-status.yml');
  return existsSync(p) ? readFileSync(p, 'utf8') : '';
}

function yamlProjectField(text, field) {
  return text.match(new RegExp(`^\\s+${field}:\\s*(\\S+)`, 'm'))?.[1] ?? '';
}

function shouldInstallImpeccable() {
  if (installProfile && NON_UI_INSTALL_PROFILES.has(installProfile)) return false;
  if (installProfile && UI_INSTALL_PROFILES.has(installProfile)) return true;
  const text = readProjectStatusText();
  const type = yamlProjectField(text, 'type');
  if (['web-app', 'mobile', 'desktop'].includes(type)) return true;
  if (type && ['api', 'cli', 'library'].includes(type)) return false;
  if (/\bdelivery_surfaces:[^\n]*\b(web|mobile|desktop)\b/m.test(text)) return true;
  return installProfile == null;
}

function shouldInstallSolstice() {
  if (installProfile && NON_UI_INSTALL_PROFILES.has(installProfile)) return false;
  const text = readProjectStatusText();
  const devops = yamlProjectField(text, 'devops_required');
  if (devops === 'false') return false;
  if (devops === 'true') return true;
  if (installProfile && UI_INSTALL_PROFILES.has(installProfile)) return true;
  const type = yamlProjectField(text, 'type');
  if (['api', 'cli', 'library'].includes(type)) return false;
  return installProfile == null;
}

function pruneOptionalSkill(relPath) {
  const dest = abs(relPath);
  if (!existsSync(dest)) return { action: 'absent' };
  rmSync(dest, { recursive: true, force: true });
  return { action: 'pruned' };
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
  'alfred-install-smoke.mjs',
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
  codebase_memory: 'Graph       · CBM structural queries',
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
  node_launcher: 'Hooks      · local Node path armed',
  git: 'Ledger      · git worktree present',
  install_manifest: 'Ledger      · install manifest stamped',
  status_migration: 'Ledger      · project-status migrated',
  script_backup: 'Archive     · Fox scripts backed up',
  upgrade_audit: 'RAM         · upgrade audit recorded',
  orientation_cache: 'Fox         · orientation cache refreshed',
  skill_sync: 'Alfred      · skill payload synced',
};

const INSTALL_MANIFEST_VERSION = 1;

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
  if (result.gate_deps_recovery) errors.push(`Retry gate deps: ${result.gate_deps_recovery}`);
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
    id: 'codebase_memory',
    label: 'Codebase Memory rule',
    path: '.cursor/rules/codebase-memory.mdc',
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
  {
    id: 'cursor_agents',
    label: 'Alfred Cursor agents (Robins)',
    path: '.cursor/agents/robin-dick.md',
    required: false,
  },
  {
    id: 'cursor_commands',
    label: 'Alfred slash commands',
    path: '.cursor/commands/alfred-status.md',
    required: false,
  },
  { id: 'gate_core', label: 'Gate core package', path: 'scripts/package.json', required: true },
  {
    id: 'gate_yaml',
    label: 'Gate yaml parser',
    path: 'scripts/node_modules/yaml/package.json',
    required: true,
  },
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
    required: false,
  },
  {
    id: 'node_launcher',
    label: 'Hook Node launcher',
    path: '.cursor/hooks/alfred-node-launch.mjs',
    required: true,
  },
  {
    id: 'node_path',
    label: 'Captured Node path',
    path: '.cursor/bin/node-path.json',
    required: true,
  },
  {
    id: 'hooks_launcher',
    label: 'Hooks routed through launcher',
    path: null,
    required: true,
    verify: () => checkHooksUseLauncher(),
  },
];

function abs(rel) {
  return join(projectRoot, rel);
}

function present(rel) {
  return existsSync(abs(rel));
}

const SOURCE_ROOT_DIRS = [
  'src',
  'app',
  'apps',
  'lib',
  'cmd',
  'internal',
  'packages',
  'server',
  'api',
  'backend',
  'frontend',
  'web',
  'mobile',
  'routes',
  'handlers',
];
const SOURCE_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|cs|php|rb|swift|vue|svelte)$/i;
const SOURCE_MANIFESTS = [
  'package.json',
  'pyproject.toml',
  'go.mod',
  'Cargo.toml',
  'pom.xml',
  'build.gradle',
  'build.gradle.kts',
  'composer.json',
  'Package.swift',
  'Gemfile',
];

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

function isFeatureListSubstantiveLocal() {
  const featureListPath = abs('gothamFiles/docs/FEATURE_LIST.md');
  if (!existsSync(featureListPath)) return false;
  let text = '';
  try {
    text = readFileSync(featureListPath, 'utf8');
  } catch {
    return false;
  }
  const trimmed = text.replace(/<!--[\s\S]*?-->/g, '').trim();
  if (trimmed.length < 40) return false;
  return /(?:^|\n)\s*(?:\|\s*)?F\d+\b|#\s*F\d+\b|-\s*F\d+\b/m.test(trimmed);
}

function hasSubstantialSource() {
  if (SOURCE_ROOT_DIRS.some((d) => d !== 'src' && existsSync(abs(d))) && countEstateSourceFiles(8) >= 1) {
    return true;
  }
  if (countEstateSourceFiles(8) >= 3) return true;
  const nonNode = SOURCE_MANIFESTS.filter((f) => f !== 'package.json').some((f) => existsSync(abs(f)));
  if (nonNode && countEstateSourceFiles(8) >= 1) return true;
  if (countEstateSourceFiles(8) >= 1 && !existsSync(abs('package.json'))) return true;
  return false;
}

function isBrownfieldFallback() {
  return hasSubstantialSource() && !isFeatureListSubstantiveLocal();
}

async function loadAlfredLib() {
  const candidates = [abs('scripts/alfred-lib.mjs'), join(vendorRoot, 'scripts/alfred-lib.mjs')];
  const libPath = candidates.find((p) => existsSync(p));
  if (!libPath) return null;
  try {
    return await import(pathToFileURL(libPath).href);
  } catch {
    return null;
  }
}

async function detectBrownfield() {
  const lib = await loadAlfredLib();
  if (typeof lib?.hasSubstantialSource === 'function' && typeof lib?.isFeatureListSubstantive === 'function') {
    return lib.hasSubstantialSource() && !lib.isFeatureListSubstantive();
  }
  return isBrownfieldFallback();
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

function seedProjectStatus(stubPath, destPath, brownfield) {
  let text = readFileSync(stubPath, 'utf8');
  if (brownfield) {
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

function patchExistingProjectMode(brownfield, isUpgrade) {
  const statusPath = abs('project-status.yml');
  if (!existsSync(statusPath) || !brownfield || isUpgrade) return null;
  let text = readFileSync(statusPath, 'utf8');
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

function backupScriptIfUpgrade(name, isUpgrade) {
  if (!isUpgrade) return null;
  const dest = abs(join('scripts', name));
  if (!existsSync(dest)) return null;
  const backupDir = abs('gothamFiles/.alfred/backups/scripts');
  mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = join(backupDir, `${name}.${stamp}.bak`);
  copyFile(dest, backupPath);
  return backupPath;
}

function writeInstallManifest(previousManifest, bundleMeta, legacyBackfill = false, ramSafeAudit = null) {
  const dir = abs('gothamFiles/.alfred');
  mkdirSync(dir, { recursive: true });
  const manifestPath = join(dir, 'install-manifest.json');
  const manifest = {
    version: INSTALL_MANIFEST_VERSION,
    installed_at: new Date().toISOString(),
    node: process.execPath,
    node_version: process.versions.node,
    previous_installer_version: previousManifest?.version ?? null,
    bundle_fingerprint: bundleMeta?.bundle_fingerprint ?? previousManifest?.bundle_fingerprint ?? null,
    bundle_built_at: bundleMeta?.built_at ?? previousManifest?.bundle_built_at ?? null,
    previous_bundle_fingerprint: previousManifest?.bundle_fingerprint ?? null,
    legacy_backfill: legacyBackfill || previousManifest?.legacy_backfill || false,
  };
  if (ramSafeAudit) {
    manifest.ram_safe_audit = {
      at: new Date().toISOString(),
      hanging_risk: !!ramSafeAudit.hanging_risk,
      issues: ramSafeAudit.issues ?? [],
      override_sources: ramSafeAudit.override_sources ?? [],
      warned_not_applied: !!ramSafeAudit.hanging_risk,
    };
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return manifestPath;
}

function readInstallManifest() {
  const manifestPath = abs('gothamFiles/.alfred/install-manifest.json');
  if (!existsSync(manifestPath)) return null;
  try {
    return JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    return null;
  }
}

function readInstallManifestVersion() {
  return readInstallManifest()?.version ?? null;
}

function hasInstallManifest() {
  return existsSync(abs('gothamFiles/.alfred/install-manifest.json'));
}

/** Manifest present, or legacy Alfred (Fox + status) before manifest existed. */
function detectUpgradeState() {
  const manifest = readInstallManifest();
  if (manifest) return { isUpgrade: true, legacyBackfill: false, manifest };
  const legacy =
    existsSync(abs('scripts/alfred-fox.mjs')) &&
    existsSync(abs('project-status.yml')) &&
    existsSync(abs('.cursor/skills/alfred/SKILL.md'));
  if (legacy) return { isUpgrade: true, legacyBackfill: true, manifest: null };
  return { isUpgrade: false, legacyBackfill: false, manifest: null };
}

function readBundleSyncMeta(explicitPath = bundleSyncArg) {
  const candidates = [
    explicitPath,
    abs('alfred/bundle-sync.json'),
    resolve(skillRoot, '..', '..', 'bundle-sync.json'),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;
    try {
      return JSON.parse(readFileSync(candidate, 'utf8'));
    } catch {
      /* try next */
    }
  }
  return null;
}

function invalidateOrientationCache(isUpgrade) {
  if (!isUpgrade) return { action: 'skip' };
  const gateDir = abs('gothamFiles/.gate');
  mkdirSync(gateDir, { recursive: true });
  let cleared = 0;
  for (const name of ['orientation.json', 'orientation-detail.json']) {
    const p = join(gateDir, name);
    if (!existsSync(p)) continue;
    rmSync(p, { force: true });
    cleared += 1;
  }
  return cleared ? { action: 'cleared', count: cleared } : { action: 'absent' };
}

async function invalidateOrientationCacheAsync(isUpgrade) {
  if (!isUpgrade) return { action: 'skip' };
  try {
    const lib = await loadAlfredLib();
    if (typeof lib?.invalidateOrientationCache === 'function') {
      return lib.invalidateOrientationCache('upgrade');
    }
  } catch {
    /* fall through */
  }
  return invalidateOrientationCache(isUpgrade);
}

/** Refresh skill tree from deploy bundle before it is pruned (upgrade deploy path). */
function syncSkillFromDeployBundle(isUpgrade) {
  if (!isUpgrade) return { action: 'skip' };
  const bundleSkill = abs('alfred/.cursor/skills/alfred');
  const destSkill = abs('.cursor/skills/alfred');
  if (!existsSync(join(bundleSkill, 'SKILL.md'))) {
    return {
      action: 'warn',
      reason: 'No alfred/ bundle — copy latest alfred/ and run deploy.mjs to refresh skill docs',
    };
  }
  let copied = 0;
  for (const entry of readdirSync(bundleSkill, { withFileTypes: true })) {
    if (entry.name === 'install.mjs') continue;
    const from = join(bundleSkill, entry.name);
    const to = join(destSkill, entry.name);
    if (entry.isDirectory()) copyTree(from, to);
    else copyFile(from, to);
    copied += 1;
  }
  return { action: 'synced', items: copied };
}

function enrichCheckWithUpgrade(check) {
  const manifest = readInstallManifest();
  const bundleMeta = readBundleSyncMeta();
  if (!manifest && !bundleMeta) return check;
  const upgrade = {
    manifest_present: Boolean(manifest),
    bundle_fingerprint: manifest?.bundle_fingerprint ?? null,
    bundle_built_at: manifest?.bundle_built_at ?? null,
    current_bundle_fingerprint: bundleMeta?.bundle_fingerprint ?? null,
    bundle_changed:
      Boolean(manifest?.bundle_fingerprint) &&
      Boolean(bundleMeta?.bundle_fingerprint) &&
      manifest.bundle_fingerprint !== bundleMeta.bundle_fingerprint,
  };
  return { ...check, upgrade };
}

async function migrateProjectStatusYaml(stubPath, destPath) {
  const corePath = abs('scripts/alfred-core.mjs');
  if (!existsSync(corePath)) {
    return { migrated: false, added: [], error: 'scripts/alfred-core.mjs missing' };
  }
  try {
    const mod = await import(pathToFileURL(corePath).href);
    if (typeof mod.migrateProjectStatusText !== 'function') {
      return { migrated: false, added: [], error: 'migrateProjectStatusText unavailable' };
    }
    const result = mod.migrateProjectStatusText(
      readFileSync(destPath, 'utf8'),
      readFileSync(stubPath, 'utf8'),
    );
    if (result.migrated && result.text) writeFileSync(destPath, result.text);
    return result;
  } catch (err) {
    return { migrated: false, added: [], error: err.message };
  }
}

function checkHooksUseLauncher() {
  const hooksPath = abs('.cursor/hooks.json');
  if (!existsSync(hooksPath)) return false;
  let hooks;
  try {
    hooks = JSON.parse(readFileSync(hooksPath, 'utf8'));
  } catch {
    return false;
  }
  for (const entries of Object.values(hooks.hooks ?? {})) {
    for (const entry of entries ?? []) {
      const cmd = entry?.command ?? '';
      if (!cmd) continue;
      const needsLauncher =
        /\.cursor\/hooks\/alfred-/.test(cmd) || /\.cursor\/skills\/impeccable\/scripts\/hook-before-edit/.test(cmd);
      if (needsLauncher && !cmd.includes('alfred-node-launch.mjs')) return false;
    }
  }
  return true;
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

/** Idempotent ignore file — create from stub or append missing stub lines. */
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
  const stubLines = stub
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
  const missing = stubLines.filter((line) => !existing.includes(line));
  if (missing.length === 0) return { action: 'present' };

  const prefix = existing.endsWith('\n') ? existing : `${existing}\n`;
  writeFileSync(destPath, `${prefix}\n# Alfred — added missing patterns\n${missing.join('\n')}\n`);
  return { action: 'patched', added: missing.length };
}

function alfredHookCommand(relScript) {
  const norm = relScript.replace(/\\/g, '/');
  return `node .cursor/hooks/alfred-node-launch.mjs ${norm}`;
}

function normalizeHookCommand(cmd) {
  if (!cmd || typeof cmd !== 'string') return cmd;
  if (cmd.includes('alfred-node-launch.mjs')) return cmd;
  let m = cmd.match(/^node\s+"?(.cursor\/hooks\/alfred-[^"\s]+\.mjs)"?/);
  if (m) return alfredHookCommand(m[1]);
  m = cmd.match(/^node\s+"?(.cursor\/skills\/impeccable\/[^"]+\.mjs)"?/);
  if (m) return alfredHookCommand(m[1]);
  if (/hook-before-edit\.mjs/.test(cmd) && /impeccable/.test(cmd)) {
    return alfredHookCommand('.cursor/skills/impeccable/scripts/hook-before-edit.mjs');
  }
  return cmd;
}

function refreshHookLauncherRoutes() {
  const destPath = abs('.cursor/hooks.json');
  if (!existsSync(destPath)) return { action: 'skip', reason: 'hooks.json missing' };

  const hooks = JSON.parse(readFileSync(destPath, 'utf8'));
  let changed = false;
  for (const [event, entries] of Object.entries(hooks.hooks ?? {})) {
    const next = (Array.isArray(entries) ? entries : []).map((entry) => {
      const command = normalizeHookCommand(entry?.command ?? '');
      if (command !== entry?.command) changed = true;
      return { ...entry, command };
    });
    hooks.hooks[event] = next;
  }
  if (changed) writeFileSync(destPath, `${JSON.stringify(hooks, null, 2)}\n`);
  return { action: changed ? 'refreshed' : 'present' };
}

function installNodeLauncher() {
  const binDir = abs('.cursor/bin');
  const hooksDir = abs('.cursor/hooks');
  mkdirSync(binDir, { recursive: true });
  mkdirSync(hooksDir, { recursive: true });

  writeFileSync(
    join(binDir, 'node-path.json'),
    `${JSON.stringify({ node: process.execPath, installed_at: new Date().toISOString() }, null, 2)}\n`,
  );

  const launcherPath = join(hooksDir, 'alfred-node-launch.mjs');
  const launcherBody = `#!/usr/bin/env node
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
`;
  writeFileSync(launcherPath, launcherBody);
  if (process.platform !== 'win32') {
    try {
      chmodSync(launcherPath, 0o755);
    } catch {
      /* windows */
    }
  }
  return { action: 'installed', node: process.execPath };
}

function mergeHooksJson(includeImpeccableHook = true) {
  const vendorPath = join(vendorRoot, 'hooks.json');
  const destPath = abs('.cursor/hooks.json');
  if (!existsSync(vendorPath)) return { action: 'skip', reason: 'vendor hooks.json missing' };

  const vendor = JSON.parse(readFileSync(vendorPath, 'utf8'));
  const mapEntries = (entries) =>
    (Array.isArray(entries) ? entries : []).map((entry) => ({
      ...entry,
      command: normalizeHookCommand(entry?.command ?? ''),
    }));

  const filterEntry = (entry) => {
    const cmd = entry?.command ?? '';
    if (!includeImpeccableHook && /impeccable\/scripts\/hook-before-edit/.test(cmd)) return false;
    return true;
  };
  const filterList = (entries) => mapEntries(entries).filter(filterEntry);

  if (!existsSync(destPath)) {
    const created = {
      version: vendor.version ?? 1,
      hooks: Object.fromEntries(
        Object.entries(vendor.hooks ?? {}).map(([event, entries]) => [event, filterList(entries)]),
      ),
    };
    writeFileSync(destPath, `${JSON.stringify(created, null, 2)}\n`);
    return { action: 'created' };
  }

  const existing = JSON.parse(readFileSync(destPath, 'utf8'));
  const merged = { version: existing.version ?? vendor.version ?? 1, hooks: { ...existing.hooks } };
  for (const [event, entries] of Object.entries(vendor.hooks ?? {})) {
    const list = filterList(entries);
    const current = Array.isArray(merged.hooks[event])
      ? merged.hooks[event].map((entry) => ({
          ...entry,
          command: normalizeHookCommand(entry?.command ?? ''),
        }))
      : [];
    for (const entry of list) {
      const cmd = entry?.command;
      if (cmd && !current.some((e) => e?.command === cmd)) current.push(entry);
    }
    merged.hooks[event] = includeImpeccableHook ? current : current.filter((e) => filterEntry(e));
  }
  writeFileSync(destPath, `${JSON.stringify(merged, null, 2)}\n`);
  return { action: 'merged' };
}

/** Maker workspace only — leftover alfred-build-bundle.mjs in a client must not keep alfred/. */
function isAlfredSourceProject() {
  return isMakerWorkspace(projectRoot);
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

  try {
    rmSync(bundleDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
    return { action: 'removed', path: 'alfred/' };
  } catch (err) {
    return {
      action: 'skip',
      reason: `could not remove alfred/ (${err.message}) — delete it from the project root`,
    };
  }
}

function runCheck() {
  const items = CHECKS.map((c) => ({
    id: c.id,
    label: c.label,
    path: c.path,
    required: c.required,
    ok: typeof c.verify === 'function' ? c.verify() : present(c.path),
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
    project_root: projectRoot,
  };
}

function checkNodeVersion() {
  const major = Number.parseInt(String(process.versions.node).split('.')[0], 10);
  if (Number.isFinite(major) && major >= MIN_NODE_MAJOR) {
    return { ok: true, version: process.versions.node };
  }
  return {
    ok: false,
    version: process.versions.node,
    error: `Node.js ${MIN_NODE_MAJOR}+ required (found ${process.versions.node}). Install Node 18+ and re-run install.`,
  };
}

function ensureGitRepo(actions) {
  const gitDir = abs('.git');
  if (existsSync(gitDir)) {
    actions.push({ item: 'git', action: 'present' });
    return;
  }
  const init = spawnSync('git', ['init'], { cwd: projectRoot, encoding: 'utf8', stdio: 'pipe' });
  actions.push({
    item: 'git',
    action: init.status === 0 ? 'initialized' : 'skip',
    ...(init.status !== 0 && { reason: 'git not available — init a repo manually for commit gates' }),
  });
}

function detectGatePackageManager() {
  const root = projectRoot;
  const scriptsDir = abs('scripts');
  const lockCandidates = [
    [join(root, 'pnpm-lock.yaml'), 'pnpm'],
    [join(root, 'yarn.lock'), 'yarn'],
    [join(root, 'package-lock.json'), 'npm'],
    [join(scriptsDir, 'pnpm-lock.yaml'), 'pnpm'],
    [join(scriptsDir, 'yarn.lock'), 'yarn'],
    [join(scriptsDir, 'package-lock.json'), 'npm'],
  ];
  for (const [lockPath, pm] of lockCandidates) {
    if (existsSync(lockPath)) return pm;
  }
  if (existsSync(join(root, 'package.json'))) return 'npm';
  return null;
}

function pmAvailable(pm) {
  const r = spawnSync(pm, ['--version'], { cwd: projectRoot, shell: true, encoding: 'utf8' });
  return r.status === 0;
}

async function installGateCoreDeps() {
  const scriptsDir = abs('scripts');
  const scriptsPkg = join(scriptsDir, 'package.json');
  if (!existsSync(scriptsPkg)) {
    return { action: 'skip', reason: 'scripts/package.json missing' };
  }

  const failDetail = (dep, pm) => {
    const detail = (dep.stderr || dep.stdout || '').trim().slice(0, 240);
    return {
      action: 'fail',
      reason: `gate-core deps failed (${pm}): ${detail || `run manually: ${pm} install in scripts/`}`,
    };
  };

  const tryPm = (pm, args) => {
    if (!pmAvailable(pm)) return null;
    const dep = spawnSync(pm, args, {
      cwd: projectRoot,
      stdio: 'pipe',
      shell: true,
      encoding: 'utf8',
      timeout: 120000,
    });
    if (dep.status === 0) return { action: 'installed', pm };
    return failDetail(dep, pm);
  };

  const lockPm = detectGatePackageManager();
  const pmOrder =
    lockPm === 'pnpm'
      ? ['pnpm', 'yarn', 'npm']
      : lockPm === 'yarn'
        ? ['yarn', 'pnpm', 'npm']
        : lockPm === 'npm'
          ? ['npm', 'yarn', 'pnpm']
          : ['yarn', 'pnpm', 'npm'];

  for (const pm of pmOrder) {
    const args =
      pm === 'yarn'
        ? ['install', '--cwd', scriptsDir]
        : pm === 'pnpm'
          ? ['install', '--dir', scriptsDir]
          : ['install', '--prefix', scriptsDir];
    const result = tryPm(pm, args);
    if (result) return result;
  }

  return {
    action: 'fail',
    reason: 'gate-core deps failed — install yarn, pnpm, or npm, then run: npm install --prefix scripts',
  };
}

async function runRetrofitSurvey(actions, { brownfield, isUpgrade }) {
  if (!brownfield || !existsSync(abs('scripts/alfred-fox.mjs'))) return;

  const lib = await loadAlfredLib();
  const fileCount =
    typeof lib?.countEstateSourceFiles === 'function'
      ? lib.countEstateSourceFiles(250)
      : countEstateSourceFiles(250);
  const bucket =
    typeof lib?.estateSizeBucket === 'function'
      ? lib.estateSizeBucket(fileCount)
      : fileCount < 50
        ? 'small'
        : fileCount < 200
          ? 'medium'
          : 'large';

  const contextExists = existsSync(abs('gothamFiles/docs/PROJECT-CONTEXT.md'));
  const mapExists = existsSync(abs('gothamFiles/docs/MAP-REPORT.md'));
  const auditExists = existsSync(abs('gothamFiles/docs/DEPENDENCY_AUDIT.md'));

  if (isUpgrade) {
    actions.push({
      item: 'retrofit_context',
      action: 'skip',
      reason: 'upgrade — say *survey this repo* or run Fox --context if needed',
    });
    actions.push({
      item: 'retrofit_audit',
      action: 'skip',
      reason: 'upgrade — dependency audit skipped (run Fox --dependency-audit manually)',
    });
    if (bucket === 'large' && !mapExists) {
      const map = spawnSync(process.execPath, ['scripts/alfred-fox.mjs', '--map', '--quiet'], {
        cwd: projectRoot,
        encoding: 'utf8',
        timeout: 120000,
      });
      actions.push({
        item: 'retrofit_map',
        action: map.status === 0 ? 'mapped' : 'skip',
        ...(map.status !== 0 && { reason: 'run manually: node scripts/alfred-fox.mjs --map' }),
      });
    }
    return;
  }

  if (!contextExists) {
    const ctx = spawnSync(process.execPath, ['scripts/alfred-fox.mjs', '--context', '--quiet'], {
      cwd: projectRoot,
      encoding: 'utf8',
      timeout: 120000,
    });
    actions.push({
      item: 'retrofit_context',
      action: ctx.status === 0 ? 'context' : 'skip',
      ...(ctx.status !== 0 && { reason: 'run manually: node scripts/alfred-fox.mjs --context' }),
    });
  } else {
    actions.push({ item: 'retrofit_context', action: 'present' });
  }

  if (bucket === 'large' && !mapExists) {
    const map = spawnSync(process.execPath, ['scripts/alfred-fox.mjs', '--map', '--quiet'], {
      cwd: projectRoot,
      encoding: 'utf8',
      timeout: 120000,
    });
    actions.push({
      item: 'retrofit_map',
      action: map.status === 0 ? 'mapped' : 'skip',
      ...(map.status !== 0 && { reason: 'run manually: node scripts/alfred-fox.mjs --map' }),
    });
  }

  if (!auditExists) {
    const audit = spawnSync(process.execPath, ['scripts/alfred-fox.mjs', '--dependency-audit', '--quiet'], {
      cwd: projectRoot,
      encoding: 'utf8',
      timeout: 180000,
    });
    actions.push({
      item: 'retrofit_audit',
      action: audit.status === 0 ? 'recorded' : 'skip',
      ...(audit.status !== 0 && {
        reason: 'dependency audit found critical issues or could not run; inspect DEPENDENCY_AUDIT.md',
      }),
    });
  } else {
    actions.push({ item: 'retrofit_audit', action: 'present' });
  }
}

async function enrichCheckWithCbm(check) {
  const cbmScript = abs('scripts/alfred-cbm.mjs');
  const vendorCbm = join(vendorRoot, 'scripts/alfred-cbm.mjs');
  const cbmModulePath = existsSync(cbmScript) ? cbmScript : existsSync(vendorCbm) ? vendorCbm : null;
  if (!cbmModulePath) return check;
  try {
    const mod = await import(pathToFileURL(cbmModulePath).href);
    const state = mod.detectCbmState(projectRoot);
    check.cbm = {
      enabled: state.enabled,
      binary_present: state.binary_present,
      binary_missing_local: state.binary_missing_local,
      launcher_present: state.launcher_present,
      launcher_missing_local: state.launcher_missing_local,
      legacy_mcp_entry: state.legacy_mcp_entry,
      mcp_uses_launcher: state.mcp_uses_launcher,
      ready: state.ready,
      action: mod.CBM_INSTALL_RETRY ?? 'node scripts/alfred-fox.mjs --cbm-install',
      install_action: 'node .cursor/skills/alfred/install.mjs --install',
    };
  } catch {
    /* optional advisory */
  }
  return check;
}

async function inspectUpgradeAudit() {
  const lib = await loadAlfredLib();
  if (typeof lib?.inspectUpgradeAudit === 'function') return lib.inspectUpgradeAudit();
  if (typeof lib?.inspectRamSafeConfig === 'function') return lib.inspectRamSafeConfig();
  return null;
}

async function runGateDepsOnly() {
  const actions = [];
  const gateDeps = await installGateCoreDeps();
  actions.push({ item: 'gate_core_deps', ...gateDeps });
  const check = await enrichCheckWithCbm(runCheck());
  const ok = gateDeps.action !== 'fail' && check.installed;
  return {
    ok,
    actions,
    check,
    ...(gateDeps.action === 'fail' && {
      error: `${gateDeps.reason}. Retry: ${GATE_DEPS_RECOVERY}`,
      gate_deps_recovery: GATE_DEPS_RECOVERY,
    }),
  };
}

async function inspectRamProfile() {
  const candidates = [abs('scripts/alfred-lib.mjs'), join(vendorRoot, 'scripts/alfred-lib.mjs')];
  const libPath = candidates.find((p) => existsSync(p));
  if (!libPath) return null;
  try {
    const mod = await import(pathToFileURL(libPath).href);
    if (typeof mod.inspectRamSafeConfig !== 'function') return null;
    return mod.inspectRamSafeConfig();
  } catch {
    return null;
  }
}

function printRamProfile(profile) {
  if (!profile?.hanging_risk) return;
  console.log('  RAM         · hanging risk — say: system is hanging');
  for (const issue of profile.issues ?? []) {
    console.log(`  RAM         · ${issue}`);
  }
  for (const override of profile.override_sources ?? []) {
    console.log(`  RAM         · ${override.file}: ${override.key}=${override.from}`);
  }
}

function printUpgradeAudit(audit) {
  if (!audit?.hanging_risk) return;
  console.log('  RAM         · upgrade audit — scheduler settings may hang this machine');
  for (const issue of audit.issues ?? []) {
    console.log(`  RAM         · ${issue}`);
  }
  if (audit.bruce) console.log(`  RAM         · ${audit.bruce}`);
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

function installCursorSurfaces() {
  const installed = { agents: [], commands: [] };
  for (const [kind, relDest] of [
    ['agents', '.cursor/agents'],
    ['commands', '.cursor/commands'],
  ]) {
    const src = join(vendorRoot, kind);
    if (!existsSync(src)) continue;
    const dest = abs(relDest);
    mkdirSync(dest, { recursive: true });
    for (const name of readdirSync(src)) {
      const from = join(src, name);
      if (!statSync(from).isFile()) continue;
      if (kind === 'agents' && !name.endsWith('.md')) continue;
      if (kind === 'commands' && !/\.(md|txt|mdc|markdown)$/i.test(name)) continue;
      copyFile(from, join(dest, name));
      installed[kind].push(name);
    }
  }
  return installed;
}

async function runInstall() {
  const actions = [];
  const nodeCheck = checkNodeVersion();
  if (!nodeCheck.ok) {
    return { ok: false, error: nodeCheck.error, actions };
  }

  if (resolvedRoot.error === 'maker') {
    return {
      ok: false,
      error:
        'Alfred maker workspace — install into a target project: node alfred/deploy.mjs --target /path/to/project',
      actions,
    };
  }

  const brownfield = await detectBrownfield();
  const upgradeState = detectUpgradeState();
  const { isUpgrade, legacyBackfill } = upgradeState;
  const previousManifest = upgradeState.manifest;

  if (isUpgrade) {
    actions.push({ item: 'skill_sync', ...syncSkillFromDeployBundle(isUpgrade) });
    actions.push({ item: 'orientation_cache', ...(await invalidateOrientationCacheAsync(isUpgrade)) });
  }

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

  actions.push({ item: 'node_launcher', ...installNodeLauncher() });

  const hooksMerge = mergeHooksJson(shouldInstallImpeccable());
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
    const backedUp = [];
    for (const name of readdirSync(scriptDir)) {
      if (!name.endsWith('.mjs') && name !== 'package.json') continue;
      if (name.endsWith('.mjs')) {
        const backupPath = backupScriptIfUpgrade(name, isUpgrade);
        if (backupPath) backedUp.push(name);
      }
      copyFile(join(scriptDir, name), abs(join('scripts', name)));
    }
    actions.push({
      item: 'scripts',
      action: 'installed',
      ...(backedUp.length && { backed_up: backedUp.join(', ') }),
    });
    if (backedUp.length) {
      actions.push({ item: 'script_backup', action: 'archived', count: backedUp.length });
    }
  }

  const solsticeSkill = join(vendorRoot, 'skills', 'production-readiness');
  const installSolstice = shouldInstallSolstice();
  if (installSolstice && existsSync(join(solsticeSkill, 'SKILL.md'))) {
    const solsticeDest = abs('.cursor/skills/production-readiness');
    rmSync(solsticeDest, { recursive: true, force: true });
    copyTree(solsticeSkill, solsticeDest);
    actions.push({ item: 'production_readiness', action: 'installed' });
  } else if (!installSolstice) {
    const pruned = pruneOptionalSkill('.cursor/skills/production-readiness');
    actions.push({
      item: 'production_readiness',
      action: pruned.action === 'pruned' ? 'skipped-non-devops' : 'skip',
      reason: 'non-UI / devops_required false — say production readiness to install Solstice',
    });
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

  ensureGitRepo(actions);

  const stub = join(skillRoot, 'templates/project-status.yml.stub');
  const statusPath = abs('project-status.yml');
  if (!existsSync(statusPath) && existsSync(stub)) {
    seedProjectStatus(stub, statusPath, brownfield);
    actions.push({ item: 'status', action: brownfield ? 'created-retrofit' : 'created' });
  } else if (existsSync(statusPath)) {
    const patched = patchExistingProjectMode(brownfield, isUpgrade);
    actions.push({
      item: 'status',
      action: patched ? 'retrofit-mode' : 'present',
    });
  } else {
    actions.push({ item: 'status', action: 'skip', reason: 'stub missing' });
  }

  await runRetrofitSurvey(actions, { brownfield, isUpgrade });

  // impeccable slop detector + Cursor pre-edit hook (zero tokens at runtime).
  // The alfred bundle ships impeccable; deploy copies it before install runs, so this
  // branch should only trigger on bare alfred-only installs (no bundle deploy).
  // ponytail: falls back to npx when bundle is absent — versions may drift.
  // Upgrade path: always deploy via alfred bundle to guarantee version parity.
  const installImpeccable = shouldInstallImpeccable();
  if (!installImpeccable) {
    const pruned = pruneOptionalSkill('.cursor/skills/impeccable');
    actions.push({
      item: 'impeccable',
      action: pruned.action === 'pruned' ? 'skipped-non-ui' : 'skip',
      reason: 'non-UI profile — run npx impeccable install when UI work starts',
    });
  } else if (!present('.cursor/skills/impeccable/scripts/hook-before-edit.mjs')) {
    if (present('.cursor/skills/impeccable/SKILL.md')) {
      actions.push({
        item: 'impeccable',
        action: 'fail',
        reason:
          'Impeccable skill incomplete — redeploy alfred bundle (copy .cursor/skills/impeccable). Do not npx on deploy path.',
      });
    } else {
      const imp = spawnSync(
        'npx',
        ['impeccable', 'install', '--providers=cursor', '--scope=project'],
        { cwd: projectRoot, stdio: 'pipe', shell: true },
      );
      actions.push({
        item: 'impeccable',
        action: imp.status === 0 ? 'installed-via-npx' : 'skip',
        ...(imp.status !== 0 && {
          reason:
            'skill-only install — requires network: npx impeccable install --providers=cursor --scope=project. Prefer deploy bundle.',
        }),
      });
    }
  } else {
    actions.push({ item: 'impeccable', action: 'present' });
  }

  actions.push({ item: 'hooks', ...refreshHookLauncherRoutes() });

  if (pruneBundle) {
    actions.push({ item: 'deploy_bundle', ...pruneDeployBundle() });
  }

  const rulesResult = installRulesHarness();
  actions.push(...(rulesResult.actions ?? []));

  const cursorSurfaces = installCursorSurfaces();
  if (cursorSurfaces.agents.length) {
    actions.push({
      item: 'cursor_agents',
      action: 'installed',
      count: cursorSurfaces.agents.length,
    });
  } else {
    actions.push({ item: 'cursor_agents', action: 'skip', reason: 'vendor/agents missing' });
  }
  if (cursorSurfaces.commands.length) {
    actions.push({
      item: 'cursor_commands',
      action: 'installed',
      count: cursorSurfaces.commands.length,
    });
  } else {
    actions.push({ item: 'cursor_commands', action: 'skip', reason: 'vendor/commands missing' });
  }

  const gateDeps = await installGateCoreDeps();
  actions.push({ item: 'gate_core_deps', ...gateDeps });

  const statusStub = join(skillRoot, 'templates/project-status.yml.stub');
  const statusFile = abs('project-status.yml');
  if (isUpgrade && existsSync(statusStub) && existsSync(statusFile)) {
    const migrated = await migrateProjectStatusYaml(statusStub, statusFile);
    if (migrated.migrated) {
      actions.push({
        item: 'status_migration',
        action: 'migrated',
        fields: (migrated.added ?? []).join(', '),
        ...(migrated.error && !migrated.ok && { validation_error: migrated.error }),
      });
    } else if (migrated.error && gateDeps.action !== 'fail') {
      actions.push({
        item: 'status_migration',
        action: 'skip',
        reason: migrated.error,
      });
    }
  }

  let upgrade_audit = null;
  if (isUpgrade) {
    upgrade_audit = await inspectUpgradeAudit();
    if (upgrade_audit) {
      actions.push({
        item: 'upgrade_audit',
        action: upgrade_audit.hanging_risk ? 'hanging_risk' : 'ok',
        issues: upgrade_audit.issues?.length ?? 0,
      });
    }
  }

  writeInstallManifest(previousManifest, readBundleSyncMeta(), legacyBackfill, upgrade_audit);
  actions.push({
    item: 'install_manifest',
    action: isUpgrade ? (legacyBackfill ? 'legacy_created' : 'updated') : 'created',
  });

  const check = enrichCheckWithUpgrade(await enrichCheckWithCbm(runCheck()));
  const bundleMeta = readBundleSyncMeta();
  const ram_profile = upgrade_audit?.hanging_risk ? upgrade_audit : await inspectRamProfile();
  const ok = check.installed && gateDeps.action !== 'fail';
  return {
    ok,
    ...(gateDeps.action === 'fail' && {
      error: `${gateDeps.reason}. Wiring complete — retry: ${GATE_DEPS_RECOVERY}`,
      gate_deps_recovery: GATE_DEPS_RECOVERY,
    }),
    actions,
    check,
    ram_profile,
    ...(upgrade_audit && { upgrade_audit }),
    upgrade: {
      is_upgrade: isUpgrade,
      legacy_backfill: legacyBackfill,
      bundle_fingerprint: bundleMeta?.bundle_fingerprint ?? previousManifest?.bundle_fingerprint ?? null,
      previous_bundle_fingerprint: previousManifest?.bundle_fingerprint ?? null,
      bundle_changed:
        Boolean(previousManifest?.bundle_fingerprint) &&
        Boolean(bundleMeta?.bundle_fingerprint) &&
        previousManifest.bundle_fingerprint !== bundleMeta.bundle_fingerprint,
      orient_after_ready: isUpgrade,
    },
  };
}

async function main() {
  const nodeCheck = checkNodeVersion();
  if (!nodeCheck.ok) {
    if (jsonOut) {
      console.log(JSON.stringify({ ok: false, error: nodeCheck.error }, null, 2));
    } else {
      printSignalLost();
      console.error(`  ${nodeCheck.error}`);
    }
    process.exit(1);
  }

  if (resolvedRoot.error === 'maker' && (doInstall || doCheck)) {
    const msg =
      'Alfred maker workspace — install into a target project: node alfred/deploy.mjs --target /path/to/project';
    if (jsonOut) {
      console.log(JSON.stringify({ ok: false, error: msg, maker: true }, null, 2));
    } else {
      printSignalLost();
      console.error(`  ${msg}`);
    }
    process.exit(1);
  }

  if (gateDepsOnly) {
    const result = await runGateDepsOnly();
    if (jsonOut) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.ok) {
      printBatSignal('GATE DEPS READY');
      console.log(`  Gatekeeper  · yaml sentinel ready (${result.actions?.[0]?.pm ?? 'npm'})`);
    } else {
      printSignalLost();
      for (const err of collectErrors(result)) console.error(`  ${err}`);
    }
    process.exit(result.ok ? 0 : 1);
    return;
  }

  if (doInstall) {
    const result = await runInstall();
    if (jsonOut) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.ok) {
      printBatSignal('CAVE READY');
      for (const a of result.actions ?? []) {
        const line = themedLine(a.item, a.action);
        if (line) console.log(`  ${line}`);
      }
      if (result.check?.cbm?.launcher_missing_local) {
        console.log('  Graph       · CBM launcher missing — run install.mjs --install first');
      } else if (result.check?.cbm?.legacy_mcp_entry && !result.check?.cbm?.mcp_uses_launcher) {
        console.log('  Graph       · CBM legacy mcp.json — run Fox --cbm-install to migrate launcher');
      } else if (result.check?.cbm?.binary_missing_local) {
        console.log('  Graph       · CBM binary missing on this machine — run Fox --cbm-install');
      }
      printUpgradeAudit(result.upgrade_audit);
      if (!result.upgrade_audit?.hanging_risk) printRamProfile(result.ram_profile);
      if (result.upgrade?.is_upgrade) {
        const fp = result.upgrade.bundle_fingerprint;
        if (fp) console.log(`  Satchel     · bundle ${String(fp).slice(0, 12)}…`);
        if (result.upgrade.legacy_backfill) {
          console.log('  Ledger      · legacy Alfred project — manifest backfilled');
        }
        if (result.upgrade.orient_after_ready) {
          console.log('  Fox         · run orient after reload — say Alfred ready');
        }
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
    const check = enrichCheckWithUpgrade(await enrichCheckWithCbm(runCheck()));
    const ram_profile = await inspectRamProfile();
    if (ram_profile) check.ram_profile = ram_profile;
    if (jsonOut) {
      console.log(JSON.stringify(check, null, 2));
    } else if (check.installed) {
      printBatSignal('PATROL CHECK');
      if (check.cbm?.launcher_missing_local) {
        console.log('  Graph       · CBM launcher missing — run install.mjs --install first');
      } else if (check.cbm?.legacy_mcp_entry && !check.cbm?.mcp_uses_launcher) {
        console.log('  Graph       · CBM legacy mcp.json — run Fox --cbm-install to migrate');
      } else if (check.cbm?.binary_missing_local) {
        console.log('  Graph       · CBM binary missing on this machine — run Fox --cbm-install');
      }
      printRamProfile(ram_profile);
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
