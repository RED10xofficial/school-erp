#!/usr/bin/env node
/**
 * Shared Alfred state + artifact checks (Bat-computer + Gatekeeper).
 */
import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  realpathSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'path';
import { spawnSync } from 'child_process';
import { createHash } from 'crypto';
import { homedir } from 'os';
import {
  parseProjectStatusDocument,
  yamlDocTopVal,
  yamlDocNestedVal,
  yamlDocFeatureField,
  parseOpenApiPathsFromDocument,
  parseAlfredTomlText,
  parseLicensePolicyList,
  SECRET_SCAN_PATTERNS,
  validateProjectStatusStructure,
  detectPackageManager,
  runPackageScript,
  serialTestWorkerArgs,
  runPackageManagerCommand,
  parseDxSetupVerifyCommands,
  runVerifyCommand,
  computeCodeFingerprint,
  isVerifyEvidenceStale,
  validatePrdAcQuality,
  validatePrdEdgeCaseHarvest,
  validateOpenApiSchemas,
  validateSecurityDocQuality,
  validateDatabaseDocQuality,
  suggestGothamLiteTrack,
  inferDevOpsRequired,
  validateCostModelQuality,
  validateScalingForecastQuality,
  validatePlatformOpsQuality,
  validateCostInfraSync,
  featureLoopGateMandatory,
  parallelDispatchEnabled,
  maxParallelTasks,
  sequentialDispatchRequired,
  hasYamlParser,
  detectExistingFoundation,
} from './alfred-core.mjs';
import { detectRuleContext, environmentRuleItems, writeAlfredProjectRule } from './alfred-rules.mjs';
import {
  CBM_DOCS_URL,
  CBM_RULE_REL,
  detectCbmState,
  installCbm,
  scanCbm,
  shouldOfferCbm,
  writeCodebaseMemoryCursorRule,
} from './alfred-cbm.mjs';

export {
  CBM_DOCS_URL,
  CBM_RULE_REL,
  detectCbmState,
  installCbm,
  scanCbm,
  shouldOfferCbm,
  writeCodebaseMemoryCursorRule,
  mergeCbmMcpJson,
} from './alfred-cbm.mjs';

export const root = process.cwd();
export {
  hasYamlParser,
  computeCodeFingerprint,
  suggestGothamLiteTrack,
  inferDevOpsRequired,
  validateCostModelQuality,
  validateScalingForecastQuality,
  validatePlatformOpsQuality,
  validateCostInfraSync,
  featureLoopGateMandatory,
  validatePrdEdgeCaseHarvest,
  maxParallelTasks,
  sequentialDispatchRequired,
  parallelDispatchEnabled,
};
export const MAX_PREFLIGHT = 5;

function hashText(text) {
  return createHash('sha256').update(text ?? '').digest('hex').slice(0, 16);
}

function writeTextAtomic(path, text) {
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(temp, text);
  renameSync(temp, path);
}

export function writeJsonAtomic(path, payload) {
  writeTextAtomic(path, `${JSON.stringify(payload, null, 2)}\n`);
}

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function withFileLock(path, update, options = {}) {
  mkdirSync(dirname(path), { recursive: true });
  const lockPath = `${path}.lock`;
  const staleMs = options.staleMs ?? 30000;
  const attempts = options.attempts ?? 80;
  const sleepMs = options.sleepMs ?? 25;
  let fd;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      fd = openSync(lockPath, 'wx');
      break;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
      try {
        if (Date.now() - statSync(lockPath).mtimeMs > staleMs) unlinkSync(lockPath);
      } catch {
        /* lock disappeared */
      }
      sleepSync(sleepMs);
    }
  }
  if (fd == null) throw new Error(`Timed out waiting for ${basename(path)} lock`);
  try {
    return update();
  } finally {
    closeSync(fd);
    try {
      unlinkSync(lockPath);
    } catch {
      /* already removed */
    }
  }
}

export function isValidFeatureId(fid) {
  return /^F[1-9]\d*$/.test(String(fid ?? ''));
}

export function resolveContainedRelativePath(base, candidate) {
  if (!candidate || isAbsolute(candidate)) return null;
  const lexicalBase = resolve(base);
  const target = resolve(lexicalBase, candidate);
  const rel = relative(lexicalBase, target);
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    return null;
  }
  if (!existsSync(lexicalBase)) return null;
  let ancestor = target;
  while (!existsSync(ancestor)) {
    const parent = dirname(ancestor);
    if (parent === ancestor) return null;
    ancestor = parent;
  }
  try {
    const realBase = realpathSync(lexicalBase);
    const realAncestor = realpathSync(ancestor);
    const realRel = relative(realBase, realAncestor);
    if (realRel === '..' || realRel.startsWith(`..${sep}`) || isAbsolute(realRel)) return null;
  } catch {
    return null;
  }
  return target;
}

/** Team cap via custom.toml — clamped to MAX_PREFLIGHT (fox.md). */
export function maxContextFiles(config) {
  const raw = Number(config?.max_context_files);
  if (!Number.isFinite(raw) || raw < 1) return MAX_PREFLIGHT;
  return Math.min(Math.floor(raw), MAX_PREFLIGHT);
}

function featureStateFingerprint(text, fid) {
  const block = featureBlock(text, fid);
  const prd = findPrdPath(fid);
  const oa = openapiPath(fid);
  let extra = '';
  if (prd && existsSync(prd)) extra += String(statSync(prd).mtimeMs);
  if (oa && existsSync(oa)) extra += String(statSync(oa).mtimeMs);
  return hashText(`${block}|${extra}`);
}

const SOURCE_EXT = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.py',
  '.go',
  '.rs',
  '.java',
  '.kt',
  '.kts',
  '.cs',
  '.fs',
  '.php',
  '.rb',
  '.swift',
  '.vue',
  '.svelte',
]);
const WALK_SKIP = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  'coverage',
  'gothamFiles',
  '.cursor',
  'scripts',
  'vendor',
  'target',
  '.venv',
  'venv',
  '__pycache__',
  '.codebase-memory',
]);

export const SUB_STEPS = [
  { field: 'design', step: '0', label: 'Design prep — PRD screen mapping (sub-step 0)' },
  { field: 'spike', step: '0.5', label: 'Spike (sub-step 0.5)', needsHighRisk: true },
  { field: 'openapi', step: '1', label: 'OpenAPI contract (sub-step 1)' },
  { field: 'tests', step: '2', label: 'Tests first — must fail (sub-step 2)' },
  { field: 'e2e', step: '2.5', label: 'E2E journey tests (sub-step 2.5)', needsE2e: true },
  { field: 'backend', step: '3', label: 'Backend loop (sub-step 3)' },
  { field: 'observability', step: '3.5', label: 'Observability wiring (sub-step 3.5)', needsObservability: true },
  { field: 'frontend', step: '4', label: 'Frontend loop (sub-step 4)' },
  { field: 'code_review', step: '4.5', label: 'Code review gate (sub-step 4.5)' },
];

export const DEFAULT_SUB_STEP_LOAD = {
  design_system: ['design', 'design_craft', 'accessibility'],
  '0': ['design', 'design_craft', 'frontend'],
  '1': ['backend'],
  '2': ['testing', 'process'],
  '3': ['backend', 'database'],
  '3.5': ['backend'],
  '4': ['frontend', 'design_craft', 'performance'],
  '4.5': ['accessibility', 'design_craft'], // motion_craft injected when procured + motion enabled
};

/** Bundled Impeccable skill path (Alfred deploy always ships this). */
export const IMPECCABLE_SKILL_REL = '.cursor/skills/impeccable/SKILL.md';

const FEATURE_ORDER = ['design', 'spike', 'openapi', 'tests', 'e2e', 'backend', 'observability', 'frontend', 'code_review', 'demo_approved'];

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

/** Manifest or source-shaped directory present — not sufficient alone for brownfield. */
export function hasSourceScaffold() {
  return (
    SOURCE_MANIFESTS.some((f) => existsSync(join(root, f))) ||
    SOURCE_ROOT_DIRS.some((d) => existsSync(join(root, d)))
  );
}

/** Count real source files under common roots (caps walk for install/orient speed). */
export function countEstateSourceFiles(limit = 40) {
  const out = [];
  for (const d of SOURCE_ROOT_DIRS) {
    walkSource(join(root, d), out);
    if (out.length >= limit) return out.length;
  }
  // .csproj / .vbproj at repo root or one level down
  try {
    for (const e of readdirSync(root, { withFileTypes: true })) {
      if (e.isFile() && /\.(csproj|vbproj|fsproj)$/i.test(e.name)) out.push(join(root, e.name));
      if (e.isDirectory() && !WALK_SKIP.has(e.name)) {
        try {
          for (const inner of readdirSync(join(root, e.name), { withFileTypes: true })) {
            if (inner.isFile() && /\.(csproj|vbproj|fsproj)$/i.test(inner.name)) {
              out.push(join(root, e.name, inner.name));
            }
          }
        } catch {
          /* skip */
        }
      }
      if (out.length >= limit) return out.length;
    }
  } catch {
    /* skip */
  }
  return out.length;
}

/**
 * Meaningful brownfield estate — not bare package.json / empty src from `yarn init`.
 * Used for RETROFIT detection and durable engagement fallback.
 */
export function hasSubstantialSource() {
  if (SOURCE_ROOT_DIRS.some((d) => d !== 'src' && existsSync(join(root, d)))) {
    // apps/packages/lib/etc. present → brownfield even if sparsely filled
    if (countEstateSourceFiles(8) >= 1) return true;
  }
  if (countEstateSourceFiles(8) >= 3) return true;
  // Non-Node manifests with any source file
  const nonNode = SOURCE_MANIFESTS.filter((f) => f !== 'package.json').some((f) =>
    existsSync(join(root, f))
  );
  if (nonNode && countEstateSourceFiles(8) >= 1) return true;
  // .csproj-only roots
  if (countEstateSourceFiles(8) >= 1 && !existsSync(join(root, 'package.json'))) return true;
  return false;
}

/** @deprecated use hasSubstantialSource for brownfield; kept for callers expecting any scaffold */
export function hasSourceCode() {
  return hasSourceScaffold();
}

/** FEATURE_LIST that actually lists features — stub/empty files must not exit RETROFIT. */
export function isFeatureListSubstantive(featureListPath = join(root, 'gothamFiles/docs/FEATURE_LIST.md')) {
  if (!existsSync(featureListPath)) return false;
  let text = '';
  try {
    text = readFileSync(featureListPath, 'utf8');
  } catch {
    return false;
  }
  const trimmed = text.replace(/<!--[\s\S]*?-->/g, '').trim();
  if (trimmed.length < 40) return false;
  // At least one F-id feature marker (table row, heading, or list)
  return /(?:^|\n)\s*(?:\|\s*)?F\d+\b|#\s*F\d+\b|-\s*F\d+\b/m.test(trimmed);
}

export function yamlVal(text, key) {
  const parsed = parseProjectStatusDocument(text);
  if (parsed.ok) {
    const fromDoc = yamlDocTopVal(parsed.doc, key);
    if (fromDoc != null) return fromDoc;
  }
  const m = text.match(new RegExp(`^${key}:\\s*["']?([^"'\n#]+)["']?`, 'm'));
  return m ? m[1].trim() : null;
}

export function yamlNestedVal(text, section, key) {
  const parsed = parseProjectStatusDocument(text);
  if (parsed.ok) {
    const fromDoc = yamlDocNestedVal(parsed.doc, section, key);
    if (fromDoc != null) return fromDoc;
  }
  const sectionMatch = text.match(new RegExp(`^${section}:\\s*(?:#.*)?$`, 'm'));
  if (!sectionMatch || sectionMatch.index == null) return null;
  const tail = text.slice(sectionMatch.index + sectionMatch[0].length);
  const nextSection = tail.search(/^[a-z_][a-z0-9_]*:\s*.*$/m);
  const block = nextSection < 0 ? tail : tail.slice(0, nextSection);
  const m = block.match(new RegExp(`^\\s+${key}:\\s*["']?([^"'\n#]*)["']?`, 'm'));
  return m ? m[1].trim() : null;
}

const TEAM_COLLABORATION = new Set(['solo', 'sequential', 'paired', 'parallel_owners']);

export function readTeamState(statusText = '') {
  const mode = yamlNestedVal(statusText, 'team', 'mode') || 'solo';
  const sizeRaw = Number(yamlNestedVal(statusText, 'team', 'size') ?? 1);
  const size = Number.isFinite(sizeRaw) && sizeRaw >= 1 ? Math.floor(sizeRaw) : 1;
  const collaborationRaw = yamlNestedVal(statusText, 'team', 'collaboration') || '';
  const collaboration = TEAM_COLLABORATION.has(collaborationRaw)
    ? collaborationRaw
    : mode === 'solo' && size === 1
      ? 'solo'
      : '';
  const confirmedRaw = yamlNestedVal(statusText, 'team', 'confirmed');
  const kickoffDone = phaseIsDone(statusText, 'kickoff');
  const confirmed =
    confirmedRaw === 'true' ||
    (confirmedRaw == null && kickoffDone);
  const parallelRequested = yamlNestedVal(statusText, 'team', 'parallel_work_enabled') === 'true';
  const ceremonyExplicit = yamlNestedVal(statusText, 'project', 'ceremony_tier');
  const track = yamlNestedVal(statusText, 'project', 'track') ?? 'gotham';
  const featureCount = parseFeatures(statusText).length;
  const ceremony_tier =
    ceremonyExplicit ||
    (track === 'oracle' || featureCount > 20
      ? 'enterprise'
      : size > 1 || featureCount > 5
        ? 'standard'
        : 'lite');
  return {
    mode,
    size,
    collaboration,
    confirmed,
    parallel_work_enabled:
      confirmed && collaboration === 'parallel_owners' && parallelRequested,
    ceremony_tier,
  };
}

export function isGreenfieldTeamConfirmed(statusText = '') {
  const mode = statusText.match(/^mode:\s*(\S+)/m)?.[1] ?? detectMode();
  if (mode === 'RETROFIT') return true;
  const track = yamlNestedVal(statusText, 'project', 'track') ?? 'gotham';
  if (track === 'bat-signal' || track === 'nano') return true;
  return readTeamState(statusText).confirmed;
}

export function projectRequiresDesignSources(statusText = '') {
  return projectHasUiSurface(statusText);
}

/** Map project.type → default delivery surface(s). */
export const TYPE_TO_DELIVERY_SURFACES = {
  'web-app': ['web'],
  api: ['api'],
  'mobile-backend': ['api'],
  mobile: ['mobile'],
  desktop: ['desktop'],
  cli: ['cli'],
  library: ['library'],
  'game-native': ['desktop'],
};

const UI_DELIVERY_SURFACES = new Set(['web', 'mobile', 'desktop']);
const HOSTED_DELIVERY_SURFACES = new Set(['web', 'api']);
const VALID_DELIVERY_SURFACES = new Set([
  'web',
  'api',
  'mobile',
  'desktop',
  'cli',
  'library',
]);

/** Parse `delivery_surfaces: [a, b]` or multiline `- a` under project. */
export function deliverySurfacesFromStatus(statusText = '') {
  if (!statusText) return [];
  const sectionMatch = statusText.match(/^project:\s*(?:#.*)?$/m);
  if (!sectionMatch || sectionMatch.index == null) {
    // Fallback: top-level search (some stubs indent under project only)
    const inline = statusText.match(/^\s+delivery_surfaces:\s*\[([^\]]*)\]/m);
    if (inline) {
      return inline[1]
        .split(',')
        .map((s) => s.trim().replace(/^["']|["']$/g, ''))
        .filter((s) => VALID_DELIVERY_SURFACES.has(s));
    }
    return [];
  }
  const tail = statusText.slice(sectionMatch.index + sectionMatch[0].length);
  const nextSection = tail.search(/^[a-z_][a-z0-9_]*:\s*.*$/m);
  const block = nextSection < 0 ? tail : tail.slice(0, nextSection);
  const inline = block.match(/^\s+delivery_surfaces:\s*\[([^\]]*)\]/m);
  if (inline) {
    return inline[1]
      .split(',')
      .map((s) => s.trim().replace(/^["']|["']$/g, ''))
      .filter((s) => VALID_DELIVERY_SURFACES.has(s));
  }
  const listHead = block.match(/^\s+delivery_surfaces:\s*(?:#.*)?$/m);
  if (!listHead || listHead.index == null) return [];
  const after = block.slice(listHead.index + listHead[0].length);
  const surfaces = [];
  for (const line of after.split('\n')) {
    const item = line.match(/^\s+-\s+["']?([a-z-]+)["']?\s*(?:#.*)?$/);
    if (!item) {
      if (/^\s+[a-z_][a-z0-9_]*:/.test(line)) break;
      continue;
    }
    if (VALID_DELIVERY_SURFACES.has(item[1])) surfaces.push(item[1]);
  }
  return surfaces;
}

export function surfacePathsFromStatus(statusText = '') {
  const paths = {};
  const sectionMatch = statusText.match(/^project:\s*(?:#.*)?$/m);
  if (!sectionMatch || sectionMatch.index == null) return paths;
  const tail = statusText.slice(sectionMatch.index + sectionMatch[0].length);
  const nextSection = tail.search(/^[a-z_][a-z0-9_]*:\s*.*$/m);
  const block = nextSection < 0 ? tail : tail.slice(0, nextSection);
  const mapHead = block.match(/^\s+surface_paths:\s*(?:#.*)?$/m);
  if (!mapHead || mapHead.index == null) {
    // inline empty {}
    return paths;
  }
  const after = block.slice(mapHead.index + mapHead[0].length);
  for (const line of after.split('\n')) {
    const m = line.match(/^\s+([a-z]+):\s*["']?([^"'#\n]+?)["']?\s*(?:#.*)?$/);
    if (!m) {
      if (/^\s+[a-z_][a-z0-9_]*:/.test(line) && !/^\s+[a-z]+:/.test(line)) break;
      if (/^\s+[a-z_][a-z0-9_]*:/.test(line) && !VALID_DELIVERY_SURFACES.has(line.trim().split(':')[0])) break;
      continue;
    }
    const key = m[1];
    const val = m[2].trim();
    if (VALID_DELIVERY_SURFACES.has(key) && val && val !== '{}') paths[key] = val;
  }
  return paths;
}

export function hasDeliverySurface(statusText = '', surface) {
  return deliverySurfacesFromStatus(statusText).includes(surface);
}

function detectAppDirSurface(appDir, name) {
  const lower = String(name).toLowerCase();
  const pkgPath = join(appDir, 'package.json');
  let pkg = '';
  if (existsSync(pkgPath)) {
    try {
      pkg = readFileSync(pkgPath, 'utf8').toLowerCase();
    } catch {
      pkg = '';
    }
  }
  const pubspecPath = join(appDir, 'pubspec.yaml');
  if (existsSync(pubspecPath)) {
    try {
      if (/flutter:/.test(readFileSync(pubspecPath, 'utf8'))) return 'mobile';
    } catch {
      /* ignore */
    }
  }
  const hasExpo =
    existsSync(join(appDir, 'app.json')) ||
    existsSync(join(appDir, 'app.config.js')) ||
    existsSync(join(appDir, 'app.config.ts')) ||
    /"expo"|react-native/.test(pkg);
  const hasViteNext =
    existsSync(join(appDir, 'vite.config.ts')) ||
    existsSync(join(appDir, 'vite.config.js')) ||
    existsSync(join(appDir, 'next.config.js')) ||
    existsSync(join(appDir, 'next.config.mjs')) ||
    existsSync(join(appDir, 'next.config.ts')) ||
    existsSync(join(appDir, 'index.html'));
  const hasServer =
    existsSync(join(appDir, 'wrangler.toml')) ||
    /"hono"|"express"|"fastify"|"@nestjs|"koa"/.test(pkg) ||
    existsSync(join(appDir, 'src', 'server.ts')) ||
    existsSync(join(appDir, 'src', 'index.ts'));

  if (/mobile|ios|android|expo|rn/.test(lower) || hasExpo) return 'mobile';
  if (/api|server|backend|bff|service/.test(lower) || (hasServer && !hasViteNext)) return 'api';
  if (/web|admin|frontend|www|app/.test(lower) || hasViteNext) return 'web';
  if (/desktop|electron|tauri/.test(lower)) return 'desktop';
  if (/cli|bin/.test(lower)) return 'cli';
  return null;
}

function scanWorkspaceChildDir(scanRoot, parentRel, entName, surfaces, paths, sources) {
  const rel = `${parentRel}/${entName}`;
  const surface = detectAppDirSurface(join(scanRoot, parentRel, entName), entName);
  if (!surface) return;
  surfaces.add(surface);
  if (!paths[surface]) paths[surface] = rel;
  sources.push(rel);
}

function scanWorkspaceRoots(scanRoot, surfaces, paths, sources) {
  for (const parent of ['apps', 'packages']) {
    const dir = join(scanRoot, parent);
    if (!existsSync(dir)) continue;
    try {
      for (const ent of readdirSync(dir, { withFileTypes: true })) {
        if (!ent.isDirectory() || ent.name.startsWith('.')) continue;
        scanWorkspaceChildDir(scanRoot, parent, ent.name, surfaces, paths, sources);
      }
    } catch {
      /* ignore */
    }
  }
  for (const name of ['client', 'mobile', 'web', 'api']) {
    const dir = join(scanRoot, name);
    if (!existsSync(dir) || !statSync(dir).isDirectory()) continue;
    const surface = detectAppDirSurface(dir, name);
    if (!surface) continue;
    surfaces.add(surface);
    if (!paths[surface]) paths[surface] = name;
    sources.push(name);
  }
}

/** Default surfaces for project.type — web-app may gain api when stack.backend is set. */
export function expectedSurfacesForProjectType(type, statusText = '') {
  const base = TYPE_TO_DELIVERY_SURFACES[type];
  if (!base) return [];
  const set = new Set(base);
  if (type === 'web-app') {
    const backend = statusText.match(/^\s+backend:\s*["']?([^"'\n#]+)/m)?.[1]?.trim();
    if (backend && backend !== '""' && backend.toLowerCase() !== 'none') set.add('api');
  }
  return ['web', 'api', 'mobile', 'desktop', 'cli', 'library'].filter((s) => set.has(s));
}

/**
 * Detect delivery surfaces from yaml + repo layout + ARCHITECTURE.
 * Does not mutate project-status.yml — Alfred/Fox persist the result.
 * Pass ignoreDeclared: true to compare repo signals against yaml without yaml bias.
 */
export function detectDeliverySurfaces({ statusText = '', scanRoot = root, ignoreDeclared = false } = {}) {
  const surfaces = new Set(ignoreDeclared ? [] : deliverySurfacesFromStatus(statusText));
  const paths = ignoreDeclared ? {} : { ...surfacePathsFromStatus(statusText) };
  const sources = [];

  if (!ignoreDeclared && surfaces.size) sources.push('yaml');

  const type = projectTypeFromStatus(statusText);
  if (surfaces.size === 0 && type && TYPE_TO_DELIVERY_SURFACES[type]) {
    for (const s of TYPE_TO_DELIVERY_SURFACES[type]) surfaces.add(s);
    sources.push('project.type');
  }

  // stack.backend set → api surface
  const backend = statusText.match(/^\s+backend:\s*["']?([^"'\n#]+)/m)?.[1]?.trim();
  if (backend && backend !== '""' && backend.toLowerCase() !== 'none') {
    surfaces.add('api');
    sources.push('stack.backend');
  }
  const frontend = statusText.match(/^\s+frontend:\s*["']?([^"'\n#]+)/m)?.[1]?.trim();
  if (frontend && frontend !== '""' && frontend.toLowerCase() !== 'none') {
    if (/react native|expo|\brn\b/i.test(frontend)) surfaces.add('mobile');
    else if (!/cli|library/i.test(frontend)) surfaces.add('web');
    sources.push('stack.frontend');
  }

  scanWorkspaceRoots(scanRoot, surfaces, paths, sources);

  // Root-level mobile / web / api
  if (
    existsSync(join(scanRoot, 'app.json')) ||
    existsSync(join(scanRoot, 'app.config.js')) ||
    existsSync(join(scanRoot, 'app.config.ts'))
  ) {
    surfaces.add('mobile');
    if (!paths.mobile) paths.mobile = '.';
    sources.push('root-expo');
  }
  if (existsSync(join(scanRoot, 'android')) && existsSync(join(scanRoot, 'ios'))) {
    surfaces.add('mobile');
    if (!paths.mobile) paths.mobile = '.';
    sources.push('native-dirs');
  }

  const archPath = join(scanRoot, 'gothamFiles/docs/ARCHITECTURE.md');
  if (existsSync(archPath)) {
    try {
      const arch = readFileSync(archPath, 'utf8').toLowerCase();
      if (/apps\/mobile|react native|expo/.test(arch)) {
        surfaces.add('mobile');
        sources.push('ARCHITECTURE');
      }
      if (/apps\/web|vite|next\.js/.test(arch)) {
        surfaces.add('web');
        sources.push('ARCHITECTURE');
      }
      if (/apps\/api|express|hono|fastapi|backend/.test(arch)) {
        surfaces.add('api');
        sources.push('ARCHITECTURE');
      }
    } catch {
      /* ignore */
    }
  }

  // OUT_OF_SCOPE — drop mobile if explicitly deferred
  const oos = join(scanRoot, 'gothamFiles/docs/OUT_OF_SCOPE.md');
  if (existsSync(oos)) {
    try {
      const t = readFileSync(oos, 'utf8').toLowerCase();
      if (/\bno mobile\b|\nmobile (?:app )?out of scope|not in v1.*mobile|mobile.*not in v1/.test(t)) {
        surfaces.delete('mobile');
        delete paths.mobile;
        sources.push('OUT_OF_SCOPE-drop-mobile');
      }
    } catch {
      /* ignore */
    }
  }

  const ordered = ['web', 'api', 'mobile', 'desktop', 'cli', 'library'].filter((s) => surfaces.has(s));
  return {
    surfaces: ordered,
    surface_paths: paths,
    sources: [...new Set(sources)],
    has_ui: ordered.some((s) => UI_DELIVERY_SURFACES.has(s)),
    hosted: ordered.some((s) => HOSTED_DELIVERY_SURFACES.has(s)),
  };
}

const SOLSTICE_SURFACE_SECTIONS = {
  web: /##\s*Web\b/i,
  api: /##\s*API\b/i,
  mobile: /##\s*Mobile\b/i,
  desktop: /##\s*Desktop\b/i,
  cli: /##\s*CLI\b/i,
  library: /##\s*Library\b/i,
};

/** Compare declared yaml vs repo-inferred surfaces and project.type expectations. */
export function reconcileDeliverySurfaces({ statusText = '', scanRoot = root } = {}) {
  const declared = deliverySurfacesFromStatus(statusText);
  const detected = detectDeliverySurfaces({ statusText, scanRoot });
  const inferred = detectDeliverySurfaces({ statusText, scanRoot, ignoreDeclared: true });
  const type = projectTypeFromStatus(statusText);
  const typeExpected = type ? expectedSurfacesForProjectType(type, statusText) : [];
  const missingInDeclared = inferred.surfaces.filter((s) => !declared.includes(s));
  const extraInDeclared = declared.filter((s) => !inferred.surfaces.includes(s));
  const typeSurfaceMismatch = [];
  if (type && declared.length) {
    if (type === 'mobile' && !declared.includes('mobile')) {
      typeSurfaceMismatch.push('project.type mobile but delivery_surfaces lacks mobile');
    }
    if (type === 'api' && !declared.includes('api')) {
      typeSurfaceMismatch.push('project.type api but delivery_surfaces lacks api');
    }
    if (type === 'web-app' && !declared.includes('web')) {
      typeSurfaceMismatch.push('project.type web-app but delivery_surfaces lacks web');
    }
    for (const s of typeExpected) {
      if (!declared.includes(s)) {
        typeSurfaceMismatch.push(`project.type ${type} expects ${s} in delivery_surfaces`);
      }
    }
  }
  return {
    declared,
    detected: detected.surfaces,
    inferred: inferred.surfaces,
    missing_in_declared: missingInDeclared,
    extra_in_declared: extraInDeclared,
    type_surface_mismatch: [...new Set(typeSurfaceMismatch)],
    needs_sync: declared.length === 0 && detected.surfaces.length > 0,
    aligned:
      declared.length > 0 &&
      missingInDeclared.length === 0 &&
      extraInDeclared.length === 0 &&
      typeSurfaceMismatch.length === 0,
  };
}

export function updateProjectDeliveryFields(text, surfaces, paths = {}) {
  const sectionMatch = text.match(/^project:\s*(?:#.*)?$/m);
  if (!sectionMatch || sectionMatch.index == null) return text;
  const start = sectionMatch.index + sectionMatch[0].length;
  const tail = text.slice(start);
  const nextOffset = tail.search(/^[a-z_][a-z0-9_]*:\s*(?:$|[^\s])/m);
  const end = nextOffset < 0 ? text.length : start + nextOffset;
  let body = text.slice(start, end);
  const inline = `[${surfaces.join(', ')}]`;
  if (/^\s+delivery_surfaces:/m.test(body)) {
    body = body.replace(
      /^\s+delivery_surfaces:\s*(?:\[[^\]]*\]|(?:#.*)?)\s*(?:\n\s+-\s+\S+)*\s*/m,
      `  delivery_surfaces: ${inline}\n`
    );
  } else {
    body = `${body.trimEnd()}\n  delivery_surfaces: ${inline}\n`;
  }
  const pathEntries = Object.entries(paths).filter(([k]) => surfaces.includes(k));
  const pathsBlock = pathEntries.length
    ? `  surface_paths:\n${pathEntries.map(([k, v]) => `    ${k}: ${v}`).join('\n')}\n`
    : '  surface_paths: {}\n';
  if (/^\s+surface_paths:/m.test(body)) {
    body = body.replace(
      /^\s+surface_paths:\s*(?:\{\}|(?:#.*)?)\s*(?:\n\s+[a-z]+:\s+\S+)*\s*/m,
      pathsBlock
    );
  } else {
    body = body.replace(/(^\s+delivery_surfaces:.*\n)/m, `$1${pathsBlock}`);
  }
  return `${text.slice(0, start)}${body}${text.slice(end)}`;
}

/** Persist detected surfaces when yaml list is empty (migration + orient auto-sync). */
export function syncDeclaredDeliverySurfacesIfEmpty({ force = false } = {}) {
  const path = join(root, 'project-status.yml');
  if (!existsSync(path)) return { ok: false, synced: false, reason: 'project-status.yml missing' };
  let result = { ok: false, synced: false };
  withFileLock(path, () => {
    const text = readFileSync(path, 'utf8');
    const declared = deliverySurfacesFromStatus(text);
    if (declared.length > 0 && !force) {
      result = { ok: true, synced: false, reason: 'already declared' };
      return;
    }
    const type = projectTypeFromStatus(text);
    if (!type && !force) {
      result = { ok: true, synced: false, reason: 'project.type unset' };
      return;
    }
    const detected = detectDeliverySurfaces({ statusText: text });
    if (detected.surfaces.length === 0) {
      result = { ok: true, synced: false, reason: 'nothing detected' };
      return;
    }
    const updated = updateProjectDeliveryFields(text, detected.surfaces, detected.surface_paths);
    writeTextAtomic(path, updated);
    result = {
      ok: true,
      synced: true,
      surfaces: detected.surfaces,
      paths: detected.surface_paths,
    };
  });
  return result;
}

export function validateProductionReadinessReport(reportText = '', statusText = '') {
  const issues = [];
  if (!reportText.trim()) {
    return { ok: false, issues: ['PRODUCTION-READINESS.md empty'] };
  }
  if (!/##\s*Surfaces audited/i.test(reportText)) {
    issues.push('missing ## Surfaces audited');
  }
  const surfaces = deliverySurfacesFromStatus(statusText);
  for (const s of surfaces) {
    const re = SOLSTICE_SURFACE_SECTIONS[s];
    if (re && !re.test(reportText)) {
      issues.push(`missing ## ${s.charAt(0).toUpperCase()}${s.slice(1)} section`);
    }
  }
  if (surfaces.length >= 2 && !/##\s*Cross[-\s]surface/i.test(reportText)) {
    issues.push('missing ## Cross-surface section for multi-surface project');
  }
  return { ok: issues.length === 0, issues };
}

/** UI surfaces that run design_system, design-gate, and tone docs (web, mobile, desktop). */
export function projectHasUiSurface(statusText = '') {
  const detected = detectDeliverySurfaces({ statusText });
  if (detected.surfaces.length) return detected.has_ui;
  const type = yamlNestedVal(statusText, 'project', 'type') ?? '';
  return ['web-app', 'mobile', 'desktop'].includes(type);
}

export function readDesignSourcesState(statusText = '') {
  const status = yamlNestedVal(statusText, 'design_sources', 'status') ?? 'pending';
  const resolvedRaw = yamlNestedVal(statusText, 'design_sources', 'resolved');
  const kickoffDone = phaseIsDone(statusText, 'kickoff');
  const resolved =
    resolvedRaw === 'true' ||
    status === 'none' ||
    status === 'provided' ||
    (resolvedRaw == null && kickoffDone && (status === 'none' || status === 'provided'));
  return { status, resolved };
}

export function isDesignSourcesResolved(statusText = '') {
  const mode = statusText.match(/^mode:\s*(\S+)/m)?.[1] ?? detectMode();
  if (mode === 'RETROFIT') return true;
  const track = yamlNestedVal(statusText, 'project', 'track') ?? 'gotham';
  if (track === 'bat-signal' || track === 'nano') return true;
  const type = yamlNestedVal(statusText, 'project', 'type') ?? '';
  // Blank type must not soft-skip design_sources — set type first
  if (!type) return false;
  if (!projectRequiresDesignSources(statusText)) return true;
  return readDesignSourcesState(statusText).resolved;
}

export function readScheduleState(statusText = '') {
  const productionRaw = yamlNestedVal(statusText, 'schedule', 'production_target');
  const production_target =
    !productionRaw || productionRaw === 'null' || productionRaw === '~' || productionRaw === ''
      ? null
      : productionRaw;
  const source = yamlNestedVal(statusText, 'schedule', 'source') || '';
  const resolvedRaw = yamlNestedVal(statusText, 'schedule', 'resolved');
  // ponytail: kickoff-done alone must NOT resolve schedule — stub must set schedule.resolved
  const resolved =
    resolvedRaw === 'true' ||
    source === 'bruce' ||
    source === 'none' ||
    source === 'alfred';
  return {
    production_target,
    source: source || (resolved ? (production_target ? 'bruce' : 'none') : ''),
    resolved,
    notes: yamlNestedVal(statusText, 'schedule', 'notes') || '',
  };
}

export function isScheduleResolved(statusText = '') {
  const mode = statusText.match(/^mode:\s*(\S+)/m)?.[1] ?? detectMode();
  if (mode === 'RETROFIT') return true;
  const track = yamlNestedVal(statusText, 'project', 'track') ?? 'gotham';
  if (track === 'bat-signal' || track === 'nano') return true;
  return readScheduleState(statusText).resolved;
}

/** Parse milestones[] from project-status.yml (id, status, target_date, features). */
export function parseMilestones(statusText = '') {
  const milestones = [];
  const start = statusText.match(/^milestones:\s*\n/m);
  if (!start || start.index == null) return milestones;
  const tail = statusText.slice(start.index + start[0].length);
  const section = tail.split(
    /^(?:current_phase|current_feature|features|parallel|roadmap|tech_debt|open_questions|notes|decisions|skill_manifest|environment_manifest|team|interview|schedule|phases):/m
  )[0];
  if (!section.trim() || section.trim() === '[]') return milestones;
  const blocks = section.split(/^\s*- id:\s*/m).slice(1);
  for (const block of blocks) {
    const id = block.match(/^(\S+)/)?.[1];
    if (!id) continue;
    const name = block.match(/^\s+name:\s*["']?([^"'\n]*)["']?/m)?.[1]?.trim() ?? '';
    const status = block.match(/^\s+status:\s*(\S+)/m)?.[1] ?? 'pending';
    const target_date = block.match(/^\s+target_date:\s*["']?([^"'\n#]*)["']?/m)?.[1]?.trim() || null;
    const date_source = block.match(/^\s+date_source:\s*(\S+)/m)?.[1] ?? '';
    const featuresRaw = block.match(/^\s+features:\s*\[([^\]]*)\]/m)?.[1] ?? '';
    const features = featuresRaw
      .split(',')
      .map((f) => f.trim().replace(/['"]/g, ''))
      .filter(Boolean);
    const frozen = /^\s+frozen:\s*true\b/m.test(block);
    milestones.push({
      id,
      name,
      status,
      target_date: target_date && target_date !== 'null' ? target_date : null,
      date_source,
      features,
      frozen,
    });
  }
  return milestones;
}

/**
 * Milestone freeze window — further scope adds need CR (engagement-modes / scope-change).
 * Unfreeze: set milestones[].frozen: false (or remove frozen) after Bruce *unfreeze M[n]* —
 * see scope-change.md § Unfreeze. Fox re-orients; no separate thaw artifact.
 */
export function milestoneFreezeState(statusText = '') {
  const milestones = parseMilestones(statusText);
  const frozen = milestones.filter((m) => m.frozen);
  const allowed_features = [...new Set(frozen.flatMap((m) => m.features))];
  return {
    active: frozen.length > 0,
    ids: frozen.map((m) => m.id),
    allowed_features,
    requires_cr_for_adds: frozen.length > 0,
  };
}

function parseIsoDateOnly(value) {
  if (!value || typeof value !== 'string') return null;
  const m = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d;
}

function utcToday(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function addUtcDays(date, days) {
  const d = new Date(date.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return d;
}

function formatIsoDate(date) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Propose ISO target dates for N milestones.
 * Bruce production date → evenly spaced from today to that date.
 * No date → ~1 week per feature (min 14 days) per milestone.
 */
export function proposeMilestoneDates({
  milestoneCount,
  productionTarget = null,
  featureCounts = [],
  startDate = null,
  now = new Date(),
} = {}) {
  const n = Math.max(1, Number(milestoneCount) || 1);
  const start = parseIsoDateOnly(startDate) ?? utcToday(now);
  let end = parseIsoDateOnly(productionTarget);
  const date_source = end ? 'bruce' : 'alfred';
  if (!end) {
    let totalDays = 0;
    for (let i = 0; i < n; i++) {
      const feats = Number(featureCounts[i]) || 1;
      totalDays += Math.max(14, feats * 7);
    }
    end = addUtcDays(start, totalDays);
  }
  if (end.getTime() <= start.getTime()) {
    end = addUtcDays(start, Math.max(14, n * 14));
  }
  const span = end.getTime() - start.getTime();
  const dates = [];
  for (let i = 0; i < n; i++) {
    const t = start.getTime() + Math.round(((i + 1) / n) * span);
    dates.push(formatIsoDate(new Date(t)));
  }
  return {
    dates,
    production_target: dates[dates.length - 1],
    date_source,
  };
}

/** Soft schedule warnings for Fox orient / status Receipt. */
export function computeMilestoneScheduleWarnings(statusText = '', now = new Date()) {
  const warnings = [];
  const today = utcToday(now);
  const schedule = readScheduleState(statusText);
  const milestones = parseMilestones(statusText);
  for (const ms of milestones) {
    if (!ms.target_date || ms.status === 'complete') continue;
    const target = parseIsoDateOnly(ms.target_date);
    if (!target) continue;
    const days = Math.round((target.getTime() - today.getTime()) / 86400000);
    if (days < 0) {
      warnings.push({
        level: 'overdue',
        milestone: ms.id,
        target_date: ms.target_date,
        days_overdue: Math.abs(days),
        message: `${ms.id} target ${ms.target_date} is ${Math.abs(days)} day(s) overdue`,
      });
    } else if (days <= 7) {
      warnings.push({
        level: 'at_risk',
        milestone: ms.id,
        target_date: ms.target_date,
        days_remaining: days,
        message: `${ms.id} target ${ms.target_date} is in ${days} day(s)`,
      });
    }
  }
  if (schedule.production_target) {
    const prod = parseIsoDateOnly(schedule.production_target);
    if (prod) {
      const days = Math.round((prod.getTime() - today.getTime()) / 86400000);
      const allComplete =
        milestones.length > 0 && milestones.every((m) => m.status === 'complete');
      if (!allComplete && days < 0) {
        warnings.push({
          level: 'overdue',
          milestone: 'production',
          target_date: schedule.production_target,
          days_overdue: Math.abs(days),
          message: `production target ${schedule.production_target} is ${Math.abs(days)} day(s) overdue`,
        });
      } else if (!allComplete && days <= 7) {
        warnings.push({
          level: 'at_risk',
          milestone: 'production',
          target_date: schedule.production_target,
          days_remaining: days,
          message: `production target ${schedule.production_target} is in ${days} day(s)`,
        });
      }
    }
  }
  return warnings;
}

/** Read a field under `phases.<phase>` in project-status.yml */
export function phaseField(text, phase, key) {
  const phases = text.match(/^phases:\s*\n/m);
  if (!phases || phases.index == null) return null;
  const tail = text.slice(phases.index + phases[0].length);
  const phasesBlock = tail.split(/^(?:current_phase|current_feature|milestones|features):/m)[0];
  const phaseBlock =
    phasesBlock.match(
      new RegExp(`^  ${phase}:\\s*\\n([\\s\\S]*?)(?=^  \\S[^:\\n]*:\\s*$|(?![\\s\\S]))`, 'm')
    )?.[1] ?? '';
  const m = phaseBlock.match(new RegExp(`^    ${key}:\\s*["']?([^"'\n#]*)["']?`, 'm'));
  return m ? m[1].trim() : null;
}

export function stackDeclared(statusText) {
  if (phaseField(statusText, 'architecture', 'stack_decided') === 'true') return true;
  const projectBlock = statusText.match(/^project:\s*\n([\s\S]*?)(?=^phases:|^current_phase:|$)/m)?.[1] ?? '';
  const stackBlock = projectBlock.match(/^\s+stack:\s*\n([\s\S]*?)(?=^\s{2}\w+:|^phases:|^current_phase:|$)/m)?.[1] ?? '';
  const layers = ['frontend', 'backend'];
  const filled = layers.filter((l) => {
    const m = stackBlock.match(new RegExp(`^\\s+${l}:\\s*["']?([^"'\n#]*)["']?`, 'm'));
    return m && m[1].trim().length > 0;
  });
  if (filled.length >= 2) return true;
  const constraints = join(root, 'gothamFiles/docs/CONSTRAINTS.md');
  if (!existsSync(constraints)) return false;
  const c = readFileSync(constraints, 'utf8').toLowerCase();
  return /(react|vue|svelte|next\.?js|express|fastapi|django|flask|postgres|sqlite|mysql|mongodb)/.test(c);
}

export function nfrHasNumericTargets() {
  const p = join(root, 'gothamFiles/docs/NFR.md');
  if (!existsSync(p)) return false;
  const t = readFileSync(p, 'utf8');
  if (/best-effort/i.test(t) && !/p95|99\.\d|LCP/i.test(t)) return false;
  return /p95|99\.\d\s*%|<\s*\d+\s*ms|LCP\s*target/i.test(t);
}

export function observabilityHasSlos() {
  const p = join(root, 'gothamFiles/docs/OBSERVABILITY.md');
  if (!existsSync(p)) return false;
  return /##\s*SLOs?/i.test(readFileSync(p, 'utf8'));
}

const DEPLOYABLE_TYPES = new Set(['web-app', 'api', 'mobile-backend']);

export function projectTypeFromStatus(statusText) {
  return yamlNestedVal(statusText, 'project', 'type') ?? '';
}

export function isDeployableApp(statusText) {
  const t = projectTypeFromStatus(statusText);
  if (DEPLOYABLE_TYPES.has(t)) return true;
  const cicd = join(root, 'gothamFiles/docs/CICD.md');
  if (!existsSync(cicd)) return false;
  const c = readFileSync(cicd, 'utf8').toLowerCase();
  return /docker|container|deploy|kubernetes|cloud run|ecs|fargate|app service/.test(c);
}

export function isPublicFacingApp(statusText) {
  const chunks = [];
  for (const rel of ['gothamFiles/docs/NFR.md', 'gothamFiles/docs/CONSTRAINTS.md']) {
    const p = join(root, rel);
    if (existsSync(p)) chunks.push(readFileSync(p, 'utf8').toLowerCase());
  }
  const text = chunks.join('\n');
  if (/public[- ]facing|consumer app|saas|internet users|b2c|third[- ]party users/.test(text)) return true;
  if (/internal tool|employees only|private network|intranet|staff only/.test(text)) return false;
  return projectTypeFromStatus(statusText) === 'web-app';
}

/** ponytail: infer WCAG when NFR silent — public web-app → AA */
export function inferredWcagLevel(statusText) {
  const nfr = join(root, 'gothamFiles/docs/NFR.md');
  if (existsSync(nfr)) {
    const t = readFileSync(nfr, 'utf8');
    const m = t.match(/WCAG\s*level:\s*(AA|A|none)/i);
    if (m) return m[1].toLowerCase() === 'none' ? 'none' : m[1].toUpperCase();
  }
  if (isPublicFacingApp(statusText) && projectTypeFromStatus(statusText) === 'web-app') return 'AA';
  return 'none';
}

export function hasHealthEndpoint() {
  const healthPatterns = [/\/health\b/i, /\/healthz\b/i, /\/ready\b/i];
  const openapiDir = join(root, 'gothamFiles/openapi');
  if (existsSync(openapiDir)) {
    for (const name of readdirSync(openapiDir)) {
      if (!/\.ya?ml$/i.test(name)) continue;
      const t = readFileSync(join(openapiDir, name), 'utf8');
      if (healthPatterns.some((p) => p.test(t))) return true;
    }
  }
  for (const dir of ['apps', 'src', 'packages', 'server', 'api']) {
    const base = join(root, dir);
    if (!existsSync(base)) continue;
    const stack = [base];
    let checked = 0;
    while (stack.length && checked < 80) {
      const d = stack.pop();
      let entries;
      try {
        entries = readdirSync(d, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const e of entries) {
        if (e.name === 'node_modules' || e.name === '.git') continue;
        const p = join(d, e.name);
        if (e.isDirectory()) {
          stack.push(p);
          continue;
        }
        if (!/\.(ts|js|mjs|py|go|rs)$/i.test(e.name)) continue;
        checked++;
        try {
          const c = readFileSync(p, 'utf8');
          if (healthPatterns.some((pat) => pat.test(c))) return true;
        } catch {
          /* skip */
        }
      }
    }
  }
  return false;
}

export function productionReadinessHasCriticalGaps() {
  const p = join(root, 'gothamFiles/docs/PRODUCTION-READINESS.md');
  if (!existsSync(p)) return { hasGaps: true, reason: 'report missing' };
  const text = readFileSync(p, 'utf8');
  const critical = text.split(/##\s*Critical Gaps/i)[1]?.split(/^##\s/m)[0] ?? '';
  const watch =
    text.split(/##\s*Watch(?:\s+Items)?/i)[1]?.split(/^##\s/m)[0] ??
    text.split(/##\s*Open Risks/i)[1]?.split(/^##\s/m)[0] ??
    '';
  // Watch items that are release blockers must not hide behind "Critical Gaps: none"
  const blockerWatch = watch
    .split('\n')
    .filter((l) =>
      /^\s*-\s+\S/.test(l) &&
      /\b(blocker|P0|must\s+fix|release\s+block|before\s+ship|fail-?open|unimplemented|not\s+wired)\b/i.test(l)
    );
  if (blockerWatch.length) {
    return { hasGaps: true, count: blockerWatch.length, reason: 'blocker watch items' };
  }
  if (/none,?\s*master bruce|no critical gaps|^\s*-\s*none\s*$/im.test(critical)) {
    return { hasGaps: false };
  }
  const gapHeaders = critical.match(/^###\s+\S/gm);
  if (gapHeaders?.length) return { hasGaps: true, count: gapHeaders.length };
  const bullets = critical.split('\n').filter((l) => /^\s*-\s+\S/.test(l) && !/^\s*-\s*none\b/i.test(l));
  if (bullets.length) return { hasGaps: true, count: bullets.length };
  return { hasGaps: false };
}

/** Contradiction scan — new Bruce declaration vs CONSTRAINTS / CONCERNS / OUT_OF_SCOPE. */
export function runContradictionScan(declaration = '') {
  const text = String(declaration || '').trim();
  if (!text) {
    return { verdict: 'SKIP', items: [{ level: 'concern', message: 'No --new-declaration text provided' }] };
  }
  const corpus = [
    readGothamDoc('CONSTRAINTS.md') || '',
    readGothamDoc('OUT_OF_SCOPE.md') || '',
    readGothamDoc('CONCERNS.md') || '',
    readGothamDoc('NFR.md') || '',
  ].join('\n');
  const items = [];
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9+.-]+/)
    .filter((t) => t.length >= 5)
    .slice(0, 40);
  const negators = /\b(never|not|out of scope|won't|will not|forbidden|must not)\b/i;
  for (const token of tokens) {
    const re = new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (!re.test(corpus)) continue;
    // Same token near a negator in SoT while declaration asserts positively (heuristic)
    const idx = corpus.toLowerCase().indexOf(token);
    if (idx < 0) continue;
    const window = corpus.slice(Math.max(0, idx - 80), idx + token.length + 80);
    if (negators.test(window) && !negators.test(text)) {
      items.push({
        level: 'concern',
        message: `Possible contradiction on "${token}" — SoT forbids/limits it while declaration asserts it`,
      });
    }
  }
  // Direct OUT_OF_SCOPE title hits
  const oos = readGothamDoc('OUT_OF_SCOPE.md') || '';
  for (const line of oos.split('\n')) {
    const m = line.match(/^\s*[-*]\s+(.+)/);
    if (!m) continue;
    const phrase = m[1].replace(/[`*_]/g, '').trim();
    if (phrase.length >= 6 && text.toLowerCase().includes(phrase.toLowerCase().slice(0, 40))) {
      items.push({ level: 'fail', message: `Declaration overlaps OUT_OF_SCOPE: ${phrase.slice(0, 80)}` });
    }
  }
  const fails = items.filter((i) => i.level === 'fail').length;
  return {
    verdict: fails ? 'FAIL' : items.length ? 'CONCERNS' : 'PASS',
    items: items.slice(0, 12),
  };
}

/** Skill manifest staleness — curated_at older than 30 days → CONCERNS. */
export function runSkillVersionCheck() {
  const manifest = parseSkillManifest();
  if (!manifest) {
    return { verdict: 'SKIP', items: [{ level: 'concern', message: 'SKILL-MANIFEST missing' }] };
  }
  const curated = manifest.curated_at || manifest.curatedAt || manifest.updated_at;
  if (!curated) {
    return {
      verdict: 'CONCERNS',
      items: [{ level: 'concern', message: 'SKILL-MANIFEST has no curated_at — re-run skill procurement' }],
    };
  }
  const ageMs = Date.now() - Date.parse(curated);
  if (Number.isNaN(ageMs)) {
    return { verdict: 'CONCERNS', items: [{ level: 'concern', message: `curated_at unparseable: ${curated}` }] };
  }
  const days = ageMs / (24 * 60 * 60 * 1000);
  if (days > 30) {
    return {
      verdict: 'CONCERNS',
      items: [
        {
          level: 'concern',
          message: `Skill manifest curated_at is ${Math.floor(days)} days old — check for major skill updates`,
        },
      ],
      age_days: Math.floor(days),
    };
  }
  return { verdict: 'PASS', items: [], age_days: Math.floor(days) };
}

/**
 * Reopen PRD evidence after freeze/demo when ACs change (scope-change / CR).
 * Resets feature flags that depend on the old contract; Alfred re-runs sub-step 0+.
 */
export function reopenFeatureAfterSpecChange(statusText, fid, reason = 'spec change') {
  if (!fid || !statusText.includes(`- id: ${fid}`)) {
    return { ok: false, error: 'feature not in project-status.yml' };
  }
  const flagsToClear = [
    'demo_approved',
    'frontend',
    'backend',
    'openapi',
    'tests',
    'observability',
    'review',
    'design',
  ];
  let text = statusText;
  const blockRe = new RegExp(`(- id:\\s*${fid}\\b[\\s\\S]*?)(?=\\n  - id:|\\nfeatures:\\s*\\[\\]|$)`);
  const block = text.match(blockRe)?.[1];
  if (!block) return { ok: false, error: 'feature block not found' };
  let nextBlock = block;
  for (const flag of flagsToClear) {
    nextBlock = nextBlock.replace(new RegExp(`(^\\s+${flag}:\\s*)true\\b`, 'm'), `$1false`);
  }
  if (!/^\s+spec_reopen:\s*/m.test(nextBlock)) {
    nextBlock = nextBlock.replace(
      /(- id:\s*\S+\n)/,
      `$1    spec_reopen: "${String(reason).replace(/"/g, "'").slice(0, 120)}"\n`
    );
  }
  text = text.replace(blockRe, nextBlock);
  // Invalidate TRACEABILITY stamp for this feature if present
  const trace = join(root, 'gothamFiles/docs/TRACEABILITY.md');
  if (existsSync(trace)) {
    const t = readFileSync(trace, 'utf8');
    if (t.includes(fid)) {
      writeFileSync(
        trace,
        `${t.trimEnd()}\n\n> REOPEN ${fid} ${new Date().toISOString().slice(0, 10)} — ${reason}\n`
      );
    }
  }
  return { ok: true, text, fid, reason };
}

function runDeployableCaveChecks(statusText, items, config) {
  if (!isDeployableApp(statusText)) return;
  const strict = config?.enforcement === 'strict';
  const docker =
    existsSync(join(root, 'Dockerfile')) ||
    existsSync(join(root, 'docker-compose.yml')) ||
    existsSync(join(root, 'compose.yml'));
  if (!docker) {
    push(
      items,
      strict ? 'fail' : 'concern',
      'Deployable app — Dockerfile or docker-compose.yml missing (engineering-gates.md §6.6)'
    );
  }
  const t = projectTypeFromStatus(statusText);
  if ((t === 'web-app' || t === 'api' || t === 'mobile-backend') && !hasHealthEndpoint()) {
    push(
      items,
      strict ? 'fail' : 'concern',
      'Deployable backend — GET /health (or /healthz) not found in OpenAPI or source'
    );
  }
  const envPath = join(root, '.env.example');
  if (!existsSync(envPath)) {
    push(items, strict ? 'fail' : 'concern', 'Deployable app — .env.example missing');
    return;
  }
  const envText = readFileSync(envPath, 'utf8');
  for (const pattern of SECRET_PATTERNS) {
    if (pattern.test(envText)) {
      push(items, 'fail', '.env.example contains a value matching a real-secret pattern');
      break;
    }
  }
  const architecturePath = join(root, 'gothamFiles/docs/ARCHITECTURE.md');
  if (existsSync(architecturePath)) {
    const architecture = readFileSync(architecturePath, 'utf8');
    const envSection = architecture.split(/##\s*(?:Environment|Configuration)/i)[1]?.split(/^##\s/m)[0] ?? '';
    const declared = [
      ...envSection.matchAll(/(?:`|\|\s*)([A-Z][A-Z0-9_]{2,})(?:`|\s*\|)/g),
    ].map((match) => match[1]);
    const exampleKeys = new Set(
      envText
        .split('\n')
        .map((line) => line.match(/^\s*([A-Z][A-Z0-9_]*)\s*=/)?.[1])
        .filter(Boolean)
    );
    const missing = [...new Set(declared)].filter((key) => !exampleKeys.has(key));
    if (missing.length) {
      push(
        items,
        strict ? 'fail' : 'concern',
        `.env.example missing architecture variables: ${missing.slice(0, 6).join(', ')}`
      );
    }
  }
}

function pushPostShipSolsticeGates(statusText, items, config) {
  if (!configFlag(config, 'post_ship_requires_solstice', true)) return;
  const reportPath = join(root, 'gothamFiles/docs/PRODUCTION-READINESS.md');
  if (!existsSync(reportPath)) {
    push(items, 'fail', 'post_ship blocked — PRODUCTION-READINESS.md missing; run Solstice audit first');
    return;
  }
  if (!productionReadinessReportDone(statusText)) {
    push(
      items,
      'fail',
      'post_ship blocked — set production_readiness.solstice_report: true after Solstice audit'
    );
    return;
  }
  if (yamlNestedVal(statusText, 'production_readiness', 'debrief_delivered') !== 'true') {
    push(items, 'concern', 'post_ship — deliver Wayne Manor debrief (production_readiness.debrief_delivered: true)');
  }
  const gaps = productionReadinessHasCriticalGaps();
  const riskAccepted = yamlNestedVal(statusText, 'production_readiness', 'risk_accepted') === 'true';
  if (existsSync(reportPath)) {
    const reportQ = validateProductionReadinessReport(
      readFileSync(reportPath, 'utf8'),
      statusText
    );
    if (!reportQ.ok) {
      for (const issue of reportQ.issues.slice(0, 3)) {
        push(items, 'fail', `post_ship blocked — PRODUCTION-READINESS.md ${issue}`);
      }
    }
  }
  if (gaps.hasGaps && !riskAccepted) {
    push(
      items,
      'fail',
      `post_ship blocked — ${gaps.count ?? 'unresolved'} critical gap(s) in PRODUCTION-READINESS.md — fix or set production_readiness.risk_accepted: true`
    );
  } else if (gaps.hasGaps && riskAccepted) {
    push(items, 'concern', 'post_ship — critical gaps remain; Bruce accepted risk (risk_accepted: true)');
  }
}

function devOpsRequiredFromStatus(statusText) {
  const explicit = yamlNestedVal(statusText, 'project', 'devops_required');
  if (explicit === 'true') return true;
  if (explicit === 'false') return false;
  return inferDevOpsRequired({
    statusText,
    constraints: readGothamDoc('CONSTRAINTS.md'),
    nfr: readGothamDoc('NFR.md'),
  }).required;
}

export function platformOpsPhaseStatus(statusText) {
  const status = phaseField(statusText, 'platform_ops', 'status');
  if (status) return status;
  return devOpsRequiredFromStatus(statusText) ? 'pending' : 'skip';
}

export { devOpsRequiredFromStatus };

function pushPlatformOpsGates(statusText, items) {
  if (!devOpsRequiredFromStatus(statusText)) return;
  const opsQ = validatePlatformOpsQuality(join(root, 'gothamFiles/docs/PLATFORM-OPS.md'), {
    devopsRequired: true,
  });
  if (!opsQ.ok) {
    for (const issue of opsQ.issues.slice(0, 3)) {
      push(items, 'fail', `Platform ops — ${issue}`);
    }
  }
  const costQ = validateCostModelQuality(join(root, 'gothamFiles/docs/COST-MODEL.md'), {
    devopsRequired: true,
  });
  if (!costQ.ok) {
    for (const issue of costQ.issues.slice(0, 2)) {
      push(items, 'fail', `Cost model — ${issue}`);
    }
  }
  const forecastPath = join(root, 'gothamFiles/docs/SCALING-FORECAST.md');
  const forecastQ = validateScalingForecastQuality(forecastPath, { devopsRequired: true });
  if (!forecastQ.ok) {
    for (const issue of forecastQ.issues.slice(0, 2)) {
      push(items, 'concern', `Scaling forecast — ${issue}`);
    }
  }
  const stagingGate = join(root, 'gothamFiles/.gate/PO-staging.json');
  if (!existsSync(stagingGate)) {
    push(items, 'concern', 'platform_ops — .gate/PO-staging.json missing (staging dry-run evidence)');
  }
}

function pushPostShipPlatformOpsGates(statusText, items, config) {
  if (!devOpsRequiredFromStatus(statusText)) return;
  const platformStatus = platformOpsPhaseStatus(statusText);
  if (platformStatus === 'skip') return;
  if (platformStatus !== 'done') {
    push(
      items,
      'fail',
      'post_ship blocked — platform_ops incomplete; run playbook-platform-ops.md or set phases.platform_ops.status: skip when devops not needed'
    );
    return;
  }
  pushPlatformOpsGates(statusText, items);
  if (configFlag(config, 'platform_ops_requires_backup_drill', true)) {
    const drill = join(root, 'gothamFiles/.gate/PO-backup-drill.json');
    if (!existsSync(drill)) {
      push(items, 'concern', 'platform_ops — backup/restore drill evidence missing (PO-backup-drill.json)');
    }
  }
}

function runRuntimeProofCheck(config, statusText, fid) {
  if (!configFlag(config, 'runtime_proof_required', false)) return [];
  const p = join(root, 'gothamFiles/.gate/verify-last.json');
  if (!existsSync(p)) {
    return [{ level: 'fail', message: `${fid}: runtime_proof_required — no verify-last.json evidence` }];
  }
  let data;
  try {
    data = JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return [{ level: 'fail', message: `${fid}: runtime_proof_required — verify-last.json unreadable` }];
  }
  const entries = Array.isArray(data.entries) ? data.entries : data.last ? [data.last] : [];
  const currentFingerprint = computeCodeFingerprint(root);
  const ok = entries.some(
    (e) =>
      Number(e.exit) === 0 &&
      e.code_fingerprint === currentFingerprint &&
      /runtime|race|soak|parallel|stress|heap|journey|e2e/i.test(String(e.claim ?? e.summary ?? ''))
  );
  if (ok) return [];
  return [
    {
      level: 'fail',
      message: `${fid}: runtime_proof_required — add fresh successful runtime/soak/parallel/E2E evidence`,
    },
  ];
}

export function traceabilityCoversFeature(fid) {
  const verified = verifyTraceabilityRows(fid);
  if (!verified.ok) return false;
  const p = join(root, 'gothamFiles/docs/TRACEABILITY.md');
  if (!existsSync(p)) return false;
  const t = readFileSync(p, 'utf8');
  if (!new RegExp(`\\|\\s*${fid}\\s*\\|`, 'i').test(t)) return false;
  const prd = findPrdPath(fid);
  if (!prd) return true;
  const acIds = parsePrdAcIds(prd);
  if (acIds.length === 0) return true;
  return acIds.every(
    (ac) =>
      new RegExp(`\\|\\s*${fid}\\s*\\|[^\\n]*(?:AC-)?${ac.num}(?:\\.|\\s)`, 'i').test(t) ||
      new RegExp(`\\|\\s*${fid}\\s*\\|[^\\n]*${ac.num}\\.`, 'i').test(t)
  );
}

/** TRACEABILITY row must point at a real test that references the AC. */
export function verifyTraceabilityRows(fid) {
  const p = join(root, 'gothamFiles/docs/TRACEABILITY.md');
  if (!existsSync(p)) return { ok: false, missing: ['TRACEABILITY.md'] };
  const prd = findPrdPath(fid);
  const acIds = prd ? parsePrdAcIds(prd) : [];
  if (acIds.length === 0) return { ok: true, missing: [] };
  const text = readFileSync(p, 'utf8');
  const rows = text.split('\n').filter((l) => new RegExp(`\\|\\s*${fid}\\s*\\|`).test(l));
  const missing = [];
  for (const ac of acIds) {
    const row = rows.find((r) => new RegExp(`(?:AC-)?${ac.num}(?:\\.|\\s)`).test(r));
    if (!row) {
      missing.push(`AC ${ac.num}: no TRACEABILITY row`);
      continue;
    }
    const cols = row.split('|').map((c) => c.trim()).filter(Boolean);
    const testPath = cols.length >= 3 ? cols[cols.length - 2] : null;
    if (!testPath || testPath === '—' || testPath === '-') {
      missing.push(`AC ${ac.num}: test column empty`);
      continue;
    }
    const abs = join(root, testPath.replace(/\\/g, '/'));
    if (!existsSync(abs)) {
      missing.push(`AC ${ac.num}: test file missing — ${testPath}`);
      continue;
    }
    const snippet = ac.text.slice(0, 24).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const tc = readFileSync(abs, 'utf8');
    if (!new RegExp(`(?:AC-)?${ac.num}|${snippet}`, 'i').test(tc)) {
      missing.push(`AC ${ac.num}: not referenced in ${testPath}`);
    }
  }
  return { ok: missing.length === 0, missing };
}

/** Parse PRD acceptance criteria — supports `1.` and `AC-1` formats. */
export function parsePrdAcIds(prdPath) {
  if (!prdPath || !existsSync(prdPath)) return [];
  const text = readFileSync(prdPath, 'utf8');
  const acSection = text.split(/##\s*Acceptance Criteria/i)[1]?.split(/^##\s/m)[0] ?? '';
  const ids = [];
  for (const m of acSection.matchAll(/^\s*(?:AC-(\d+)|(\d+)\.)\s+(.+)/gim)) {
    const num = m[1] ?? m[2];
    ids.push({ id: m[1] ? `AC-${num}` : num, num, text: m[3].trim() });
  }
  return ids;
}

const PLAYBOOK_SHARDS = {
  'bat-signal': '.cursor/skills/alfred/playbook-bat-signal.md',
  discovery: '.cursor/skills/alfred/playbook-discovery.md',
  prd: '.cursor/skills/alfred/playbook-prd.md',
  architecture: '.cursor/skills/alfred/playbook-architecture.md',
  design_system: '.cursor/skills/alfred/playbook-design-system.md',
  feature_loop: '.cursor/skills/alfred/playbook-feature-loop.md',
  done: '.cursor/skills/alfred/playbook-post-ship.md',
  production_readiness: '.cursor/skills/alfred/playbook-post-ship.md',
  platform_ops: '.cursor/skills/alfred/playbook-platform-ops.md',
  post_ship: '.cursor/skills/alfred/playbook-post-ship.md',
  retrofit: '.cursor/skills/alfred/playbook-retrofit.md',
  explore: '.cursor/skills/alfred/playbook-explore.md',
  'solution-forge': '.cursor/skills/alfred/playbook-solution-forge.md',
};

/** Engagement-mode intake shards (Axis C). See engagement-modes.md. */
export const ENGAGEMENT_MODES = [
  'greenfield',
  'retrofit',
  'hybrid',
  'cr',
  'dual-track',
  'migrate',
  'rewrite',
  'bau',
  'incident',
  'prototype',
  'hypercare',
  'spec-ready',
];

/** Keyword-inferred modes that must be confirmed before Alfred persists them. */
const ENGAGEMENT_CONFIRM_MODES = new Set([
  'hybrid',
  'cr',
  'dual-track',
  'migrate',
  'rewrite',
  'bau',
  'incident',
  'prototype',
  'hypercare',
]);

const ENGAGEMENT_PLAYBOOKS = {
  retrofit: '.cursor/skills/alfred/playbook-retrofit.md',
  hybrid: '.cursor/skills/alfred/playbook-retrofit.md',
  cr: '.cursor/skills/alfred/playbook-change-request.md',
  migrate: '.cursor/skills/alfred/playbook-migration.md',
  rewrite: '.cursor/skills/alfred/playbook-replatform.md',
  bau: '.cursor/skills/alfred/playbook-bau.md',
  incident: '.cursor/skills/alfred/playbook-incident.md',
  prototype: '.cursor/skills/alfred/playbook-prototype.md',
  hypercare: '.cursor/skills/alfred/playbook-hypercare.md',
  'dual-track': '.cursor/skills/alfred/playbook-dual-track.md',
  'spec-ready': '.cursor/skills/alfred/playbook-spec-ready.md',
};

/** Fox-compiled sub-step shard — replaces full feature-loop playbook in LEAN. */
export const PLAYBOOK_CURRENT_REL = 'gothamFiles/.gate/playbook-current.md';
export const ENG_GATES_REL = '.cursor/skills/alfred/engineering-gates.md';
export const ENG_GATES_CURRENT_REL = 'gothamFiles/.gate/engineering-gates-current.md';

/** First match wins — incident/cr before rewrite; rewrite before hybrid (strangler overlap). */
const ENGAGEMENT_SIGNAL_PATTERNS = [
  { mode: 'incident', re: /\b(sev\s*[1-4]|outage|production\s+down|incident|pager)\b/i },
  {
    mode: 'spec-ready',
    re: /\b(spec[\s-]?ready|spec\s+supplied|build\s+from\s+spec|prd\s+attached)\b/i,
  },
  { mode: 'cr', re: /\b(change\s*request|change\s*order|cr-\d+|sow\s+delta)\b/i },
  { mode: 'migrate', re: /\b(schema\s+migration|data\s+migration|migrate\s+data|backfill)\b/i },
  { mode: 'rewrite', re: /\b(replatform|rewrite|replace\s+the\s+monolith|strangler\s+rewrite)\b/i },
  { mode: 'hybrid', re: /\b(wrap\s+legacy|new\s+app\s+on\s+old|legacy\s+api|strangler\s+front)\b/i },
  { mode: 'hypercare', re: /\b(hypercare|warranty\s+period|go-?live\s+support|first\s+30\s+days)\b/i },
  { mode: 'prototype', re: /\b(prototype|poc\b|proof\s+of\s+concept|throwaway|spike\s+only)\b/i },
  { mode: 'bau', re: /\b(maintenance|bau\b|lts\b|triage\s+queue|steady\s+state)\b/i },
  {
    mode: 'retrofit',
    re: /\b(brownfield|brown\s*-?\s*field|existing\s+codebase|existing\s+(code|repo|project)|retrofit)\b/i,
  },
  {
    mode: 'dual-track',
    re: /\b(dual-?track|keep\s+discovering|requirements?\s+still\s+chang|build\s+while\s+discover|discover(?:y|ing)\s+while\s+build|goalposts?\s+(keep\s+)?mov|scope\s+(keeps|still)\s+chang|client\s+(keeps\s+)?chang|mvp\s+(isn'?t|not)\s+lock)/i,
  },
];

/** Competing signal pairs — Alfred confirms once when both match and engagement_confirmed ≠ true. */
const ENGAGEMENT_AMBIGUITY_PAIRS = [
  ['rewrite', 'hybrid'],
  ['migrate', 'rewrite'],
  ['retrofit', 'rewrite'],
  ['retrofit', 'hybrid'],
  ['prototype', 'greenfield'],
];

function engagementSignalCorpus(statusText = '') {
  let readme = '';
  try {
    const p = join(root, 'README.md');
    if (existsSync(p)) readme = readFileSync(p, 'utf8').slice(0, 4000);
  } catch {
    readme = '';
  }
  const bits = [
    statusText,
    yamlNestedVal(statusText, 'project', 'description') ?? '',
    readGothamDoc('PROJECT-CONTEXT.md') || '',
    readGothamDoc('OPEN_QUESTIONS.md') || '',
    readme,
  ];
  return bits.join('\n');
}

/** Narrow corpus for spec-ready / nano intent — yaml + Bruce brief only (not README/history). */
function intentSignalCorpus(statusText = '') {
  return [
    statusText,
    yamlNestedVal(statusText, 'project', 'description') ?? '',
  ].join('\n');
}

export function specReadyIntentActive(statusText = null) {
  const text = statusText ?? readStatus()?.text ?? '';
  if (yamlNestedVal(text, 'project', 'engagement_mode') === 'spec-ready') return true;
  if (yamlNestedVal(text, 'project', 'spec_ready') === 'true') return true;
  const corpus = intentSignalCorpus(text);
  const specPattern = ENGAGEMENT_SIGNAL_PATTERNS.find((p) => p.mode === 'spec-ready')?.re;
  return Boolean(specPattern?.test(corpus));
}

/** All engagement signal modes that match the corpus (order preserved). */
export function matchingEngagementSignals(statusText = null) {
  const text = statusText ?? readStatus()?.text ?? '';
  const corpus = engagementSignalCorpus(text);
  const hits = [];
  for (const { mode, re } of ENGAGEMENT_SIGNAL_PATTERNS) {
    if (re.test(corpus) && !hits.includes(mode)) hits.push(mode);
  }
  if (!hits.length && detectMode() === 'RETROFIT') hits.push('retrofit');
  return hits;
}

/**
 * Axis C — engagement mode. Explicit yaml wins; else infer from estate + signals.
 * Orthogonal to detectMode() NEW/RETROFIT/RESUME and project.track.
 */
export function detectEngagementMode(statusText = null) {
  const text = statusText ?? readStatus()?.text ?? '';
  const explicit = yamlNestedVal(text, 'project', 'engagement_mode');
  const evidence = specReadyEvidenceComplete(text);
  const specIntent = specReadyIntentActive(text);

  if (explicit && ENGAGEMENT_MODES.includes(explicit)) {
    if (explicit === 'spec-ready' && !evidence) return 'greenfield';
    return explicit;
  }

  const corpus = engagementSignalCorpus(text);
  for (const { mode, re } of ENGAGEMENT_SIGNAL_PATTERNS) {
    if (mode === 'spec-ready') {
      if (specIntent && evidence) return 'spec-ready';
      continue;
    }
    if (re.test(corpus)) return mode;
  }

  const mode = detectMode();
  if (mode === 'RETROFIT') return 'retrofit';
  const yamlMode = text.match(/^mode:\s*(\S+)/m)?.[1];
  if (yamlMode === 'RETROFIT') return 'retrofit';
  if (hasSubstantialSource() && !/\bgreenfield\b/i.test(corpus)) return 'retrofit';
  if (specIntent && evidence) return 'spec-ready';
  return 'greenfield';
}

/**
 * Disk evidence for spec-ready — FEATURE_LIST + PRDs + architecture + cave + zero open questions.
 * Token path: skip discovery/prd/arch interview when true.
 */
export function specReadyEvidenceComplete(statusText = null) {
  const text = statusText ?? readStatus()?.text ?? '';
  if (!isFeatureListSubstantive()) return false;
  if (!allFeaturesHavePrd(text)) return false;
  if (getAllOpenQuestions(text).length > 0) return false;
  if (!architectureDocsComplete(text)) return false;
  if (phaseField(text, 'architecture', 'cave_inspection') !== 'pass') return false;
  for (const doc of ['CONSTRAINTS.md', 'NFR.md', 'OUT_OF_SCOPE.md']) {
    const body = readGothamDoc(doc) ?? '';
    if (body.trim().length < 10 || /\b(?:TBD|TODO)\b|\[fill/i.test(body)) return false;
  }
  return true;
}

/** Spec-ready skips kickoff/team/schedule ceremony when intent + disk evidence both pass. */
export function planningCeremonyRequired(statusText = null) {
  const text = statusText ?? readStatus()?.text ?? '';
  if (specReadyIntentActive(text) && specReadyEvidenceComplete(text)) return false;
  return true;
}

/** Next build phase after spec-ready evidence — design_system when profile requires it. */
export function specReadyNextPhase(statusText) {
  const desc = yamlNestedVal(statusText, 'project', 'description') ?? '';
  const projectType = yamlNestedVal(statusText, 'project', 'type') ?? '';
  const profile = inferWorkflowProfile({
    statusText,
    description: desc,
    // Explicit yaml type must win — do not let repo CONSTRAINTS (e.g. maker cli) override client web-app
    constraints: projectType ? '' : (readGothamDoc('CONSTRAINTS.md') ?? ''),
    nfr: projectType ? '' : (readGothamDoc('NFR.md') ?? ''),
    featureList: projectType ? '' : (readGothamDoc('FEATURE_LIST.md') ?? ''),
  });
  const requiresDs = profile.requires_design_system === true;
  const dsDone = phaseIsDone(statusText, 'design_system');
  const dsSkipped = phaseField(statusText, 'design_system', 'status') === 'skipped';
  const dsAdopted =
    phaseField(statusText, 'design_system', 'adopt_existing') === 'true' ||
    phaseField(statusText, 'design_system', 'status') === 'adopted';
  const hasDesignSystem = existsSync(join(root, 'gothamFiles/docs/DESIGN_SYSTEM.md'));
  if (requiresDs && !dsDone && !dsSkipped && !dsAdopted && !hasDesignSystem) {
    return 'design_system';
  }
  return 'feature_loop';
}

/** Advance yaml when spec-ready artifacts are complete. */
export function applySpecReadyFastPath(status) {
  if (!status?.path || !status.text) return { applied: false };
  if (!specReadyIntentActive(status.text)) return { applied: false };
  if (!specReadyEvidenceComplete(status.text)) {
    return { applied: false, reason: 'spec evidence incomplete' };
  }
  const phase = yamlVal(status.text, 'current_phase') ?? 'discovery';
  if (!['kickoff', 'discovery', 'prd', 'architecture', 'planning', 'design_system'].includes(phase)) {
    return { applied: false };
  }
  const nextPhase = specReadyNextPhase(status.text);
  let text = status.text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (const p of ['kickoff', 'discovery', 'prd', 'architecture']) {
    text = text.replace(new RegExp(`(\\s+${p}:\\s*\\n\\s+status:\\s*)\\S+`, 'm'), '$1done');
  }
  text = text.replace(/(\s+discovery:\s*\n(?:\s+[^\n]+\n)*?\s+approval:\s*)\S+/m, '$1done');
  if (nextPhase === 'feature_loop') {
    text = text.replace(/(\s+design_system:\s*\n\s+status:\s*)\S+/m, '$1done');
  }
  if (/^\s+current_phase:\s*\S+/m.test(text)) {
    text = text.replace(/^\s+current_phase:\s*\S+/m, `current_phase: ${nextPhase}`);
  } else {
    text = `${text.trimEnd()}\ncurrent_phase: ${nextPhase}\n`;
  }
  const features = parseFeatures(text);
  const first = features.find((f) => !yamlBoolInFeature(text, f.id, 'demo_approved')) ?? features[0];
  if (nextPhase === 'feature_loop') {
    if (first && /^\s+current_feature:/m.test(text)) {
      text = text.replace(/^\s+current_feature:\s*\S+/m, `current_feature: ${first.id}`);
    } else if (first) {
      text = `${text.trimEnd()}\ncurrent_feature: ${first.id}\n`;
    }
  } else if (/^\s+current_feature:/m.test(text)) {
    text = text.replace(/^\s+current_feature:\s*\S+/m, 'current_feature: null');
  }
  if (!/^\s+engagement_mode:\s*spec-ready/m.test(text)) {
    text = text.replace(/(^\s+project:\s*\n)/m, '$1  engagement_mode: spec-ready\n  spec_ready: true\n');
  }
  writeFileSync(status.path, text);
  return { applied: true, phase: nextPhase, feature: nextPhase === 'feature_loop' ? first?.id ?? null : null };
}

const NANO_TRACK_SIGNALS =
  /\b(nano\b|one[\s-]?liner|single[\s-]?file\s+edit|typo\s+fix|rename\s+only|fix\s+typo|tweak\s+copy|spacing\s+only)\b/i;

/** Advisory only — Fox never persists nano from corpus; Bruce sets track: nano in yaml. */
export function suggestNanoTrack(statusText = null) {
  const text = statusText ?? readStatus()?.text ?? '';
  const track = yamlNestedVal(text, 'project', 'track') ?? 'gotham';
  if (track === 'nano' || track === 'bat-signal') return false;
  const corpus = intentSignalCorpus(text);
  if (!corpus.trim()) return false;
  if (!NANO_TRACK_SIGNALS.test(corpus)) return false;
  if (/\b(auth|billing|pii|migration|security|password|payment)\b/i.test(corpus)) return false;
  return true;
}

const BAT_SIGNAL_TRACK_SIGNALS =
  /\b(fix|bug|broken|hotfix|regression|bat-signal|not working|doesn't work)\b/i;

/** Advisory — planning track active but corpus looks like bat-signal/nano (workflow-calibration §1). */
export function suggestTrackRedirect(statusText = null, phase = null, track = 'gotham') {
  if (['bat-signal', 'nano', 'explore', 'solution-forge'].includes(track)) return null;
  if (phase === 'feature_loop') return null;
  const text = statusText ?? readStatus()?.text ?? '';
  const steering =
    existsSync(STEERING_PATH()) ? readFileSync(STEERING_PATH(), 'utf8').trim() : '';
  const corpus = [text, steering, yamlNestedVal(text, 'project', 'description') ?? ''].join('\n');
  if (/\b(GDPR|HIPAA|SOC2)\b/i.test(corpus) && track === 'oracle') return null;
  if (
    BAT_SIGNAL_TRACK_SIGNALS.test(corpus) &&
    !/\b(feature list|discovery|greenfield|build from spec|proceed with option)\b/i.test(corpus)
  ) {
    return { suggest: 'bat-signal', reason: 'Fix/bug signals while planning track is active' };
  }
  if (suggestNanoTrack(text)) {
    return { suggest: 'nano', reason: 'Small edit signals while planning track is active' };
  }
  return null;
}

/** True when project-status.yml changed since last workflow-track write (pre-refresh). */
export function workflowTrackWasStale() {
  const statusPath = join(root, 'project-status.yml');
  const trackPath = join(root, 'gothamFiles/.gate/workflow-track.json');
  if (!existsSync(statusPath) || !existsSync(trackPath)) return false;
  return statSync(statusPath).mtimeMs > statSync(trackPath).mtimeMs + 500;
}

/** Headless patrol requested but no executor command configured. */
export function patrolExecutorMissing(config = readAlfredConfig()) {
  if (!configFlag(config, 'headless_patrol', false)) return false;
  return !String(config.patrol_executor_command ?? '').trim();
}

/** @deprecated Never auto-persist — use suggestNanoTrack + explicit yaml track: nano */
export function applyAutoNanoTrack(status) {
  return { applied: false, suggest: suggestNanoTrack(status?.text) };
}

/** @deprecated alias */
export function inferNanoTrackFromCorpus(corpus = '') {
  if (!corpus || !NANO_TRACK_SIGNALS.test(corpus)) return false;
  if (/\b(auth|billing|pii|migration|security|password|payment)\b/i.test(corpus)) return false;
  return true;
}

/**
 * Compile one sub-step section from a playbook shard → playbook-current.md (token savings).
 * Returns relative path to load (compiled or original).
 */
export function compilePlaybookSubStep(playbookPath, subStep, phase = 'feature_loop') {
  const config = readAlfredConfig();
  if (!configFlag(config, 'playbook_substep_compile', true)) return playbookPath;
  if (phase !== 'feature_loop' || subStep == null || subStep === '—') return playbookPath;
  const abs = join(root, playbookPath);
  if (!existsSync(abs)) return playbookPath;
  const text = readFileSync(abs, 'utf8');
  const step = String(subStep).replace('.', '\\.');
  const startRe = new RegExp(`^### Sub-step ${step} —`, 'm');
  const start = text.search(startRe);
  if (start < 0) return playbookPath;
  const tail = text.slice(start);
  const next = tail.slice(1).search(/^### Sub-step /m);
  const section = next >= 0 ? tail.slice(0, next + 1) : tail;
  const prereq = text.match(/^## Prerequisites[\s\S]*?(?=^### |\z)/m)?.[0] ?? '';
  const header = `# Playbook (compiled)\n\n> Fox sub-step ${subStep} only — full shard: \`${playbookPath}\`\n\n`;
  const body = `${header}${prereq.trim()}\n\n${section.trim()}\n`;
  const dest = join(root, PLAYBOOK_CURRENT_REL);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, body);
  return PLAYBOOK_CURRENT_REL;
}

/** Section ## prefixes to compile from engineering-gates.md by phase / sub-step. */
const ENG_GATES_SECTION_KEYS = {
  discovery: ['1. Feasibility', '8.1. Capacity profile'],
  architecture: [
    '1.2. Architecture templates',
    '1.3. API versioning',
    '2. Don gate',
    '3. SECURITY.md',
    '4. TEST_STRATEGY.md',
    '4.1. DX_SETUP',
    '6. Architecture blast-radius',
    '7. SLO wiring',
    '7.1.',
    '7.2.',
    '7.3.',
    '8. Cross-PRD',
    '8.2. Feature architecture registry',
    '8.4. Data architecture',
    '9.2. Data decision ADR',
    '13. GDPR',
    '21. Cost impact',
    '21b. Scaling forecast',
    '22. Platform ops',
  ],
  prd: ['8.3. Per-feature architecture grill'],
  production_readiness: ['19. Solstice', '22. Platform ops'],
  done: ['19. Solstice', '7.4. post_ship Solstice'],
  retrofit: ['18. RETROFIT dependency'],
};

const ENG_GATES_SUBSTEP_KEYS = {
  '1': ['5. TRACEABILITY', '10. OpenAPI breaking', '11. i18n implementation'],
  '2': ['5. TRACEABILITY'],
  '3': ['9. Database migration', '9.1. Query review', '12. Third-party API', '15. SAST'],
  '4': ['16. Automated accessibility', '17. Performance regression'],
  '5': ['1.1. Durable demo feedback', '1.1a. Intent debt'],
};

function extractEngGateSections(text, keys) {
  if (!keys?.length) return '';
  const chunks = [];
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^## ${escaped}`, 'm');
    const start = text.search(re);
    if (start < 0) continue;
    const tail = text.slice(start);
    const next = tail.slice(1).search(/^## \d/m);
    chunks.push((next >= 0 ? tail.slice(0, next + 1) : tail).trim());
  }
  return chunks.join('\n\n');
}

/**
 * Compile phase-relevant engineering-gates sections → gate file (token savings).
 * Returns relative path to load (compiled or full shard).
 */
export function compileEngineeringGatesForPhase(phase, subStep = null) {
  const config = readAlfredConfig();
  if (!configFlag(config, 'engineering_gates_compile', true)) return ENG_GATES_REL;
  const abs = join(root, ENG_GATES_REL);
  if (!existsSync(abs)) return ENG_GATES_REL;
  const keys = [...(ENG_GATES_SECTION_KEYS[phase] ?? [])];
  if (phase === 'feature_loop' && subStep != null) {
    keys.push(...(ENG_GATES_SUBSTEP_KEYS[String(subStep)] ?? []));
  }
  if (!keys.length) return ENG_GATES_REL;
  const body = extractEngGateSections(readFileSync(abs, 'utf8'), keys);
  if (!body.trim()) return ENG_GATES_REL;
  const header = `# Engineering gates (compiled)\n\n> Fox phase slice — full spec: \`${ENG_GATES_REL}\`\n\n`;
  const dest = join(root, ENG_GATES_CURRENT_REL);
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, `${header}${body}\n`);
  return ENG_GATES_CURRENT_REL;
}

/** Secondary playbook/skill byte budget — delivery tier when orient exposes delivery_token. */
export function preflightSecondaryBudgetBytes(orient = null) {
  const raw = orient?.delivery_token?.secondary_budget_bytes;
  const n = Number(raw);
  if (Number.isFinite(n) && n > 0) return Math.min(n, 96_000);
  return MAX_SECONDARY_BYTES;
}

/** Preflight files[] cap — delivery tier max_context_files when set. */
export function preflightFileCap(orient = null, config = readAlfredConfig()) {
  const raw = orient?.delivery_token?.max_context_files;
  const n = Number(raw);
  if (Number.isFinite(n) && n > 0) return Math.min(Math.floor(n), MAX_PREFLIGHT);
  return maxContextFiles(config);
}

/** Solstice skill load — full when devops; slice skips Phase 4 hosting when devops_required false. */
export function buildSolsticeSkillLoad(statusText = '') {
  const path = '.cursor/skills/production-readiness/SKILL.md';
  const devops = devOpsRequiredFromStatus(statusText);
  if (devops) return { mode: 'full', path, slice: null };
  return {
    mode: 'slice',
    path,
    slice: {
      path,
      sections: [
        '## Persona',
        '## Phase 0',
        '## Phase 0b',
        '## Phase 1',
        '## Phase 2',
        '## Phase 3',
        '## Behavior rules',
      ],
      max_chars: 16000,
      distilled_hint: 'production-readiness (no Phase 4 — devops_required false)',
    },
  };
}

/**
 * Inference + ambiguity for orientation. When needs_confirm, Alfred states once and waits for proceed.
 * Bruce *proceed* / *engagement is X* → set project.engagement_mode + engagement_confirmed: true.
 */
export function engagementInference(statusText = null) {
  const text = statusText ?? readStatus()?.text ?? '';
  const explicit = yamlNestedVal(text, 'project', 'engagement_mode');
  const confirmed = yamlNestedVal(text, 'project', 'engagement_confirmed') === 'true';
  const mode = detectEngagementMode(text);
  const matches = matchingEngagementSignals(text);
  const ambiguous = [];
  for (const [a, b] of ENGAGEMENT_AMBIGUITY_PAIRS) {
    if (matches.includes(a) && matches.includes(b)) ambiguous.push([a, b]);
  }
  // rewrite+hybrid both imply strangler ambiguity even if only one keyword cluster hit via "modernize"
  const corpus = engagementSignalCorpus(text);
  if (/\bmoderni[sz]e\b/i.test(corpus) && !explicit && !confirmed) {
    if (!ambiguous.some((p) => p[0] === 'rewrite' && p[1] === 'hybrid')) {
      ambiguous.push(['rewrite', 'hybrid']);
    }
  }
  const needs_confirm =
    !confirmed &&
    !explicit &&
    (ambiguous.length > 0 || matches.some((item) => ENGAGEMENT_CONFIRM_MODES.has(item)));
  return {
    mode,
    matches,
    ambiguous,
    needs_confirm,
    confirmed: Boolean(explicit) || confirmed,
  };
}

function engagementIntakePhase(phase) {
  return (
    !phase ||
    phase === 'discovery' ||
    phase === 'kickoff' ||
    phase === 'retrofit' ||
    phase === 'planning'
  );
}

/** Engagement shards that stay loaded through execution — not intake-only. */
const PERSISTENT_ENGAGEMENT_MODES = new Set([
  'cr',
  'dual-track',
  'rewrite',
  'prototype',
  'migrate',
  'incident',
  'bau',
  'hypercare',
  'spec-ready',
  'hybrid',
]);

function engagementPlaybookActive(engagement, phase) {
  if (engagementIntakePhase(phase)) return true;
  if (!PERSISTENT_ENGAGEMENT_MODES.has(engagement)) return false;
  if (engagement === 'hypercare' && ['post_ship', 'done'].includes(phase)) return true;
  return ['feature_loop', 'feature', 'prd', 'architecture', 'design_system'].includes(phase);
}

/** Tier-aware procurement gates before feature_loop (micro/nano/lite express may skip). */
export function procurementGatesRequired(statusText, config = readAlfredConfig(), phase = null) {
  const ph = phase ?? yamlVal(statusText, 'current_phase') ?? 'discovery';
  if (!['feature_loop', 'design_system'].includes(ph)) {
    return { skill: false, env: false };
  }
  const tier = inferDeliveryTier({
    statusText,
    featureCount: parseFeatures(statusText).length,
  });
  if (tier === 'micro' || tier === 'nano') {
    return { skill: false, env: false };
  }
  const express = skillProcurementExpressEligible(statusText, config);
  const plan = inferSkillProcurementPlan(statusText);
  const allDefaults = plan.layers.length > 0 && plan.layers.every((l) => l.default_package);
  const skillRequired = !(express && allDefaults);
  const devops = inferDevOpsRequired({
    statusText,
    constraints: readGothamDoc('CONSTRAINTS.md'),
    nfr: readGothamDoc('NFR.md'),
  }).required;
  const envRequired = devops && tier !== 'lite';
  return { skill: skillRequired, env: envRequired };
}

/** One playbook shard per phase — token-efficient; Bruce never selects this. */
/** Active L3 design revision sweep — SoT at gothamFiles/.gate/design-sweep.json */
export const DESIGN_SWEEP_REL = 'gothamFiles/.gate/design-sweep.json';

export function designSweepPath() {
  return join(root, DESIGN_SWEEP_REL);
}

export function readDesignSweep() {
  const p = designSweepPath();
  if (!existsSync(p)) return null;
  try {
    const data = JSON.parse(readFileSync(p, 'utf8'));
    if (!data || typeof data !== 'object') return null;
    return data;
  } catch {
    return null;
  }
}

/** True when a sweep is in progress (not done / inactive). */
export function designSweepActive(sweep = readDesignSweep()) {
  if (!sweep) return false;
  if (sweep.status === 'done' || sweep.status === 'inactive' || sweep.status === 'none') return false;
  return sweep.status === 'active' || ['proposed', 'direction_lock', 'direction_demo', 'propagate', 'checkpoint', 'unique'].includes(String(sweep.stage ?? ''));
}

export function designSweepConfig(config = readAlfredConfig()) {
  const refs = Number(config.design_sweep_reference_screens ?? 2);
  const every = Number(config.design_sweep_checkpoint_every ?? 3);
  return {
    reference_screens: Number.isFinite(refs) && refs >= 1 ? Math.min(Math.floor(refs), 5) : 2,
    checkpoint_every: Number.isFinite(every) && every >= 1 ? Math.min(Math.floor(every), 20) : 3,
  };
}

/** Map sweep stage → Bruce gate action (or none while Alfred works). */
export function designSweepBruceAction(sweep = readDesignSweep()) {
  if (!designSweepActive(sweep)) return null;
  switch (String(sweep.stage ?? '')) {
    case 'proposed':
      return 'design_sweep_proceed';
    case 'direction_demo':
      return 'design_sweep_approve_direction';
    case 'checkpoint':
      return 'design_sweep_continue';
    case 'unique':
      return 'design_sweep_approve_screen';
    default:
      return null;
  }
}

export function summarizeDesignSweep(sweep = readDesignSweep()) {
  if (!sweep) return null;
  const screens = Array.isArray(sweep.screens) ? sweep.screens : [];
  const pending = screens.filter((s) => s && s.status !== 'done').length;
  const done = screens.filter((s) => s && s.status === 'done').length;
  const cfg = designSweepConfig();
  return {
    active: designSweepActive(sweep),
    status: sweep.status ?? null,
    stage: sweep.stage ?? null,
    tier: sweep.tier ?? 'L3',
    brief: sweep.brief ?? '',
    path: DESIGN_SWEEP_REL,
    features: sweep.features ?? [],
    screens_done: done,
    screens_pending: pending,
    reference_screens: cfg.reference_screens,
    checkpoint_every: sweep.checkpoint?.every ?? cfg.checkpoint_every,
    bruce_next: sweep.bruce_next ?? null,
    bruce_action: designSweepBruceAction(sweep),
  };
}

export function playbookShard(phase, track = 'gotham', opts = {}) {
  const mode = opts.mode ?? detectMode();
  const engagement = opts.engagement ?? detectEngagementMode(opts.statusText ?? null);

  if (designSweepActive(opts.designSweep ?? readDesignSweep())) {
    return '.cursor/skills/alfred/design-sweep.md';
  }

  if (engagement === 'incident') return ENGAGEMENT_PLAYBOOKS.incident;
  if (engagement === 'bau' && engagementPlaybookActive('bau', phase)) return ENGAGEMENT_PLAYBOOKS.bau;
  if (engagement === 'hypercare' && engagementPlaybookActive('hypercare', phase)) {
    return ENGAGEMENT_PLAYBOOKS.hypercare;
  }
  if (engagement === 'cr' && engagementPlaybookActive('cr', phase)) return ENGAGEMENT_PLAYBOOKS.cr;
  if (
    engagement === 'spec-ready' &&
    specReadyEvidenceComplete(opts.statusText ?? null) &&
    engagementPlaybookActive('spec-ready', phase)
  ) {
    return ENGAGEMENT_PLAYBOOKS['spec-ready'];
  }
  if (engagement === 'migrate' && engagementPlaybookActive('migrate', phase)) {
    return ENGAGEMENT_PLAYBOOKS.migrate;
  }
  if (engagement === 'rewrite' && engagementPlaybookActive('rewrite', phase)) {
    return ENGAGEMENT_PLAYBOOKS.rewrite;
  }
  if (engagement === 'prototype' && engagementPlaybookActive('prototype', phase)) {
    return ENGAGEMENT_PLAYBOOKS.prototype;
  }
  if (engagement === 'dual-track' && engagementPlaybookActive('dual-track', phase)) {
    return ENGAGEMENT_PLAYBOOKS['dual-track'];
  }
  if (engagement === 'hybrid' && engagementPlaybookActive('hybrid', phase)) {
    return ENGAGEMENT_PLAYBOOKS.hybrid;
  }
  if (track === 'bat-signal' && engagement !== 'incident' && engagement !== 'bau') {
    return PLAYBOOK_SHARDS['bat-signal'];
  }
  if (
    (mode === 'RETROFIT' || engagement === 'retrofit' || engagement === 'hybrid') &&
    (engagementIntakePhase(phase) ||
      // Survey incomplete — do not drop into greenfield feature-loop playbook
      (phase === 'feature_loop' && !isFeatureListSubstantive()))
  ) {
    return ENGAGEMENT_PLAYBOOKS[engagement === 'hybrid' ? 'hybrid' : 'retrofit'];
  }
  if (phase === 'retrofit') return PLAYBOOK_SHARDS.retrofit;
  if (track === 'bat-signal') return PLAYBOOK_SHARDS['bat-signal'];
  if (track === 'explore') return PLAYBOOK_SHARDS.explore;
  if (track === 'solution-forge') return PLAYBOOK_SHARDS['solution-forge'];
  const deliveryProfile =
    opts.deliveryProfile ??
    (() => {
      const orientPath = join(root, 'gothamFiles/.gate/orientation.json');
      if (!existsSync(orientPath)) return null;
      try {
        return JSON.parse(readFileSync(orientPath, 'utf8')).delivery_profile ?? null;
      } catch {
        return null;
      }
    })();
  if (deliveryProfile === 'micro' && (phase === 'feature_loop' || phase === 'feature')) {
    return '.cursor/skills/alfred/playbook-micro-site.md';
  }
  const config = opts.config ?? readAlfredConfig();
  const statusText = opts.statusText ?? readStatus()?.text ?? '';
  const subStep = opts.subStep != null ? String(opts.subStep) : null;
  if (phase === 'feature_loop' && subStep === '5.05' && stagingUatRequired(config, statusText)) {
    return PLAYBOOK_QA_REL;
  }
  return PLAYBOOK_SHARDS[phase] ?? '.cursor/skills/alfred/playbook-index.md';
}

const UI_SLOP_PATTERNS = [
  /\b(bg|text|border)-(red|blue|gray|grey|indigo|purple|violet|slate|zinc|sky|cyan|fuchsia|pink)-\d{3}\b/,
  /\b(p|m|gap|w|h|text|rounded|leading|tracking|top|left|right|bottom)-\[/,
  /#6366f1/i,
  /#8b5cf6/i,
  /#7c3aed/i,
  /\bfrom-(indigo|purple|violet)/,
  /\b(to|via)-(indigo|purple|violet)-\d{3}\b/,
  /font-\[['"]?(?:Inter|Roboto|Arial)['"]?\]/,
  /(?:font-family\s*:\s*['"]?(?:Inter|Roboto|Arial)\b|(?:import|from)\s+['"][^'"]*(?:inter|roboto)[^'"]*['"])/i,
  /#(?:[Ff]4[Ff]1[Ee][Aa]|[Ee]8[Ee]4[Dd][Aa]|[Cc]27[Aa]5[Aa]|[Bb]85[Cc]3[8Cc])/,
  /style=\{\{[^}]*(?:color|background|fontSize|padding|margin)\s*:/i,
  /style=["'][^"']*(?:color|background|font-size|padding|margin)\s*:/i,
  // React Native / NativeWind — hardcoded colors and raw palette classes
  /(?:backgroundColor|color|borderColor|tintColor)\s*:\s*['"]#[0-9a-fA-F]{3,8}['"]/,
  /(?:backgroundColor|color|borderColor)\s*:\s*['"](?:red|blue|white|black|gray|grey)['"]/i,
  /className=["'][^"']*\b(?:bg|text|border)-(red|blue|gray|grey|indigo|purple|slate|zinc)-\d{3}\b/,
];

/** Scored critique dimensions — tone-tied, not generic aesthetics. */
export const DESIGN_CRITIQUE_SCORE_KEYS = [
  'hierarchy',
  'brand_signal',
  'anti_slop',
  'responsive',
  'a11y',
  'token_conformance',
  'preflight',
  'motion',
  'reference_match',
];

/** Alfred design playbook shards — loaded on UI phases / sub-steps. */
export const DESIGN_TONE_REL = '.cursor/skills/alfred/design-tone.md';
export const DESIGN_IMAGE_IMPORT_REL = '.cursor/skills/alfred/design-image-import.md';
export const DESIGN_AUDIT_REL = '.cursor/skills/alfred/design-audit.md';
export const DESIGN_MOTION_REL = '.cursor/skills/alfred/design-motion.md';
export const PLAYBOOK_QA_REL = '.cursor/skills/alfred/playbook-qa.md';
export const PLAYBOOK_I18N_REL = '.cursor/skills/alfred/playbook-i18n.md';

const ALLOWED_VERIFY_COMMAND_PATTERNS = [
  /^(yarn|npm|pnpm)\s+(run\s+)?(test|lint|typecheck|verify|check)\b/,
  /^node\s+[\w./\\-]+/,
  /^npx\s+(vitest|jest|playwright|eslint|tsc|tsx)\b/,
  /^pytest\b/,
  /^vitest\b/,
  /^jest\b/,
  /^cargo\s+test\b/,
  /^go\s+test\b/,
  /^dotnet\s+test\b/,
  /^mvn\s+(test|verify)\b/,
  /^gradle\s+test\b/,
  /^make\s+test\b/,
  /^flutter\s+test\b/,
];

export function isAllowedVerifyCommand(command) {
  const cmd = String(command ?? '').trim();
  if (!cmd || cmd.length > 512) return false;
  if (/[;&|`$<>]/.test(cmd)) return false;
  return ALLOWED_VERIFY_COMMAND_PATTERNS.some((pattern) => pattern.test(cmd));
}

export function stagingUatRequired(config = readAlfredConfig(), statusText = readStatus()?.text ?? '') {
  return (
    configFlag(config, 'staging_uat', false) ||
    yamlNestedVal(statusText, 'project', 'uat_required') === 'true'
  );
}

export function i18nRequiredForProject(statusText = readStatus()?.text ?? '', config = readAlfredConfig()) {
  if (yamlNestedVal(statusText, 'project', 'i18n_required') === 'true') return true;
  if (configFlag(config, 'i18n_required', false)) return true;
  const corpus = `${readGothamDoc('NFR.md') ?? ''}\n${readGothamDoc('CONSTRAINTS.md') ?? ''}`;
  return /\bmulti[- ]?locale\b|\blocales?\b.*[,+]|\bi18n\b|\bl10n\b|\bRTL\b/i.test(corpus);
}

export function validateReflectBackBody(text) {
  const body = String(text ?? '').trim();
  if (body.length < 80) return { ok: false, issue: 'reflect-back too short (min 80 chars)' };
  const bullets = body.split(/\r?\n/).filter((line) => /^\s*([-*]|\d+[.)])\s+/.test(line));
  if (bullets.length < 5) return { ok: false, issue: 'reflect-back needs at least 5 bullet lines' };
  const lower = body.toLowerCase();
  const topics = ['what', 'who', 'done', 'scope', 'security'];
  const hits = topics.filter((topic) => lower.includes(topic)).length;
  if (hits < 3) {
    return { ok: false, issue: 'reflect-back should mention what/who/done-when/scope/security topics' };
  }
  return { ok: true };
}

export function validateArchReviewBody(text) {
  const body = String(text ?? '').trim();
  if (body.length < 60) return { ok: false, issue: 'ARCH-REVIEW.md too short' };
  const lower = body.toLowerCase();
  if (!/(blast|radius|impact|affected|dependency|boundary|rollback)/.test(lower)) {
    return { ok: false, issue: 'ARCH-REVIEW.md missing blast-radius / dependency review content' };
  }
  return { ok: true };
}

/** DESIGN.md sections Fox presence-checks before design_system / UI demo. */
const DESIGN_MD_REQUIRED_HEADINGS = [
  /^##\s+References\b/m,
  /^##\s+Platform\b/m,
  /^##\s+Foundation choice\b/m,
  /^##\s+Layout family\b/m,
  /^##\s+Anti-slop rules\b/m,
  /^##\s+Quality checks\b/m,
  /^##\s+Pre-flight ship checklist\b/m,
];

/** Secondary skill/playbook budget (bytes) — files[] stays on MAX_PREFLIGHT. */
export const MAX_SECONDARY_BYTES = 24_000;

export function runRequirementsCheck(fid, statusText) {
  const items = [];
  const push = (level, message) => items.push({ level, message });
  const prd = findPrdPath(fid);
  if (!prd) {
    push('fail', `${fid}: PRD missing — cannot verify requirements`);
    return finalizeGateItems(items, 'requirements', fid);
  }
  const acs = parsePrdAcIds(prd);
  if (acs.length === 0) {
    push('fail', `${fid}: PRD needs numbered ACs — use "1." or "AC-1" under ## Acceptance Criteria`);
  }
  const started =
    yamlBoolInFeature(statusText, fid, 'openapi') ||
    yamlBoolInFeature(statusText, fid, 'tests') ||
    yamlBoolInFeature(statusText, fid, 'design');
  if (started && !executionPath(fid)) {
    push('fail', `${fid}: FN.execution.md required — LEAN preflight uses this instead of full PRD`);
  }
  if (yamlBoolInFeature(statusText, fid, 'design') && !requirementsClarityPass(statusText, fid)) {
    push('fail', `${fid}: requirements_clarity not pass — 5-bullet reflect-back at sub-step 0`);
  }
  const oa = openapiPath(fid);
  if (oa && existsSync(oa) && yamlBoolInFeature(statusText, fid, 'openapi')) {
    const tracePath = join(root, 'gothamFiles/docs/TRACEABILITY.md');
    const traceText = existsSync(tracePath) ? readFileSync(tracePath, 'utf8') : '';
    const acMap = parseOpenApiAcIds(oa);
    const config = readAlfredConfig();
    const track = statusText.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
    const xAcRequired =
      configFlag(config, 'x_ac_ids_required', track !== 'bat-signal') && parseOpenApiPaths(oa).length > 0;
    if (xAcRequired) {
      const missingTags = openApiPathsMissingAcIds(oa);
      if (missingTags.length > 0) {
        push(
          'fail',
          `${fid}: OpenAPI paths missing x-ac-ids: ${missingTags.slice(0, 5).join(', ')} — tag each operation`
        );
      }
    }
    // Explicit mapping only — OpenAPI x-ac-ids or TRACEABILITY row (no keyword heuristic).
    const uncovered = [];
    for (const ac of acs) {
      const inTrace = new RegExp(
        `\\|\\s*${fid}\\s*\\|[^\\n]*(?:AC-)?${ac.num}(?:\\.|\\s)[^\\n]*\\|[^\\n|]+\\|`,
        'i'
      ).test(traceText);
      const acKey = ac.num;
      const inOaExplicit = acMap.has(acKey) || acMap.has(`AC-${acKey}`);
      if (!inTrace && !inOaExplicit) uncovered.push(ac.id ?? ac.num);
    }
    if (uncovered.length > 0) {
      push(
        'fail',
        `${fid}: AC ${uncovered.slice(0, 5).join(', ')} not mapped to OpenAPI or TRACEABILITY.md`
      );
    }
  }
  return finalizeGateItems(items, 'requirements', fid);
}

/** Impeccable craft mandatory for UI projects (default on). Opt out: custom.toml impeccable_required = false. */
export function impeccableRequired(config = readAlfredConfig(), statusText = '') {
  if (!configFlag(config, 'impeccable_required', true)) return false;
  if (!projectHasUiSurface(statusText)) return false;
  return true;
}

/** Rendered journeys/a11y/screenshots — default ON when web surface present; opt out in custom.toml. */
export function renderedQualityRequired(config = readAlfredConfig(), statusText = '') {
  const detected = detectDeliverySurfaces({ statusText });
  if (detected.surfaces.length ? !detected.surfaces.includes('web') : projectTypeFromStatus(statusText) !== 'web-app') {
    return false;
  }
  return configFlag(config, 'rendered_quality_required', true);
}

/** Mobile/desktop demo evidence via smoke checklist + device screenshots (Maestro/manual). */
export function uiDemoEvidenceRequired(config = readAlfredConfig(), statusText = '') {
  const detected = detectDeliverySurfaces({ statusText });
  const hasDevice =
    detected.surfaces.length > 0
      ? detected.surfaces.includes('mobile') || detected.surfaces.includes('desktop')
      : ['mobile', 'desktop'].includes(projectTypeFromStatus(statusText));
  if (!hasDevice) return false;
  if (!projectHasUiSurface(statusText)) return false;
  return configFlag(config, 'ui_demo_evidence_required', true);
}

export function impeccableSkillPath() {
  const candidates = [
    IMPECCABLE_SKILL_REL,
    // Alfred making repo keeps skills under skills/ before deploy
    'skills/.cursor/skills/impeccable/SKILL.md',
  ];
  for (const rel of candidates) {
    if (existsSync(join(root, rel))) return rel;
  }
  return null;
}

/** UI sub-steps / phases that must load Impeccable when impeccable_required. */
export function isImpeccableUiStep(subStep, phase = null) {
  if (phase === 'design_system' || subStep === 'design_system') return true;
  return ['0', '4', '4.5'].includes(String(subStep ?? ''));
}

/** Fingerprint UI-ish sources for design stamp provenance. */
export function computeUiSourceFingerprint() {
  const hash = createHash('sha256');
  const sources = collectSourceFiles()
    .filter((f) => /\.(tsx|jsx|vue|css|scss|swift|kt|kts|html|svelte|dart)$/i.test(f))
    .map((f) => relPath(f))
    .filter(Boolean)
    .sort();
  for (const rel of sources) {
    const abs = join(root, rel);
    try {
      hash.update(rel);
      hash.update(readFileSync(abs));
    } catch {
      /* skip */
    }
  }
  const designDocs = [
    'gothamFiles/docs/DESIGN.md',
    'gothamFiles/docs/DESIGN-TOKENS.md',
    'gothamFiles/docs/DESIGN_SYSTEM.md',
    'gothamFiles/docs/MOTION-PLAN.md',
    'gothamFiles/docs/MOTION-DEBT.md',
  ];
  for (const rel of designDocs) {
    const abs = join(root, rel);
    if (!existsSync(abs)) continue;
    try {
      hash.update(rel);
      hash.update(readFileSync(abs));
    } catch {
      /* skip */
    }
  }
  return hash.digest('hex').slice(0, 20);
}

export function hashReportFile(reportPath) {
  if (!reportPath || typeof reportPath !== 'string') return null;
  if (reportPath.includes('..') || /^[A-Za-z]:[\\/]/.test(reportPath) || reportPath.startsWith('/')) {
    return null;
  }
  const abs = join(root, reportPath);
  if (!existsSync(abs)) return null;
  return createHash('sha256').update(readFileSync(abs)).digest('hex');
}

export function readDesignMdText() {
  const designPath = join(root, 'gothamFiles/docs/DESIGN.md');
  if (!existsSync(designPath)) return '';
  try {
    return readFileSync(designPath, 'utf8');
  } catch {
    return '';
  }
}

/** Motion gates/critique apply when UI project and explicit motion depth is subtle or expressive. */
export function motionEnabledForProject(statusText = '') {
  if (!projectHasUiSurface(statusText)) return false;
  const depthYaml = yamlNestedVal(statusText, 'design_system', 'motion_depth') ?? '';
  if (depthYaml === 'none') return false;
  const designText = readDesignMdText();
  if (/motion depth:\s*none/i.test(designText)) return false;
  if (depthYaml === 'subtle' || depthYaml === 'expressive') return true;
  if (/motion depth:\s*(subtle|expressive)/i.test(designText)) return true;
  return false;
}

export function designSourcesHaveImages(statusText = '') {
  if (/design_sources:[\s\S]*?\n\s+images:\s*\n\s+-/m.test(statusText)) return true;
  const refsDir = join(root, 'gothamFiles/design/refs');
  if (!existsSync(refsDir)) return false;
  try {
    return readdirSync(refsDir).some((n) => /\.(png|jpe?g|webp|gif|svg)$/i.test(n));
  } catch {
    return false;
  }
}

export function imageMapPath(fid) {
  return join(root, `gothamFiles/.gate/${fid}-image-map.json`);
}

const IMAGE_REF_PREFIX = 'gothamFiles/design/refs/';
const VALID_IMAGE_TRIAGE = new Set([
  'content-asset',
  'app-ui',
  'wire',
  'sketch',
  'mood',
  'collage',
  'composite',
]);
const VALID_IMAGE_FIDELITY = new Set(['structural', 'high', 'pixel']);
const CONVERTIBLE_IMAGE_TRIAGE = new Set(['app-ui', 'composite', 'wire']);
const NON_SCREEN_TRIAGE = new Set(['content-asset', 'mood', 'sketch', 'collage']);
const VALID_IMAGE_PLATFORMS = new Set(['web', 'mobile', 'ios', 'android', 'desktop', 'unknown']);
const VISION_EVIDENCE_RE =
  /layout|hierarchy|spacing|cta|primary|vision|match|delta|screen|nav|safe area|touch|tab bar|header|form/i;

function sanitizeImageScreenKey(screenName) {
  return String(screenName ?? 'screen')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'screen';
}

export function imageExtractPath(mapKey, screenName) {
  const safe = sanitizeImageScreenKey(screenName);
  return join(root, `gothamFiles/.gate/${mapKey}-extract-${safe}.md`);
}

export function adHocImageMapPath() {
  return join(root, 'gothamFiles/.gate/ad-hoc-image-map.json');
}

export function adHocImageMapRequired(statusText = '') {
  if (!designSourcesHaveImages(statusText)) return false;
  const fid = readStatus()?.feature;
  if (fid && featureRequiresImageMap(fid, statusText)) return false;
  if (/triage:\s*(app-ui|composite|wire)/i.test(statusText)) return true;
  if (existsSync(adHocImageMapPath())) return true;
  return false;
}

/** Parse design_sources.images[] entries from project-status yaml text. */
export function parseDesignSourceImages(statusText = '') {
  const start = statusText.search(/^design_sources:/m);
  if (start === -1) return [];
  let block = statusText.slice(start);
  const tail = block.slice('design_sources:'.length);
  const nextKey = tail.search(/^[a-zA-Z_][\w]*:/m);
  if (nextKey !== -1) {
    block = block.slice(0, 'design_sources:'.length + nextKey);
  }
  if (!/images:/i.test(block)) return [];
  const images = [];
  for (const chunk of block.split(/\n\s+-\s+/).slice(1)) {
    const pathM = chunk.match(/path:\s*["']?([^"'\n#]+)["']?/i);
    if (!pathM) continue;
    const triageM = chunk.match(/triage:\s*["']?([^"'\n#]+)["']?/i);
    images.push({
      path: pathM[1].trim().replace(/\\/g, '/'),
      triage: triageM?.[1]?.trim().toLowerCase() ?? null,
    });
  }
  return images;
}

function normalizeRefPath(relPath) {
  return String(relPath ?? '').replace(/\\/g, '/');
}

function designSourceEntryForRef(statusText, refPath) {
  const normalized = normalizeRefPath(refPath);
  return parseDesignSourceImages(statusText).find(
    (entry) => normalized === entry.path || normalized.endsWith(`/${entry.path}`)
  );
}

function isValidImageScreenRoute(route, projectType, surfaces = []) {
  const r = String(route ?? '').trim();
  if (!r) return false;
  const hasMobile = surfaces.includes('mobile') || projectType === 'mobile';
  const hasDesktop = surfaces.includes('desktop') || projectType === 'desktop';
  const hasWeb = surfaces.includes('web') || projectType === 'web-app';
  const mobileOk = /^(\/[A-Za-z0-9_./()-]+|[A-Za-z][A-Za-z0-9_]*)$/.test(r);
  const webOk = /^(\/[\w./:-]*|#[\w-]+)$/.test(r) || /^[A-Za-z][A-Za-z0-9_]*$/.test(r);
  // Multi-surface workspace: accept either web path or mobile navigator name
  if (hasMobile && hasWeb) return mobileOk || webOk;
  if (hasMobile) return mobileOk;
  if (hasDesktop) return r.length >= 1;
  if (hasWeb) return webOk;
  // Fallback when type/surfaces unknown
  return mobileOk || webOk;
}

function validateDesignSourceTriageConsistency(statusText, data, issues) {
  if (!statusText) return;
  for (const screen of data.screens ?? []) {
    const yamlEntry = designSourceEntryForRef(statusText, screen.ref_path);
    if (!yamlEntry?.triage) continue;
    const mapTriage = String(screen.triage ?? '').toLowerCase();
    if (yamlEntry.triage === 'content-asset' && CONVERTIBLE_IMAGE_TRIAGE.has(mapTriage)) {
      issues.push(
        `${screen.screen}: design_sources triage content-asset conflicts with map triage ${screen.triage} — bird/photo is not a screen`
      );
    } else if (mapTriage && yamlEntry.triage !== mapTriage) {
      issues.push(
        `${screen.screen}: map triage (${screen.triage}) must match design_sources (${yamlEntry.triage})`
      );
    }
  }
}

function validateScreenExtractFile(mapKey, screen, label, issues) {
  if (!isValidSha256Hex(screen?.extract_hash)) return;
  const extractPath = imageExtractPath(mapKey, screen.screen);
  if (!existsSync(extractPath)) {
    issues.push(
      `${label}: extract file missing — write ${relPath(extractPath)} (design-image-import.md Step 4)`
    );
    return;
  }
  const hash = hashFileAbsSha256(extractPath);
  if (screen.extract_hash.toLowerCase() !== hash) {
    issues.push(`${label}: extract_hash stale — re-hash ${relPath(extractPath)}`);
  }
}

function validateImageMapPayload(data, { mapKey, featureId, prdFid, required, pathRel, statusText = '' }) {
  const issues = [];
  const projectType = projectTypeFromStatus(statusText);
  const surfaces = detectDeliverySurfaces({ statusText }).surfaces;
  const hasMobileSurface = surfaces.includes('mobile') || projectType === 'mobile';
  const hasWebSurface = surfaces.includes('web') || projectType === 'web-app';
  if (featureId && data.feature && data.feature !== featureId) {
    issues.push(`feature mismatch (${data.feature})`);
  }
  const screens = Array.isArray(data.screens) ? data.screens : null;
  const contentAssets = Array.isArray(data.content_assets) ? data.content_assets : [];
  if (!screens) issues.push('screens[] missing');
  const hasScreens = (screens ?? []).length > 0;
  const hasContent = contentAssets.length > 0;
  if (required && !hasScreens && !hasContent) {
    issues.push('screens[] or content_assets[] required when image refs drive UI convert');
  } else if (required && hasScreens && screens.length === 0 && !hasContent) {
    issues.push('screens[] empty — add convertible UI entries or content_assets[]');
  }
  const seenScreens = new Set();
  const prdRows = prdFid ? parsePrdImageScreens(prdFid) : [];
  for (const [i, screen] of (screens ?? []).entries()) {
    const label = screen?.screen ?? `screens[${i}]`;
    if (!screen?.screen) issues.push(`${label}: screen name missing`);
    else {
      if (seenScreens.has(screen.screen)) issues.push(`duplicate screen name — ${screen.screen}`);
      seenScreens.add(screen.screen);
    }
    const triage = String(screen?.triage ?? '').toLowerCase();
    if (!triage) issues.push(`${label}: triage missing`);
    else if (!VALID_IMAGE_TRIAGE.has(triage)) issues.push(`${label}: invalid triage (${screen.triage})`);
    else if (NON_SCREEN_TRIAGE.has(triage)) {
      issues.push(`${label}: ${triage} belongs in content_assets[], not screens[] — see design-image-import.md Step 2`);
    }
    const fidelity = String(screen?.fidelity ?? '').toLowerCase();
    if (!fidelity) issues.push(`${label}: fidelity missing`);
    else if (!VALID_IMAGE_FIDELITY.has(fidelity)) issues.push(`${label}: invalid fidelity (${screen.fidelity})`);
    if (!screen?.ref_path) issues.push(`${label}: ref_path missing`);
    else {
      const resolved = assertDesignRefPath(screen.ref_path, label, issues);
      if (resolved) {
        const refHash = hashFileAbsSha256(resolved);
        if (!isValidSha256Hex(screen.ref_hash)) {
          issues.push(`${label}: ref_hash missing — sha256 of reference file`);
        } else if (screen.ref_hash.toLowerCase() !== refHash) {
          issues.push(`${label}: ref_hash stale — reference file changed since extract`);
        }
      }
    }
    if (!isValidSha256Hex(screen?.extract_hash)) {
      issues.push(`${label}: extract_hash missing — hash the deep extract block (full sha256)`);
    } else {
      validateScreenExtractFile(mapKey, screen, label, issues);
    }
    if (CONVERTIBLE_IMAGE_TRIAGE.has(triage)) {
      const prdRow = prdRows.find((r) => r.screen === screen.screen);
      if (prdFid && !prdRow) {
        issues.push(`${label}: ${triage} triage requires matching PRD ## Screens entry`);
      }
      const route =
        String(screen.route ?? '').trim() ||
        String(screen.navigator ?? '').trim() ||
        prdRow?.route;
      if (!route) {
        issues.push(
          `${label}: route missing — set route (web/desktop path) or navigator (mobile screen) in image-map or PRD`
        );
      } else if (!isValidImageScreenRoute(route, projectType, surfaces)) {
        issues.push(
          `${label}: route/navigator invalid for surfaces [${surfaces.join(',') || projectType || 'unknown'}] — web: /path · mobile: ScreenName or /stack/screen`
        );
      }
    }
    const screenPlatform = String(screen.platform ?? '').toLowerCase();
    if (screenPlatform) {
      if (!VALID_IMAGE_PLATFORMS.has(screenPlatform)) {
        issues.push(`${label}: invalid platform (${screen.platform})`);
      } else if (hasMobileSurface && !hasWebSurface && screenPlatform === 'web') {
        issues.push(`${label}: mobile surface — platform must be mobile|ios|android, not web`);
      } else if (hasWebSurface && !hasMobileSurface && ['ios', 'android'].includes(screenPlatform)) {
        const assumptions = (screen.assumptions ?? []).join(' ').toLowerCase();
        if (!/cross|translat|platform|reference reads|ios|android/.test(assumptions)) {
          issues.push(
            `${label}: web surface with ios/android reference — add cross-platform assumption or set platform web after translation`
          );
        }
      }
    } else if (hasMobileSurface && !hasWebSurface && CONVERTIBLE_IMAGE_TRIAGE.has(triage)) {
      issues.push(`${label}: mobile surface — set platform mobile|ios|android on map entry`);
    }
  }
  if (required && prdFid) {
    for (const row of prdRows) {
      if (row.screen && !seenScreens.has(row.screen)) {
        issues.push(`PRD screen ${row.screen} missing from image-map`);
      }
    }
  }
  for (const [i, asset] of contentAssets.entries()) {
    const label = asset?.ref_path ?? `content_assets[${i}]`;
    const triage = String(asset?.triage ?? '').toLowerCase();
    if (!asset?.ref_path) issues.push(`${label}: ref_path missing`);
    else assertDesignRefPath(asset.ref_path, label, issues);
    if (triage && !VALID_IMAGE_TRIAGE.has(triage)) issues.push(`${label}: invalid triage (${asset.triage})`);
    else if (triage && triage !== 'content-asset') {
      issues.push(`${label}: content_assets[] triage must be content-asset`);
    }
    if (asset?.ref_path) {
      const resolved = assertDesignRefPath(asset.ref_path, label, issues);
      if (resolved) {
        const refHash = hashFileAbsSha256(resolved);
        if (asset.ref_hash && !isValidSha256Hex(asset.ref_hash)) {
          issues.push(`${label}: ref_hash invalid`);
        } else if (asset.ref_hash && asset.ref_hash.toLowerCase() !== refHash) {
          issues.push(`${label}: ref_hash stale`);
        }
      }
    }
  }
  validateDesignSourceTriageConsistency(statusText, data, issues);
  const expectedRefFp = computeReferenceFingerprint(data);
  if (data.reference_fingerprint) {
    if (data.reference_fingerprint !== expectedRefFp) {
      issues.push('reference_fingerprint stale — map content changed since stamp');
    }
  } else if (data.source_fingerprint) {
    issues.push(
      'reference_fingerprint missing — replace legacy source_fingerprint (design-image-import.md Step 5)'
    );
  } else if (required) {
    issues.push('reference_fingerprint missing');
  }
  return { ok: issues.length === 0, skipped: false, issues, data, path: pathRel };
}

function isValidSha256Hex(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value);
}

function hashFileAbsSha256(absPath) {
  return createHash('sha256').update(readFileSync(absPath)).digest('hex');
}

export function hashDesignRefFile(relPath) {
  const resolved = resolveContainedRelativePath(root, relPath);
  if (!resolved || !existsSync(resolved)) return null;
  try {
    return hashFileAbsSha256(resolved);
  } catch {
    return null;
  }
}

function assertDesignRefPath(relPath, label, issues) {
  const normalized = String(relPath ?? '').replace(/\\/g, '/');
  if (!normalized.startsWith(IMAGE_REF_PREFIX)) {
    issues.push(`${label}: ref_path must be under ${IMAGE_REF_PREFIX}`);
    return null;
  }
  const resolved = resolveContainedRelativePath(root, normalized);
  if (!resolved) {
    issues.push(`${label}: ref_path escapes workspace — ${relPath}`);
    return null;
  }
  if (!existsSync(resolved)) {
    issues.push(`${label}: ref_path missing on disk — ${relPath}`);
    return null;
  }
  return resolved;
}

function assertDemoArtifactPath(fid, relPath, label, issues) {
  const prefix = `gothamFiles/.gate/demo-${fid}/`;
  const normalized = String(relPath ?? '').replace(/\\/g, '/');
  if (!normalized.startsWith(prefix)) {
    issues.push(`${label}: path must be under ${prefix}`);
    return null;
  }
  const resolved = resolveContainedRelativePath(root, normalized);
  if (!resolved) {
    issues.push(`${label}: path escapes workspace — ${relPath}`);
    return null;
  }
  if (!existsSync(resolved)) {
    issues.push(`${label}: missing on disk — ${relPath}`);
    return null;
  }
  return resolved;
}

export function computeReferenceFingerprint(data) {
  const hash = createHash('sha256');
  const screens = (data?.screens ?? [])
    .map((s) => ({
      screen: s.screen,
      ref_path: String(s.ref_path ?? '').replace(/\\/g, '/'),
      ref_hash: s.ref_hash,
      extract_hash: s.extract_hash,
      fidelity: String(s.fidelity ?? '').toLowerCase(),
      triage: String(s.triage ?? '').toLowerCase(),
    }))
    .sort((a, b) => String(a.screen).localeCompare(String(b.screen)));
  const contentAssets = (data?.content_assets ?? [])
    .map((a) => ({
      ref_path: String(a.ref_path ?? '').replace(/\\/g, '/'),
      ref_hash: a.ref_hash,
      role: a.role,
      triage: String(a.triage ?? '').toLowerCase(),
    }))
    .sort((a, b) => String(a.ref_path).localeCompare(String(b.ref_path)));
  hash.update(JSON.stringify({ schema: data?.schema ?? 1, screens, content_assets: contentAssets }));
  return hash.digest('hex');
}

export function parsePrdImageScreens(fid) {
  const prd = findPrdPath(fid);
  if (!prd) return [];
  const text = readFileSync(prd, 'utf8');
  const start = text.search(/^## Screens\b/m);
  if (start === -1) return [];
  let section = text.slice(start);
  const tail = section.slice('## Screens'.length);
  const nextHeading = tail.search(/^## /m);
  if (nextHeading !== -1) {
    section = section.slice(0, '## Screens'.length + nextHeading);
  }
  const rows = [];
  for (const line of section.split('\n')) {
    const refMatch = line.match(/ref:\s*`([^`]+)`/i);
    const screenMatch = line.match(/^-\s*([^\s→]+)/);
    if (!refMatch && !screenMatch) continue;
    rows.push({
      screen: screenMatch?.[1]?.trim() ?? null,
      ref: refMatch?.[1]?.trim() ?? null,
      route: line.match(/route\s+`([^`]+)`/i)?.[1]?.trim() ?? null,
    });
  }
  return rows;
}

function screenRequiresReferenceMatch(screen) {
  const fidelity = String(screen?.fidelity ?? '').toLowerCase();
  return VALID_IMAGE_FIDELITY.has(fidelity) && (fidelity === 'high' || fidelity === 'pixel');
}

function getReferencePairsFromEvidence(fid, data) {
  if (Array.isArray(data?.reference_pairs) && data.reference_pairs.length) {
    return data.reference_pairs;
  }
  const smokePath = join(root, `gothamFiles/.gate/demo-${fid}/smoke-checklist.json`);
  if (existsSync(smokePath)) {
    try {
      const smoke = JSON.parse(readFileSync(smokePath, 'utf8'));
      if (Array.isArray(smoke.reference_pairs)) return smoke.reference_pairs;
    } catch {
      /* ignore */
    }
  }
  return [];
}

export function prdReferencesImageRef(fid) {
  const prd = findPrdPath(fid);
  if (!prd || !existsSync(prd)) return false;
  const text = readFileSync(prd, 'utf8');
  return (
    /ref:\s*`[^`]+`/i.test(text) ||
    /## Screens[\s\S]*?\.(png|jpe?g|webp|gif|svg)/i.test(text) ||
    /gothamFiles\/design\/refs\//i.test(text)
  );
}

export function featureRequiresImageMap(fid, statusText = '') {
  if (!designSourcesHaveImages(statusText)) return false;
  if (!prdReferencesImageRef(fid)) return false;
  if (
    !yamlBoolInFeature(statusText, fid, 'design') &&
    !yamlBoolInFeature(statusText, fid, 'frontend')
  ) {
    return false;
  }
  return true;
}

function imageMapData(fid) {
  const path = imageMapPath(fid);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

export function imageMapRequiresReferenceMatch(fid) {
  const data = imageMapData(fid);
  if (!data) return false;
  return (data.screens ?? []).some((s) => screenRequiresReferenceMatch(s));
}

export function critiqueScoreKeysRequired(statusText = '', fid = null) {
  let keys = motionEnabledForProject(statusText)
    ? [...DESIGN_CRITIQUE_SCORE_KEYS]
    : DESIGN_CRITIQUE_SCORE_KEYS.filter((k) => k !== 'motion');
  if (fid && imageMapRequiresReferenceMatch(fid)) {
    if (!keys.includes('reference_match')) keys.push('reference_match');
  } else {
    keys = keys.filter((k) => k !== 'reference_match');
  }
  return keys;
}

/** Side-by-side reference QA — shared by smoke + rendered evidence validators. */
export function validateReferencePairEvidence(fid, referencePairs, issues) {
  if (!imageMapRequiresReferenceMatch(fid)) return;
  const map = imageMapData(fid);
  const requiredScreens = (map?.screens ?? []).filter((s) => screenRequiresReferenceMatch(s));
  for (const screenEntry of requiredScreens) {
    const screen = screenEntry.screen;
    const pair = (referencePairs ?? []).find((p) => p?.screen === screen);
    if (!pair) {
      issues.push(`reference_pair missing for screen ${screen} — side-by-side ref vs built required`);
      continue;
    }
    const mapRef = String(screenEntry.ref_path ?? '').replace(/\\/g, '/');
    const pairRef = String(pair.ref_path ?? '').replace(/\\/g, '/');
    if (!pairRef || pairRef !== mapRef) {
      issues.push(`reference_pair ${screen}: ref_path must match image-map (${mapRef})`);
    }
    const refResolved = assertDesignRefPath(pairRef || mapRef, `reference_pair ${screen}`, issues);
    if (refResolved) {
      const refHash = hashFileAbsSha256(refResolved);
      if (!isValidSha256Hex(pair.ref_hash)) {
        issues.push(`reference_pair ${screen}: ref_hash missing — sha256 of reference file`);
      } else if (pair.ref_hash.toLowerCase() !== refHash) {
        issues.push(`reference_pair ${screen}: ref_hash stale`);
      }
    }
    const builtResolved = assertDemoArtifactPath(
      fid,
      pair.built_screenshot,
      `reference_pair ${screen}`,
      issues
    );
    if (builtResolved) {
      const builtHash = hashFileAbsSha256(builtResolved);
      if (!isValidSha256Hex(pair.built_hash)) {
        issues.push(`reference_pair ${screen}: built_hash missing — sha256 of built screenshot`);
      } else if (pair.built_hash.toLowerCase() !== builtHash) {
        issues.push(`reference_pair ${screen}: built_hash stale — re-capture screenshot`);
      }
    }
    const pairFidelity = String(pair.fidelity ?? '').toLowerCase();
    if (pairFidelity && !VALID_IMAGE_FIDELITY.has(pairFidelity)) {
      issues.push(`reference_pair ${screen}: invalid fidelity (${pair.fidelity})`);
    } else if (pairFidelity && pairFidelity !== String(screenEntry.fidelity ?? '').toLowerCase()) {
      issues.push(`reference_pair ${screen}: fidelity must match image-map (${screenEntry.fidelity})`);
    }
    if (String(pair.reference_match ?? '').toUpperCase() !== 'PASS') {
      issues.push(`reference_pair ${screen}: reference_match must be PASS for High/Pixel fidelity`);
    }
    if (!String(pair.evidence ?? '').trim()) {
      issues.push(`reference_pair ${screen}: evidence note required`);
    } else {
      const evidence = String(pair.evidence).trim();
      if (evidence.length < 24) {
        issues.push(`reference_pair ${screen}: evidence too short — document vision QA findings`);
      } else if (!VISION_EVIDENCE_RE.test(evidence)) {
        issues.push(
          `reference_pair ${screen}: evidence must cite vision QA (layout, hierarchy, spacing, CTA, nav, or touch targets)`
        );
      }
    }
  }
}

/** Validate FN-image-map.json — Fox design-gate when PRD cites image refs. */
export function validateImageMap(fid, statusText = '') {
  const required = featureRequiresImageMap(fid, statusText);
  const path = imageMapPath(fid);
  if (!required && !existsSync(path)) {
    return { ok: true, skipped: true, issues: [], path: relPath(path) };
  }
  if (required && !existsSync(path)) {
    return {
      ok: false,
      skipped: false,
      issues: [
        `${fid}: FN-image-map.json missing — write gothamFiles/.gate/${fid}-image-map.json after deep extract (design-image-import.md Step 5)`,
      ],
      path: relPath(path),
    };
  }
  if (!existsSync(path)) {
    return { ok: true, skipped: true, issues: [], path: relPath(path) };
  }
  let data;
  try {
    data = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return { ok: false, skipped: false, issues: [`${fid}: image-map is invalid JSON`], path: relPath(path) };
  }
  return validateImageMapPayload(data, {
    mapKey: fid,
    featureId: fid,
    prdFid: fid,
    required,
    pathRel: relPath(path),
    statusText,
  });
}

/** Validate ad-hoc image map before FN exists — same rules, no PRD reconciliation. */
export function validateAdHocImageMap(statusText = '') {
  const path = adHocImageMapPath();
  const required = adHocImageMapRequired(statusText);
  if (!required && !existsSync(path)) {
    return { ok: true, skipped: true, issues: [], path: relPath(path) };
  }
  if (required && !existsSync(path)) {
    return {
      ok: false,
      skipped: false,
      issues: [
        'ad-hoc-image-map.json missing — write gothamFiles/.gate/ad-hoc-image-map.json before convert (design-image-import.md)',
      ],
      path: relPath(path),
    };
  }
  if (!existsSync(path)) {
    return { ok: true, skipped: true, issues: [], path: relPath(path) };
  }
  let data;
  try {
    data = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return { ok: false, skipped: false, issues: ['ad-hoc image-map is invalid JSON'], path: relPath(path) };
  }
  return validateImageMapPayload(data, {
    mapKey: 'ad-hoc',
    featureId: 'ad-hoc',
    prdFid: null,
    required,
    pathRel: relPath(path),
    statusText,
  });
}

export function validateDesignMdSections(designText = '') {
  const missing = [];
  if (!DESIGN_MD_REQUIRED_HEADINGS[0].test(designText)) missing.push('## References');
  if (
    !DESIGN_MD_REQUIRED_HEADINGS[1].test(designText) &&
    !/^##\s+Platform & surface\b/m.test(designText)
  ) {
    missing.push('## Platform & surface');
  }
  if (!DESIGN_MD_REQUIRED_HEADINGS[2].test(designText)) missing.push('## Foundation choice');
  if (!DESIGN_MD_REQUIRED_HEADINGS[3].test(designText)) missing.push('## Layout family');
  if (!DESIGN_MD_REQUIRED_HEADINGS[4].test(designText)) missing.push('## Anti-slop rules');
  if (!DESIGN_MD_REQUIRED_HEADINGS[5].test(designText) && !/squint|word.?swap|competitor/i.test(designText)) {
    missing.push('## Quality checks (squint / word-swap / competitor)');
  }
  if (!DESIGN_MD_REQUIRED_HEADINGS[6].test(designText)) {
    missing.push('## Pre-flight ship checklist');
  }
  const motionOn =
    /motion depth:\s*(subtle|expressive)/i.test(designText) ||
    yamlNestedVal(readStatus()?.text ?? '', 'design_system', 'motion_depth') === 'subtle' ||
    yamlNestedVal(readStatus()?.text ?? '', 'design_system', 'motion_depth') === 'expressive';
  if (motionOn && !/^##\s+Motion\b/m.test(designText)) {
    missing.push('## Motion (required when motion depth is subtle or expressive)');
  }
  return { ok: missing.length === 0, missing };
}

function extractMarkdownSection(text, headingRe) {
  const match = String(text ?? '').match(headingRe);
  if (!match) return '';
  const rest = String(text).slice(match.index + match[0].length);
  const next = rest.search(/^##\s+/m);
  return (next >= 0 ? rest.slice(0, next) : rest).trim();
}

function firstDesignLine(section) {
  for (const line of String(section ?? '').split('\n')) {
    const trimmed = line.replace(/^[-*x[\]]+\s*/i, '').replace(/\*\*/g, '').trim();
    if (trimmed && !/^#+/.test(trimmed)) return trimmed.slice(0, 160);
  }
  return '';
}

/** Compact Impeccable PRODUCT.md body derived from Alfred DESIGN.md. */
export function buildProductMdFromDesign(designText = '') {
  const audience = extractMarkdownSection(designText, /^##\s+Audience\b/im);
  const tone = extractMarkdownSection(designText, /^##\s+Tone\b/im);
  const anti = extractMarkdownSection(designText, /^##\s+Anti-slop/im);
  const toneLine = tone.match(/One-line tone:\s*(.+)/i)?.[1]?.trim() || firstDesignLine(tone);
  const users = firstDesignLine(audience) || 'See gothamFiles/docs/DESIGN.md';
  const antiRefs =
    anti
      .split('\n')
      .map((line) => line.replace(/^[-*[\]]+\s*(?:\[.\]\s*)?/i, '').trim())
      .filter((line) => line && !/^#+/.test(line))
      .slice(0, 6)
      .join('; ') || 'generic AI UI; purple-indigo defaults';
  const register = /landing|marketing|campaign|portfolio|brochure/i.test(designText)
    ? 'brand'
    : 'product';
  return [
    '# PRODUCT.md',
    `Users: ${users}`,
    `Register: ${register}`,
    `Brand voice: ${toneLine || 'See DESIGN.md tone'}`,
    `Anti-references: ${antiRefs}`,
    '',
    'Source: gothamFiles/docs/DESIGN.md — Alfred writes this so Impeccable can boot without /impeccable init.',
    '',
  ].join('\n');
}

function productMdLooksComplete(text = '') {
  const body = String(text).trim();
  if (body.length < 40) return false;
  if (/\b(?:TBD|TODO|NO_PRODUCT_MD)\b/i.test(body)) return false;
  return /Users:|Register:|Brand voice:/i.test(body);
}

/** Write gothamFiles/docs/PRODUCT.md from DESIGN.md when missing or still a stub.
 *  Accepts a complete root PRODUCT.md (Impeccable init) without rewriting. */
export function ensureProductMdFromDesign() {
  const rootProduct = join(root, 'PRODUCT.md');
  if (existsSync(rootProduct) && productMdLooksComplete(readFileSync(rootProduct, 'utf8'))) {
    return { ok: true, wrote: false, existed: true, path: 'PRODUCT.md' };
  }
  const dest = join(root, 'gothamFiles/docs/PRODUCT.md');
  if (existsSync(dest) && productMdLooksComplete(readFileSync(dest, 'utf8'))) {
    return { ok: true, wrote: false, existed: true, path: 'gothamFiles/docs/PRODUCT.md' };
  }
  const designPath = join(root, 'gothamFiles/docs/DESIGN.md');
  if (!existsSync(designPath)) {
    return { ok: false, wrote: false, issues: ['DESIGN.md missing — cannot write PRODUCT.md'] };
  }
  mkdirSync(join(root, 'gothamFiles/docs'), { recursive: true });
  writeTextAtomic(dest, buildProductMdFromDesign(readFileSync(designPath, 'utf8')));
  return { ok: true, wrote: true, existed: false, path: 'gothamFiles/docs/PRODUCT.md' };
}

/** Extra design shards when UI work + image refs or retrofit audit pending. */
export function designSupplementalSkillPaths(statusText = '', phase = null, subStep = null) {
  const out = [];
  if (!projectHasUiSurface(statusText)) return out;
  const isDesignPhase = phase === 'design_system';
  const isUiSubStep = ['0', '0.5', '4', '4.5', '5'].includes(String(subStep ?? ''));

  if ((isDesignPhase || isUiSubStep) && existsSync(join(root, DESIGN_TONE_REL))) {
    out.push(DESIGN_TONE_REL);
  }

  const hasImages = designSourcesHaveImages(statusText);
  if (hasImages && existsSync(join(root, DESIGN_IMAGE_IMPORT_REL))) {
    out.push(DESIGN_IMAGE_IMPORT_REL);
  }

  if (!isDesignPhase && !isUiSubStep && !hasImages) return out;

  const mode = statusText.match(/^mode:\s*(\S+)/m)?.[1] ?? detectMode();
  const auditDone = yamlNestedVal(statusText, 'design_system', 'audit_complete') === 'true';
  if (mode === 'RETROFIT' && !auditDone && existsSync(join(root, DESIGN_AUDIT_REL))) {
    out.push(DESIGN_AUDIT_REL);
  }
  if (motionEnabledForProject(statusText) && existsSync(join(root, DESIGN_MOTION_REL))) {
    out.push(DESIGN_MOTION_REL);
  }
  return out;
}

function normalizeCritiqueScores(scores, statusText = '', fid = null) {
  if (!scores || typeof scores !== 'object') return null;
  const out = {};
  const keys = critiqueScoreKeysRequired(statusText, fid);
  for (const key of keys) {
    const entry = scores[key];
    if (!entry || typeof entry !== 'object') return null;
    const verdict = String(entry.verdict ?? entry.status ?? '').toUpperCase();
    const evidence = String(entry.evidence ?? entry.note ?? '').trim();
    if (!['PASS', 'FAIL'].includes(verdict) || !evidence) return null;
    out[key] = { verdict, evidence: evidence.slice(0, 200) };
  }
  return out;
}

/** Validate provenance-bound design stamp (audit or critique). */
export function validateDesignStamp(stampPath, fid, { requireScores = false, statusText = '' } = {}) {
  if (!existsSync(stampPath)) {
    return { ok: false, issues: ['stamp missing'] };
  }
  let data;
  try {
    data = JSON.parse(readFileSync(stampPath, 'utf8'));
  } catch {
    return { ok: false, issues: ['stamp unreadable'] };
  }
  const issues = [];
  const st = statusText || readStatus()?.text || '';
  const scoreKeys = critiqueScoreKeysRequired(st, fid);
  if (data.feature && data.feature !== fid) issues.push(`feature mismatch (${data.feature})`);
  if (String(data.verdict ?? '').toUpperCase() !== 'PASS') {
    issues.push(`verdict ${data.verdict ?? 'missing'}`);
  }
  const reportFromFile = data.report_path ? hashReportFile(data.report_path) : null;
  if (!isValidSha256Hex(data.report_hash)) {
    if (reportFromFile) {
      issues.push('report_hash missing — must be full sha256 from --report file');
    } else {
      issues.push('report_hash missing — stamp Impeccable output with --report path or --report-hash');
    }
  } else if (reportFromFile && data.report_hash.toLowerCase() !== reportFromFile) {
    issues.push('report_hash does not match report_path file');
  }
  if (!data.command || String(data.command).length < 3) {
    issues.push('command missing — record the Impeccable/Fox command that produced the report');
  }
  const currentFp = computeUiSourceFingerprint();
  if (!data.source_fingerprint) {
    issues.push('source_fingerprint missing');
  } else if (data.source_fingerprint !== currentFp) {
    issues.push('stamp stale — UI/design sources changed since stamp');
  }
  if (requireScores) {
    const scores = normalizeCritiqueScores(data.scores, st, fid);
    if (!scores) {
      issues.push(
        `scores missing — require ${scoreKeys.join(', ')} each with PASS/FAIL + evidence`
      );
    } else {
      const failed = scoreKeys.filter((k) => scores[k].verdict === 'FAIL');
      if (failed.length) issues.push(`critique scores FAIL: ${failed.join(', ')}`);
    }
  }
  return { ok: issues.length === 0, issues, data, source_fingerprint: currentFp };
}

function resolveReportHash(options = {}) {
  const { reportPath, reportHash } = options;
  if (reportPath) {
    const fromFile = hashReportFile(reportPath);
    if (!fromFile) return null;
    if (reportHash && String(reportHash).toLowerCase() !== fromFile) return null;
    return fromFile;
  }
  // Bare --report-hash without on-disk report is rejected (no orphan SHA-256 stamps).
  return null;
}

/**
 * Stamp after /impeccable critique — requires report provenance.
 * options: { summary, reportPath, reportHash, command, scores }
 */
export function writeDesignCritique(fid, verdict, summaryOrOptions = '', maybeOptions = {}) {
  const options =
    typeof summaryOrOptions === 'object' && summaryOrOptions !== null
      ? summaryOrOptions
      : { summary: summaryOrOptions, ...maybeOptions };
  const report_hash = resolveReportHash(options);
  if (!report_hash) {
    return {
      ok: false,
      error: 'report_hash required — pass --report path/to/impeccable-report.md or --report-hash <sha256>',
    };
  }
  const scores = normalizeCritiqueScores(options.scores, readStatus()?.text ?? '', fid);
  const scoreKeys = critiqueScoreKeysRequired(readStatus()?.text ?? '', fid);
  if (String(verdict ?? 'PASS').toUpperCase() === 'PASS' && !scores) {
    return {
      ok: false,
      error: `scores required for PASS — JSON object with ${scoreKeys.join(', ')}`,
    };
  }
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  const payload = {
    feature: fid,
    verdict: verdict ?? 'PASS',
    summary: options.summary ?? '',
    at: new Date().toISOString(),
    tool: 'impeccable-critique',
    report_hash,
    report_path: options.reportPath ? String(options.reportPath).replace(/\\/g, '/') : null,
    command: options.command ?? 'impeccable critique',
    source_fingerprint: computeUiSourceFingerprint(),
    scores: scores ?? options.scores ?? null,
    schema: 2,
  };
  writeJsonAtomic(join(dir, `${fid}-design-critique.json`), payload);
  return { ok: true, ...payload };
}

/** Stamp after Alfred runs /impeccable audit (required when impeccable_required). */
export function writeImpeccableAudit(fid, verdict, summaryOrOptions = '', maybeOptions = {}) {
  const options =
    typeof summaryOrOptions === 'object' && summaryOrOptions !== null
      ? summaryOrOptions
      : { summary: summaryOrOptions, ...maybeOptions };
  const report_hash = resolveReportHash(options);
  if (!report_hash) {
    return {
      ok: false,
      error: 'report_hash required — pass --report path/to/impeccable-report.md or --report-hash <sha256>',
    };
  }
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  const payload = {
    feature: fid,
    verdict: verdict ?? 'PASS',
    summary: options.summary ?? '',
    at: new Date().toISOString(),
    tool: 'impeccable-audit',
    report_hash,
    report_path: options.reportPath ? String(options.reportPath).replace(/\\/g, '/') : null,
    command: options.command ?? 'impeccable audit',
    source_fingerprint: computeUiSourceFingerprint(),
    schema: 2,
  };
  writeJsonAtomic(join(dir, `${fid}-impeccable-audit.json`), payload);
  return { ok: true, ...payload };
}

/** Scan UI sources for raw Tailwind / hardcoded color slop. */
export function scanUiSlop(featureTouchedOnly = false) {
  const sources = collectSourceFiles().filter((f) =>
    /\.(tsx|jsx|vue|css|scss|html|tsx?)$/i.test(f)
  );
  let scoped = sources;
  if (featureTouchedOnly) {
    const lockPath = join(root, 'gothamFiles/.gate/fox-lock-last.json');
    if (existsSync(lockPath)) {
      try {
        const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
        const touched = new Set(
          (lock.files ?? lock.touched ?? [])
            .map((f) => String(f).replace(/\\/g, '/'))
            .filter(Boolean)
        );
        if (touched.size) {
          scoped = sources.filter((f) => touched.has(relPath(f)));
        }
      } catch {
        /* use full scan */
      }
    }
  }
  const slopHits = [];
  for (const file of scoped.slice(0, 200)) {
    let content;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const pat of UI_SLOP_PATTERNS) {
      if (pat.test(content)) {
        slopHits.push(relPath(file));
        break;
      }
    }
  }
  return slopHits;
}

function featureNeedsDesignGate(fid, statusText) {
  if (!projectHasUiSurface(statusText)) return false;
  return (
    yamlBoolInFeature(statusText, fid, 'frontend') || yamlBoolInFeature(statusText, fid, 'design')
  );
}

export function runDesignGate(fid, statusText) {
  const items = [];
  const push = (level, message) => items.push({ level, message });
  const config = readAlfredConfig();
  if (!projectHasUiSurface(statusText)) return finalizeGateItems(items, 'design', fid);
  if (!featureNeedsDesignGate(fid, statusText)) return finalizeGateItems(items, 'design', fid);

  const designPath = join(root, 'gothamFiles/docs/DESIGN.md');
  if (!existsSync(designPath)) {
    push('fail', `${fid}: DESIGN.md missing — tone brief required for UI projects`);
  } else {
    const sections = validateDesignMdSections(readFileSync(designPath, 'utf8'));
    if (!sections.ok) {
      push(
        'fail',
        `${fid}: DESIGN.md missing required sections: ${sections.missing.join(', ')} — see design-tone.md`
      );
    }
  }
  if (impeccableRequired(config, statusText)) {
    const product = ensureProductMdFromDesign();
    if (!product.ok) {
      push(
        'fail',
        `${fid}: PRODUCT.md missing — Fox writes it from DESIGN.md so Impeccable can boot (see design-tone.md)`
      );
    }
  }
  const frontendDone = yamlBoolInFeature(statusText, fid, 'frontend');
  const designDone = yamlBoolInFeature(statusText, fid, 'design');
  if (designSourcesHaveImages(statusText)) {
    const adHocCheck = validateAdHocImageMap(statusText);
    if (!adHocCheck.ok && !adHocCheck.skipped) {
      for (const issue of adHocCheck.issues.slice(0, 3)) {
        push('fail', issue);
      }
    }
  }
  if (designDone || frontendDone) {
    const imageMapCheck = validateImageMap(fid, statusText);
    if (!imageMapCheck.ok && !imageMapCheck.skipped) {
      for (const issue of imageMapCheck.issues.slice(0, 5)) {
        push('fail', issue);
      }
    }
  }
  const critique = join(root, `gothamFiles/.gate/${fid}-design-critique.json`);
  if (frontendDone && !existsSync(critique)) {
    push(
      'fail',
      `${fid}: design critique missing — Alfred runs /impeccable critique and Fox stamps with --report + --scores`
    );
  } else if (frontendDone) {
    const critiqueCheck = validateDesignStamp(critique, fid, { requireScores: true });
    if (!critiqueCheck.ok) {
      for (const issue of critiqueCheck.issues.slice(0, 4)) {
        push('fail', `${fid}: design critique — ${issue}`);
      }
    }
  }
  if (frontendDone && impeccableRequired(config, statusText)) {
    const auditPath = join(root, `gothamFiles/.gate/${fid}-impeccable-audit.json`);
    if (!existsSync(auditPath)) {
      push(
        'fail',
        `${fid}: impeccable audit missing — Alfred runs /impeccable audit then Fox --impeccable-audit --feature ${fid} --verdict PASS --report <path>`
      );
    } else {
      const auditCheck = validateDesignStamp(auditPath, fid, { requireScores: false });
      if (!auditCheck.ok) {
        for (const issue of auditCheck.issues.slice(0, 4)) {
          push('fail', `${fid}: impeccable audit — ${issue}`);
        }
      }
    }
    if (!impeccableSkillPath()) {
      push(
        'fail',
        `${fid}: Impeccable skill missing at ${IMPECCABLE_SKILL_REL} — redeploy Alfred bundle or npx impeccable install`
      );
    }
  }
  const slopHits = scanUiSlop(true);
  if (slopHits.length > 0 && frontendDone) {
    const level = impeccableRequired(config, statusText) ? 'fail' : 'concern';
    push(
      level,
      `${fid}: raw palette/arbitrary Tailwind, hardcoded hex, or AI-slop in ${slopHits.slice(0, 3).join(', ')} — use design tokens`
    );
  }
  if (frontendDone) {
    const renderedRequired = renderedQualityRequired(config, statusText);
    const demoRequired = uiDemoEvidenceRequired(config, statusText);
    if (renderedRequired) {
      const rendered = validateRenderedQualityEvidence(fid);
      if (!rendered.ok && (renderedRequired || rendered.exists)) {
        for (const message of rendered.issues.slice(0, 5)) {
          push(renderedRequired ? 'fail' : 'concern', `${fid}: rendered quality — ${message}`);
        }
      }
    } else if (demoRequired) {
      const smoke = validateSmokeEvidence(fid);
      if (!smoke.ok) {
        for (const message of smoke.issues.slice(0, 5)) {
          push('fail', `${fid}: ui demo evidence — ${message} (write gothamFiles/.gate/demo-${fid}/smoke-checklist.json)`);
        }
      }
    }
  }
  if (frontendDone && motionEnabledForProject(statusText) && impeccableRequired(config, statusText)) {
    const critiquePath = join(root, `gothamFiles/.gate/${fid}-design-critique.json`);
    if (existsSync(critiquePath)) {
      try {
        const c = JSON.parse(readFileSync(critiquePath, 'utf8'));
        const cmd = String(c.command ?? '');
        if (!/animate|audit|critique/i.test(cmd)) {
          push(
            'concern',
            `${fid}: motion enabled — run /impeccable animate before critique; stamp command should reference animate or audit`
          );
        }
      } catch {
        /* ignore */
      }
    }
  }
  return finalizeGateItems(items, 'design', fid);
}

/**
 * Re-validate design stamps + rendered evidence (not contrast re-measure).
 * Used by --spot-verify / --design-spot-verify when design: true.
 */
export function spotVerifyDesignEvidence(feature = null) {
  const status = readStatus();
  const fid = feature ?? status?.feature;
  if (!fid) {
    return { ok: false, status: 'SKIP', message: 'No feature for design spot-verify' };
  }
  const statusText = status?.text ?? '';
  if (!yamlBoolInFeature(statusText, fid, 'design')) {
    return { ok: true, status: 'SKIP', message: `${fid}: no design flag — design spot-verify skipped` };
  }
  const issues = [];
  const critiquePath = join(root, `gothamFiles/.gate/${fid}-design-critique.json`);
  const critique = validateDesignStamp(critiquePath, fid, { requireScores: true });
  if (!critique.ok) {
    for (const i of critique.issues) issues.push(`critique: ${i}`);
  }
  const config = readAlfredConfig();
  if (impeccableRequired(config, statusText)) {
    const auditPath = join(root, `gothamFiles/.gate/${fid}-impeccable-audit.json`);
    const audit = validateDesignStamp(auditPath, fid, { requireScores: false });
    if (!audit.ok) {
      for (const i of audit.issues) issues.push(`audit: ${i}`);
    }
  }
  if (yamlBoolInFeature(statusText, fid, 'frontend')) {
    if (renderedQualityRequired(config, statusText)) {
      const rendered = validateRenderedQualityEvidence(fid);
      if (!rendered.ok) {
        for (const i of rendered.issues.slice(0, 4)) issues.push(`rendered: ${i}`);
      }
    } else if (uiDemoEvidenceRequired(config, statusText)) {
      const smoke = validateSmokeEvidence(fid);
      if (!smoke.ok) {
        for (const i of smoke.issues.slice(0, 4)) issues.push(`demo: ${i}`);
      }
    }
  }
  if (issues.length === 0) {
    const stampPaths = [
      join(root, `gothamFiles/.gate/${fid}-design-critique.json`),
      join(root, `gothamFiles/.gate/${fid}-impeccable-audit.json`),
    ];
    for (const p of stampPaths) {
      if (!existsSync(p)) continue;
      try {
        const data = JSON.parse(readFileSync(p, 'utf8'));
        data.source = 'fox_spot_verify';
        data.spot_verified_at = new Date().toISOString();
        writeJsonAtomic(p, data);
      } catch {
        /* leave stamp */
      }
    }
    return {
      ok: true,
      status: 'PASS',
      message: `Design spot-verify PASS — ${fid} stamps + rendered evidence bound`,
      feature: fid,
    };
  }
  return {
    ok: false,
    status: 'FAIL',
    message: `Design spot-verify FAIL — ${issues.slice(0, 3).join('; ')}`,
    issues,
    feature: fid,
  };
}

/** True when the evidence source is a real runner — not Alfred, a stub, or a placeholder. */
export function isIndependentRenderedSource(source) {
  const value = String(source ?? '').trim();
  if (!value) return false;
  if (/^(alfred|agent|pending|estimate|placeholder|unknown)$/i.test(value)) return false;
  if (/adapter-stub|quality-adapter-stub|placeholder/i.test(value)) return false;
  return true;
}

/** Rendered UI proof supplied by the project's own E2E/a11y/visual tooling. */
export function writeRenderedQualityEvidence(fid, sourcePath) {
  if (!sourcePath || !existsSync(sourcePath)) {
    return { ok: false, issues: ['input JSON missing'] };
  }
  let source;
  try {
    source = JSON.parse(readFileSync(sourcePath, 'utf8'));
  } catch {
    return { ok: false, issues: ['input is not valid JSON'] };
  }
  if (!isIndependentRenderedSource(source.source)) {
    return {
      ok: false,
      issues: [
        'stub/placeholder source cannot satisfy rendered quality — wire Playwright/axe (or equivalent) and stamp with that runner name',
      ],
    };
  }
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  const rawArtifacts = hashEvidenceArtifacts(source.raw_artifacts);
  const payload = {
    schema: 1,
    feature: fid,
    at: new Date().toISOString(),
    code_fingerprint: computeCodeFingerprint(root),
    journeys: {
      passed: Number(source.journeys?.passed ?? 0),
      total: Number(source.journeys?.total ?? 0),
    },
    accessibility: {
      serious: Number(source.accessibility?.serious ?? 0),
      critical: Number(source.accessibility?.critical ?? 0),
    },
    visual: {
      verdict: String(source.visual?.verdict ?? 'UNKNOWN').toUpperCase(),
      changed: Number(source.visual?.changed ?? 0),
      reviewed: source.visual?.reviewed === true,
    },
    performance: source.performance ?? null,
    source: source.source ?? relPath(sourcePath),
    raw_artifacts: rawArtifacts,
  };
  writeJsonAtomic(join(dir, `${fid}-rendered-quality.json`), payload);
  return validateRenderedQualityEvidence(fid);
}

export function validateRenderedQualityEvidence(fid) {
  const path = join(root, `gothamFiles/.gate/${fid}-rendered-quality.json`);
  if (!existsSync(path)) return { ok: false, exists: false, issues: ['evidence missing'] };
  let data;
  try {
    data = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return { ok: false, exists: true, issues: ['evidence is invalid JSON'] };
  }
  const issues = [];
  if (data.feature !== fid) issues.push(`feature mismatch (${data.feature ?? 'missing'})`);
  if (!isIndependentRenderedSource(data.source)) {
    issues.push('independent rendered evidence source missing');
  }
  if (!data.code_fingerprint || data.code_fingerprint !== computeCodeFingerprint(root)) {
    issues.push('evidence stale — source changed since rendered checks');
  }
  const total = Number(data.journeys?.total ?? 0);
  const passed = Number(data.journeys?.passed ?? 0);
  if (total < 1) issues.push('no rendered user journey executed');
  else if (passed !== total) issues.push(`journeys ${passed}/${total} passed`);
  const serious = Number(data.accessibility?.serious ?? 0);
  const critical = Number(data.accessibility?.critical ?? 0);
  if (serious > 0 || critical > 0) {
    issues.push(`accessibility has ${serious} serious and ${critical} critical violation(s)`);
  }
  if (String(data.visual?.verdict ?? '').toUpperCase() !== 'PASS') {
    issues.push(`visual verdict ${data.visual?.verdict ?? 'missing'}`);
  }
  if (Number(data.visual?.changed ?? 0) > 0 && data.visual?.reviewed !== true) {
    issues.push('visual changes were not independently reviewed');
  }
  validateEvidenceArtifacts(data.raw_artifacts, issues, 'rendered');
  if (imageMapRequiresReferenceMatch(fid)) {
    validateReferencePairEvidence(fid, getReferencePairsFromEvidence(fid, data), issues);
    const projectType = projectTypeFromStatus(readStatus()?.text ?? '');
    if (projectType === 'mobile') {
      const pairs = getReferencePairsFromEvidence(fid, data);
      for (const pair of pairs) {
        const capture = String(pair?.capture_platform ?? pair?.platform ?? '').toLowerCase();
        if (capture && !['mobile', 'ios', 'android'].includes(capture)) {
          issues.push(`reference_pair ${pair.screen}: capture_platform must be mobile|ios|android`);
        }
      }
    }
  }
  return { ok: issues.length === 0, exists: true, issues, data, path: relPath(path) };
}

export function validateSmokeEvidence(fid) {
  const path = join(root, `gothamFiles/.gate/demo-${fid}/smoke-checklist.json`);
  if (!existsSync(path)) return { ok: false, exists: false, issues: ['smoke evidence missing'] };
  let data;
  try {
    data = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return { ok: false, exists: true, issues: ['smoke evidence is invalid JSON'] };
  }
  const issues = [];
  if (String(data.status ?? '').toLowerCase() !== 'pass') {
    issues.push(`status ${data.status ?? 'missing'}`);
  }
  if (!data.code_fingerprint || data.code_fingerprint !== computeCodeFingerprint(root)) {
    issues.push('smoke evidence stale — source changed');
  }
  const screenshots = Array.isArray(data.screenshots) ? data.screenshots : [];
  const acPaths = Array.isArray(data.ac_paths) ? data.ac_paths : [];
  if (!acPaths.length) issues.push('no acceptance-criteria path exercised');
  if (!data.source || /^(alfred|agent|pending|estimate)/i.test(data.source)) {
    issues.push('independent smoke source missing');
  }
  if (!data.runner || String(data.runner).trim().length < 2) {
    issues.push('independent smoke runner missing');
  }
  if (data.web_app === true && screenshots.length === 0) issues.push('web smoke requires screenshot evidence');
  const platform = String(data.platform ?? '').toLowerCase();
  if ((platform === 'mobile' || platform === 'desktop') && screenshots.length === 0) {
    issues.push(`${platform} smoke requires at least one device/window screenshot`);
  }
  for (const screenshot of screenshots) {
    if (!existsSync(join(root, screenshot))) issues.push(`screenshot missing — ${screenshot}`);
  }
  if (screenshots.length > 0) {
    validateEvidenceArtifacts(data.screenshot_artifacts, issues, 'smoke screenshot');
  }
  validateReferencePairEvidence(fid, data.reference_pairs, issues);
  const statusText = readStatus()?.text ?? '';
  const projectType = projectTypeFromStatus(statusText);
  if (imageMapRequiresReferenceMatch(fid) && projectType === 'mobile') {
    const smokePlatform = String(data.platform ?? '').toLowerCase();
    if (!['mobile', 'ios', 'android'].includes(smokePlatform)) {
      issues.push('mobile project image QA requires smoke platform mobile|ios|android (simulator/device capture)');
    }
  }
  return { ok: issues.length === 0, exists: true, issues, data, path: relPath(path) };
}

export function hashEvidenceArtifacts(paths) {
  if (!Array.isArray(paths)) return [];
  return paths.map((path) => {
    if (
      typeof path !== 'string' ||
      path.includes('..') ||
      /^[A-Za-z]:[\\/]/.test(path) ||
      path.startsWith('/')
    ) {
      return { path: String(path), sha256: null };
    }
    const absolute = join(root, path);
    return {
      path: path.replace(/\\/g, '/'),
      sha256: existsSync(absolute) ? createHash('sha256').update(readFileSync(absolute)).digest('hex') : null,
    };
  });
}

function validateEvidenceArtifacts(artifacts, issues, label) {
  if (!Array.isArray(artifacts) || artifacts.length === 0) {
    issues.push(`${label} raw evidence missing`);
    return;
  }
  for (const artifact of artifacts) {
    const current = hashEvidenceArtifacts([artifact?.path])[0];
    if (!artifact?.sha256 || !current?.sha256 || current.sha256 !== artifact.sha256) {
      issues.push(`${label} raw evidence missing or changed — ${artifact?.path ?? 'unknown'}`);
    }
  }
}

export function featureBlock(text, fid) {
  const blockRe = new RegExp(`- id:\\s*${fid}[\\s\\S]*?(?=\\n  - id:|\\nfeatures:\\s*\\[\\]|$)`);
  return text.match(blockRe)?.[0] ?? '';
}

const SKIP_ARTIFACT_FIELDS = new Set(['tests', 'backend', 'frontend', 'openapi', 'observability']);

export function skipArtifactPath(fid, field) {
  return join(root, `gothamFiles/.gate/${fid}-skip-${field}.json`);
}

export function writeSkipArtifact(fid, field, reason, approvedBy = 'bruce') {
  if (!isValidFeatureId(fid) || !SKIP_ARTIFACT_FIELDS.has(field)) {
    return { ok: false, error: 'invalid feature or field for skip artifact' };
  }
  const payload = {
    feature: fid,
    field,
    reason: String(reason ?? '').trim(),
    approved_by: approvedBy,
    at: new Date().toISOString(),
    code_fingerprint: computeCodeFingerprint(root),
  };
  if (payload.reason.length < 8) return { ok: false, error: 'skip reason too short' };
  const p = skipArtifactPath(fid, field);
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeJsonAtomic(p, payload);
  return { ok: true, path: relPath(p), payload };
}

export function yamlBoolInFeature(text, fid, field) {
  const parsed = parseProjectStatusDocument(text);
  if (parsed.ok) {
    const value = yamlDocFeatureField(parsed.doc, fid, field);
    if (value !== undefined) {
      if (value === true || value === 'true') return true;
      if (value === 'skipped') {
        if (SKIP_ARTIFACT_FIELDS.has(field)) {
          const p = skipArtifactPath(fid, field);
          if (!existsSync(p)) return false;
          try {
            const data = JSON.parse(readFileSync(p, 'utf8'));
            return String(data.reason ?? '').trim().length >= 8;
          } catch {
            return false;
          }
        }
        return true;
      }
      return false;
    }
  }
  const block = featureBlock(text, fid);
  const m = block.match(new RegExp(`${field}:\\s*(true|false|skipped)`));
  if (!m) return false;
  if (m[1] === 'true') return true;
  if (m[1] === 'skipped') {
    if (SKIP_ARTIFACT_FIELDS.has(field)) {
      const p = skipArtifactPath(fid, field);
      if (!existsSync(p)) return false;
      try {
        const data = JSON.parse(readFileSync(p, 'utf8'));
        return String(data.reason ?? '').trim().length >= 8;
      } catch {
        return false;
      }
    }
    return true;
  }
  return false;
}

export function featureRisk(text, fid) {
  const block = featureBlock(text, fid);
  const m = block.match(/risk:\s*(low|medium|high)/);
  return m ? m[1] : 'low';
}

/** Read a scalar field from a feature block in project-status.yml. */
export function featureYamlVal(text, fid, field) {
  const block = featureBlock(text, fid);
  const m = block.match(new RegExp(`${field}:\\s*(.+)`));
  if (!m) return null;
  return m[1].trim().replace(/^["']|["']$/g, '');
}

/** architecture_class from yaml or PRD/FEATURE_LIST corpus. */
export function featureArchitectureClass(fid, statusText) {
  const explicit = featureYamlVal(statusText, fid, 'architecture_class');
  if (explicit && ['crud', 'realtime', 'fan-out'].includes(explicit)) return explicit;
  return inferArchitectureClass(featureCorpusForId(fid, statusText));
}

/**
 * Alfred chooses loop vs graph per feature when global graph_engineering is on.
 * loop = Bat-Loop gates only; graph = full graph-check + counter-metrics at pre-demo.
 */
export function inferFeatureTopology(fid, statusText, config = readAlfredConfig()) {
  const explicit = featureYamlVal(statusText, fid, 'topology');
  if (explicit === 'loop' || explicit === 'graph') {
    return { topology: explicit, reasons: [`explicit topology: ${explicit}`], explicit: true };
  }

  const track = statusText.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  if (track === 'bat-signal' || track === 'gotham-lite') {
    return { topology: 'loop', reasons: [`track ${track}`], explicit: false };
  }

  const risk = featureRisk(statusText, fid);
  if (risk === 'high' || risk === 'medium') {
    return { topology: 'graph', reasons: [`risk: ${risk}`], explicit: false };
  }

  const arch = featureArchitectureClass(fid, statusText);
  if (arch === 'realtime' || arch === 'fan-out') {
    return { topology: 'graph', reasons: [`architecture_class: ${arch}`], explicit: false };
  }

  const rejection = readDemoRejectionState(fid);
  if ((rejection?.count ?? 0) >= 1) {
    return { topology: 'graph', reasons: ['prior demo rejection'], explicit: false };
  }

  const prd = findPrdPath(fid);
  const prdText = prd && existsSync(prd) ? readFileSync(prd, 'utf8') : '';
  const multiDomain = ['\\bauth\\b', '\\bdatabase\\b', '\\bschema\\b', '\\bmigration\\b', 'api contract'].filter(
    (re) => new RegExp(re, 'i').test(prdText)
  );
  if (multiDomain.length >= 3) {
    return { topology: 'graph', reasons: ['multi-domain PRD (auth/schema/api)'], explicit: false };
  }

  void config;
  return { topology: 'loop', reasons: ['risk: low · architecture_class: crud'], explicit: false };
}

/** Global graph flag + per-feature topology → effective graph ceremony for this F-id. */
export function featureUsesGraphEngineering(fid, statusText, config = readAlfredConfig()) {
  if (!configFlag(config, 'graph_engineering', false)) {
    return {
      effective: false,
      topology: 'loop',
      reasons: ['graph_engineering disabled'],
      explicit: false,
    };
  }
  const inferred = inferFeatureTopology(fid, statusText, config);
  return {
    effective: inferred.topology === 'graph',
    topology: inferred.topology,
    reasons: inferred.reasons,
    explicit: inferred.explicit,
  };
}

function updateFeatureFields(text, fid, fields) {
  const blockRe = new RegExp(`(- id:\\s*${fid}\\b[\\s\\S]*?)(?=\\n  - id:|\\nfeatures:\\s*\\[\\]|$)`);
  const match = text.match(blockRe);
  if (!match || match.index == null) return text;
  let block = match[1];
  for (const [key, value] of Object.entries(fields)) {
    const fieldRe = new RegExp(`^(    ${key}:\\s*).*$`, 'm');
    if (fieldRe.test(block)) {
      block = block.replace(fieldRe, `$1${value}`);
    } else {
      block = block.replace(/(- id:\s*\S+[^\n]*\n)/, `$1    ${key}: ${value}\n`);
    }
  }
  return text.slice(0, match.index) + block + text.slice(match.index + match[1].length);
}

/** Stamp inferred topology on a feature when missing — Alfred owns routing; Bruce never picks. */
export function stampFeatureTopology(fid, options = {}) {
  const status = readStatus();
  if (!status?.text || !fid) return { ok: false, error: 'missing status or feature' };
  const existing = featureYamlVal(status.text, fid, 'topology');
  if (existing && !options.force) {
    return { ok: true, topology: existing, stamped: false, reasons: [`explicit topology: ${existing}`] };
  }
  const inferred = inferFeatureTopology(fid, status.text);
  const path = status.path;
  withFileLock(path, () => {
    const text = readFileSync(path, 'utf8');
    writeTextAtomic(path, updateFeatureFields(text, fid, { topology: inferred.topology }));
  });
  return { ok: true, topology: inferred.topology, reasons: inferred.reasons, stamped: true };
}

export function graphRepairSteps(graphCheck) {
  if (!graphCheck || graphCheck.pre_demo_ready) return [];
  return (graphCheck.items ?? [])
    .filter((i) => i.level === 'fail' || i.level === 'concern')
    .map((i) => i.message)
    .filter(Boolean)
    .slice(0, 6);
}

function graphCheckLoopPass(extra = {}) {
  return {
    verdict: 'PASS',
    items: [],
    scope: 'graph',
    loops: { operational: 'ok', quality: 'ok', governance: 'ok', anchor: 'ok' },
    pre_demo_ready: true,
    ...extra,
  };
}

export function parseFeatures(statusText) {
  const features = [];
  const re = /- id:\s*(\S+)/g;
  const start = statusText.match(/^features:\s*\n/m);
  if (!start || start.index == null) return features;
  const tail = statusText.slice(start.index + start[0].length);
  const featuresSection = tail.split(
    /^(?:parallel|roadmap|tech_debt|open_questions|notes|decisions|skill_manifest|environment_manifest|team|interview):/m
  )[0];
  if (!featuresSection.trim() || featuresSection.trim() === '[]') return features;
  let m;
  while ((m = re.exec(featuresSection)) !== null) {
    const fid = m[1];
    features.push({
      id: fid,
      risk: featureRisk(statusText, fid),
      flags: Object.fromEntries(
        [...FEATURE_ORDER, 'demo_approved'].map((f) => [f, yamlBoolInFeature(statusText, fid, f)])
      ),
    });
  }
  return features;
}

export function detectMode() {
  const featureList = join(root, 'gothamFiles/docs/FEATURE_LIST.md');
  const statusPath = join(root, 'project-status.yml');
  const yamlMode = existsSync(statusPath)
    ? (readFileSync(statusPath, 'utf8').match(/^mode:\s*(\S+)/m)?.[1] ?? null)
    : null;
  // Substantial estate + no substantive FEATURE_LIST → RETROFIT (bare package.json ≠ brownfield)
  if (hasSubstantialSource() && !isFeatureListSubstantive(featureList)) return 'RETROFIT';
  // Durable stamp: install set mode RETROFIT until survey produces a real FEATURE_LIST
  if (yamlMode === 'RETROFIT' && !isFeatureListSubstantive(featureList)) return 'RETROFIT';
  if (!existsSync(statusPath)) return 'NEW';
  return 'RESUME';
}

export function readStatus() {
  const statusPath = join(root, 'project-status.yml');
  if (!existsSync(statusPath)) return null;
  const text = readFileSync(statusPath, 'utf8');
  return {
    path: statusPath,
    text,
    phase: yamlVal(text, 'current_phase') ?? 'discovery',
    feature: yamlVal(text, 'current_feature'),
    caveInspection: phaseField(text, 'architecture', 'cave_inspection') ?? 'pending',
    archReview: phaseField(text, 'architecture', 'arch_review') ?? 'pending',
    manifestStatus: yamlNestedVal(text, 'skill_manifest', 'status') ?? 'pending',
    environmentManifestStatus: yamlNestedVal(text, 'environment_manifest', 'status') ?? 'pending',
    designSystemStatus: yamlNestedVal(text, 'design_system', 'status') ?? 'pending',
    // web-app | api | cli | mobile | library — drives conditional gate logic
    projectType: yamlNestedVal(text, 'project', 'type') ?? '',
    track: yamlNestedVal(text, 'project', 'track') ?? 'gotham',
  };
}

export function findProjectSkill(statusText) {
  if (statusText) {
    const fromStatus = yamlNestedVal(statusText, 'skill_manifest', 'project_skill_path');
    if (fromStatus && existsSync(join(root, fromStatus))) return fromStatus;
  }
  const manifestPath = join(root, 'gothamFiles/docs/SKILL-MANIFEST.yml');
  if (existsSync(manifestPath)) {
    const manifestText = readFileSync(manifestPath, 'utf8');
    const m = manifestText.match(/^project_skill_path:\s*["']?([^"'\n#]+)["']?/m);
    if (m && existsSync(join(root, m[1].trim()))) return m[1].trim();
  }
  const agents = join(root, '.agents/skills');
  if (!existsSync(agents)) return null;
  try {
    for (const name of readdirSync(agents)) {
      if (name === 'find-skills') continue;
      const skill = join(agents, name, 'SKILL.md');
      if (existsSync(skill)) return `.agents/skills/${name}/SKILL.md`;
    }
  } catch {
    return null;
  }
  return null;
}

export function parseSkillManifest() {
  const manifestPath = join(root, 'gothamFiles/docs/SKILL-MANIFEST.yml');
  if (!existsSync(manifestPath)) return null;
  const text = readFileSync(manifestPath, 'utf8');
  const approved = /approved_by_bruce:\s*true/m.test(text);
  const layers = {};
  const layersBlock = text.match(/^layers:\s*\n([\s\S]*?)(?=^sub_step_load:|^conflicts_|^project_skill)/m)?.[1] ?? '';
  for (const layerName of layersBlock.matchAll(/^  (\w+):\s*\n([\s\S]*?)(?=^  \w+:|^sub_step_load:|$)/gm)) {
    const pkg = layerName[2].match(/^\s+package:\s*["']?([^"'\n#]*)["']?/m)?.[1]?.trim() ?? '';
    const path = layerName[2].match(/^\s+path:\s*["']?([^"'\n#]*)["']?/m)?.[1]?.trim() ?? '';
    if (pkg || path) layers[layerName[1]] = { package: pkg, path };
  }
  const subStepLoad = { ...DEFAULT_SUB_STEP_LOAD };
  const sslBlock = text.match(/^sub_step_load:\s*\n([\s\S]*?)(?=^conflicts_|^project_skill)/m)?.[1] ?? '';
  // Quoted ("0") and bare (design_system) keys — stub uses both.
  for (const m of sslBlock.matchAll(/^  (?:"([^"]+)"|(\w+)):\s*\[([^\]]*)\]/gm)) {
    const key = m[1] ?? m[2];
    subStepLoad[key] = m[3].split(',').map((s) => s.trim()).filter(Boolean);
  }
  const curated_at =
    text.match(/^curated_at:\s*["']?([^"'\n#]+)["']?/m)?.[1]?.trim() ||
    text.match(/^\s+curated_at:\s*["']?([^"'\n#]+)["']?/m)?.[1]?.trim() ||
    null;
  return { approved, layers, subStepLoad, path: manifestPath, curated_at };
}

export function featureNum(fid) {
  return fid?.replace(/\D/g, '') ?? '';
}

export function findPrdPath(fid) {
  const dir = join(root, 'gothamFiles/docs/features');
  if (!existsSync(dir)) return null;
  const lower = fid.toLowerCase();
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.md')) continue;
    if (name.endsWith('.execution.md')) continue;
    if (name.startsWith(`${fid}-`) || name.startsWith(`${lower}-`) || name.startsWith(`${fid}_`)) {
      return join(dir, name);
    }
  }
  return null;
}

/** Compact per-feature anchor for LEAN loops — beside PRD (engineering-gates §14). */
export function executionPath(fid) {
  const prd = findPrdPath(fid);
  if (!prd) return null;
  const exec = prd.replace(/\.md$/, '.execution.md');
  return existsSync(exec) ? exec : null;
}

export function featureSpecAnchor(fid) {
  const exec = executionPath(fid);
  if (exec) return exec;
  return findPrdPath(fid);
}

export function yamlFeatureScalar(text, fid, field) {
  const block = featureBlock(text, fid);
  const m = block.match(new RegExp(`${field}:\\s*["']?([^"'\n#]*)["']?`));
  return m ? m[1].trim() : null;
}

export function reflectBackPath(fid) {
  return join(root, `gothamFiles/docs/reflect-back/${fid}-reflect-back.md`);
}

export function archReviewDocPath() {
  return join(root, 'gothamFiles/docs/ARCH-REVIEW.md');
}

export function requirementsClarityPass(text, fid) {
  const v = yamlFeatureScalar(text, fid, 'requirements_clarity');
  if (v !== 'pass' && v !== 'true') return false;
  const p = reflectBackPath(fid);
  if (!existsSync(p)) return false;
  try {
    return validateReflectBackBody(readFileSync(p, 'utf8')).ok;
  } catch {
    return false;
  }
}

export function archReviewArtifactPass() {
  const p = archReviewDocPath();
  if (!existsSync(p)) return false;
  try {
    return validateArchReviewBody(readFileSync(p, 'utf8')).ok;
  } catch {
    return false;
  }
}

export function openapiPath(fid) {
  const n = featureNum(fid);
  if (!n) return null;
  const p = join(root, `gothamFiles/openapi/f${n}.yaml`);
  return existsSync(p) ? p : null;
}

export function designDir(fid) {
  return join(root, 'gothamFiles/design', fid);
}

export function spikePath(fid) {
  const p = join(root, `gothamFiles/docs/spikes/${fid}-spike.md`);
  return existsSync(p) ? p : null;
}

export function demoApprovalPath(fid) {
  return join(root, 'gothamFiles/.approvals', `${fid}.demo`);
}

export function clientAcceptancePath(fid) {
  return join(root, 'gothamFiles/.approvals', `${fid}.client`);
}

export function hasClientAcceptance(fid) {
  return Boolean(fid) && existsSync(clientAcceptancePath(fid));
}

const FOX_APPROVAL_COMMAND =
  /^\s*(?:node|yarn|npm|npx|pnpm)\s+[^\n]*scripts\/alfred-fox\.mjs\b/i;

export function isProtectedApprovalPath(filePath) {
  const norm = String(filePath ?? '').replace(/\\/g, '/').replace(/^\.\//, '');
  return /^gothamFiles\/\.approvals\/(?:F\d+\.(?:demo|client)|CR-\d+\.cr|BS-[a-z0-9-]+\.fix)$/i.test(
    norm
  );
}

export function foxCommandMutatesApprovals(command) {
  const cmd = String(command ?? '');
  if (!cmd.trim()) return false;
  if (!/gothamFiles\/\.approvals/i.test(cmd)) return false;
  if (FOX_APPROVAL_COMMAND.test(cmd) && !/[>]{1,2}/.test(cmd)) return false;
  return /(?:>>?|\|\s*tee\b|Out-File\b|Set-Content\b|Add-Content\b|New-Item\b|echo\b|printf\b)/i.test(
    cmd
  );
}

function appendApprovalAudit(entry) {
  const path = join(root, 'gothamFiles/.gate/approval-log.jsonl');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify({ ...entry, at: entry.at ?? new Date().toISOString() })}\n`, {
    flag: 'a',
  });
}

function writeFoxApprovalStamp(absPath, payload) {
  mkdirSync(dirname(absPath), { recursive: true });
  const stamp = {
    schema: 1,
    verdict: 'approved',
    source: payload.source ?? 'fox',
    feature: payload.feature ?? null,
    kind: payload.kind,
    at: payload.at ?? new Date().toISOString(),
    approver: payload.approver ?? detectDeveloperIdentity(),
    notes: payload.notes ?? '',
    policy: payload.policy ?? 'bruce',
  };
  writeFileSync(absPath, `${JSON.stringify(stamp, null, 2)}\n`);
  appendApprovalAudit({
    kind: stamp.kind,
    feature: stamp.feature,
    source: stamp.source,
    approver: stamp.approver,
    at: stamp.at,
  });
  return stamp;
}

export function isFoxApprovalStamp(text, kind = null) {
  const raw = String(text ?? '').trim();
  if (!raw) return false;
  try {
    const data = JSON.parse(raw);
    if (data?.verdict !== 'approved') return false;
    if (!String(data.source ?? '').startsWith('fox')) return false;
    if (kind && data.kind && data.kind !== kind) return false;
    if (!data.at || !data.approver) return false;
    return true;
  } catch {
    return /approved/i.test(raw);
  }
}

/** Fox-stamped demo approval after Bruce says *I approve*. */
export function recordDemoApproval(fid, opts = {}) {
  const id = String(fid || '').toUpperCase();
  if (!isValidFeatureId(id)) return { ok: false, error: 'pass feature F-id (e.g. F2)' };
  const stamp = writeFoxApprovalStamp(demoApprovalPath(id), {
    kind: 'demo',
    feature: id,
    source: opts.source ?? 'fox',
    notes: opts.notes ?? '',
    policy: opts.policy ?? 'bruce',
    approver: opts.approver ?? detectDeveloperIdentity(),
    at: opts.at,
  });
  writeGateArtifact('demo-approve', id, { verdict: 'PASS', ...stamp });
  return { ok: true, feature: id, approval: relPath(demoApprovalPath(id)), stamp };
}

/** Opt-in stakeholder stamp — not commercial SOW control. */
export function clientAcceptanceRequired(statusText, config = null) {
  const cfg = config ?? readAlfredConfig();
  if (configFlag(cfg, 'client_acceptance_required', false)) return true;
  if (yamlNestedVal(statusText, 'project', 'client_acceptance') === 'true') return true;
  return yamlNestedVal(statusText, 'project', 'client_facing') === 'true';
}

/** Write .approvals/FN.client after Bruce says *client accepted*. */
export function recordClientAcceptance(fid, opts = {}) {
  const id = String(fid || '').toUpperCase();
  if (!/^F\d+$/.test(id)) return { ok: false, error: 'pass feature F-id (e.g. F2)' };
  const stamp = writeFoxApprovalStamp(clientAcceptancePath(id), {
    kind: 'client',
    feature: id,
    source: 'fox',
    notes: opts.notes || '',
    approver: detectDeveloperIdentity(),
    at: opts.at,
  });
  const gatePath = join(root, 'gothamFiles/.gate', `${id}-client.json`);
  mkdirSync(dirname(gatePath), { recursive: true });
  writeFileSync(gatePath, `${JSON.stringify({ feature: id, at: stamp.at, notes: stamp.notes, stamp }, null, 2)}\n`);
  return { ok: true, feature: id, approval: relPath(clientAcceptancePath(id)), gate: relPath(gatePath), stamp };
}

function demoApprovedCount(statusText) {
  return parseFeatures(statusText).filter((f) => yamlBoolInFeature(statusText, f.id, 'demo_approved'))
    .length;
}

function discoveryBacklogCount(statusText) {
  return getAllOpenQuestions(statusText).filter((q) => isDiscoveryBacklogQuestion(q)).length;
}

export function hasDesignArtifacts(fid, prdPath) {
  const dir = designDir(fid);
  if (existsSync(dir)) {
    try {
      if (readdirSync(dir).some((f) => !f.startsWith('.'))) return true;
    } catch {
      /* empty */
    }
  }
  if (prdPath && existsSync(prdPath)) {
    const prd = readFileSync(prdPath, 'utf8');
    if (/figma\.com/i.test(prd)) return true;
  }
  return false;
}

export function prdHasSecurity(prdPath) {
  if (!prdPath || !existsSync(prdPath)) return false;
  const prd = readFileSync(prdPath, 'utf8');
  if (!/##\s*Security/i.test(prd)) return false;
  const sec = prd.split(/##\s*Security/i)[1]?.split(/^##\s/m)[0] ?? '';
  if (!sec.trim()) return false;
  if (/\[\s*\]/.test(sec) && !/:\s*\[Y\s*\/\s*N\]/i.test(sec)) {
    const unchecked = (sec.match(/- \[ \]/g) ?? []).length;
    const checked = (sec.match(/- \[[xX]\]/g) ?? []).length;
    if (unchecked > 0 && checked === 0) return false;
  }
  return true;
}

export function prdHasAcceptanceCriteria(prdPath) {
  if (!prdPath || !existsSync(prdPath)) return false;
  return parsePrdAcIds(prdPath).length > 0;
}

export function nfrLooksComplete() {
  const p = join(root, 'gothamFiles/docs/NFR.md');
  if (!existsSync(p)) return false;
  const text = readFileSync(p, 'utf8');
  if (/\bTBD\b/i.test(text)) return false;
  if (/\bTODO\b/i.test(text)) return false;
  if (/\[fill in\]/i.test(text)) return false;
  return text.trim().length > 200;
}

export function skillsForSubStep(manifest, subStep, projectSkillPath, options = {}) {
  const out = [];
  if (projectSkillPath) out.push(projectSkillPath);
  if (!subStep && options.phase !== 'design_system') return out;
  const stepKey = subStep ?? (options.phase === 'design_system' ? 'design_system' : null);
  if (!stepKey) return out;
  const keys =
    manifest?.subStepLoad?.[stepKey] ?? DEFAULT_SUB_STEP_LOAD[stepKey] ?? [];
  for (const key of keys) {
    const layer = manifest?.layers?.[key];
    if (layer?.path && existsSync(join(root, layer.path))) out.push(layer.path);
    else if (layer?.package) out.push(`(${layer.package})`);
  }
  // Mandatory Impeccable: always attach bundled skill on UI steps even if manifest path empty.
  const statusText = options.statusText ?? '';
  const config = options.config ?? readAlfredConfig();
  if (
    impeccableRequired(config, statusText) &&
    isImpeccableUiStep(stepKey, options.phase) &&
    impeccableSkillPath()
  ) {
    const path = impeccableSkillPath();
    if (path && !out.includes(path)) out.push(path);
  }
  for (const p of designSupplementalSkillPaths(statusText, options.phase, stepKey)) {
    if (!out.includes(p)) out.push(p);
  }
  if (
    motionEnabledForProject(statusText) &&
    ['4', '4.5'].includes(String(stepKey ?? '')) &&
    manifest?.layers?.motion_craft?.path
  ) {
    const motionPath = manifest.layers.motion_craft.path;
    if (existsSync(join(root, motionPath)) && !out.includes(motionPath)) {
      out.push(motionPath);
    }
  }
  return out;
}

/** E2E sub-step 2.5 — web delivery surface only; opt out: alfred.toml → e2e_required = false */
export function needsE2eStep(statusText, config = readAlfredConfig()) {
  const surfaces = detectDeliverySurfaces({ statusText }).surfaces;
  const hasWeb =
    surfaces.length > 0
      ? surfaces.includes('web')
      : (yamlNestedVal(statusText, 'project', 'type') ?? '') === 'web-app';
  if (!hasWeb) return false;
  return configFlag(config, 'e2e_required', false);
}

/** Lite / bat-signal may skip 3.5 when skip_observability_lite (default true for those tracks). */
export function needsObservabilityStep(statusText, config = readAlfredConfig()) {
  const track = statusText.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  if (track === 'oracle') return true;
  if (track === 'bat-signal' || track === 'gotham-lite') {
    return !configFlag(config, 'skip_observability_lite', true);
  }
  return !configFlag(config, 'skip_observability_lite', false);
}

export function nextFeatureSubStep(statusText, fid) {
  if (!fid) return { step: null, label: 'Set current_feature in project-status.yml' };
  const risk = featureRisk(statusText, fid);
  // E2E is required only for web-app — all other types auto-skip (skipped counts as done via yamlBoolInFeature)
  const needsE2e = needsE2eStep(statusText);
  const needsObs = needsObservabilityStep(statusText);
  for (const s of SUB_STEPS) {
    if (s.needsHighRisk && risk !== 'high') continue;
    if (s.needsE2e && !needsE2e) continue;
    if (s.needsObservability && !needsObs) continue;
    if (!yamlBoolInFeature(statusText, fid, s.field)) {
      return { step: s.step, label: s.label, field: s.field };
    }
  }
  if (!yamlBoolInFeature(statusText, fid, 'demo_approved')) {
    return { step: '5', label: 'Demo and patrol approval (sub-step 5)', field: 'demo_approved' };
  }
  if (isGitRepo() && !yamlBoolInFeature(statusText, fid, 'git_committed')) {
    return {
      step: '5.1',
      label: 'Git commit — sync ROADMAP + CHANGELOG, then commit (Bruce approves)',
      field: 'git_committed',
    };
  }
  return { step: 'done', label: `Feature ${fid} complete — pick next pending feature`, field: null };
}

export function productionReadinessReportDone(statusText) {
  const solstice = yamlNestedVal(statusText, 'production_readiness', 'solstice_report');
  const legacy = yamlNestedVal(statusText, 'production_readiness', 'sanjay_report');
  return solstice === 'true' || legacy === 'true';
}

export function phaseNext(phase, statusText) {
  const prodStatus = yamlNestedVal(statusText, 'production_readiness', 'status');
  const reportDone = productionReadinessReportDone(statusText);
  const prodComplete = reportDone || prodStatus === 'done';
  const devops = devOpsRequiredFromStatus(statusText);
  const platformDone = platformOpsPhaseStatus(statusText) === 'done';
  const chain = {
    discovery: 'prd — write PRDs for all features',
    prd: 'architecture — eight docs + ADR-001 + skill procurement (see engineering-gates.md)',
    architecture: 'skill procurement → cave inspection → design_system or feature_loop',
    design_system: 'feature_loop — start lowest incomplete feature',
    feature_loop: 'continue current feature sub-steps',
    done: prodComplete
      ? devops && !platformDone
        ? 'platform ops — COST-MODEL + PLATFORM-OPS (playbook-platform-ops.md)'
        : 'Ship complete — lean patrol / next milestone when Bruce asks'
      : 'production readiness audit — Alfred should suggest this to Bruce if not yet run',
    production_readiness: prodComplete
      ? devops && !platformDone
        ? 'platform ops — cost model, deploy runbook, staging evidence'
        : 'Alfred debrief → post_ship or fix critical gaps'
      : 'Ask Bruce: "Shall I run a production readiness audit?" — then read production-readiness skill',
    platform_ops: platformDone
      ? 'post_ship checklist — analytics, feedback, next milestone'
      : 'playbook-platform-ops.md — COST-MODEL, PLATFORM-OPS, cloud MCP if available',
    post_ship: 'plan next milestone',
  };
  return chain[phase] ?? 'Say Alfred for guidance';
}

function relPath(abs) {
  if (!abs) return null;
  return abs.replace(root, '').replace(/^[/\\]/, '').replace(/\\/g, '/');
}

export function activationMode(phase, track = 'gotham') {
  if (track === 'nano') return 'nano';
  if (track === 'bat-signal') return 'lean';
  if (phase === 'feature_loop' || phase === 'design_system') return 'lean';
  if (engagementIntakePhase(phase) && detectEngagementMode() === 'spec-ready') return 'lean';
  // Token: late phases need Receipt + orientation, not FULL shard reloads
  if (phase === 'done' || phase === 'post_ship' || phase === 'production_readiness' || phase === 'platform_ops') return 'lean';
  return 'full';
}

function addUnique(list, path) {
  if (!path || list.length >= MAX_PREFLIGHT) return;
  const norm = path.replace(/\\/g, '/');
  if (!list.includes(norm)) list.push(norm);
}

/** AC sections relevant to current sub-step — token slices for preflight. */
export function buildFileSlices(fid, subStep, track = 'gotham') {
  const slices = [];
  const prd = findPrdPath(fid);
  if (!prd || !subStep) return slices;
  const rel = relPath(prd);
  const step = String(subStep);
  if (['0', '1', '2', '2.5'].includes(step)) {
    slices.push({ path: rel, sections: ['## Acceptance Criteria', '## User stories'] });
  } else if (step === '3' || step === '3.5') {
    slices.push({ path: rel, sections: ['## Acceptance Criteria', '## API', '## Security'] });
  } else if (['4', '4.5', '5'].includes(step)) {
    slices.push({ path: rel, sections: ['## Acceptance Criteria', 'screens:', '## UI'] });
  }
  const oa = openapiPath(fid);
  if (oa && ['1', '2', '3', '4', '4.5'].includes(step)) {
    slices.push({ path: relPath(oa), sections: ['paths'] });
  }
  if (track === 'gotham-lite') {
    const folder = changeFolderTasksPath(fid);
    if (folder) slices.push({ path: relPath(folder), sections: ['## Tasks'] });
  }
  return slices.slice(0, MAX_PREFLIGHT);
}

/** Extract high-signal sections from a skill shard — keeps butler tone, drops essays. */
export function distillSkillShard(name, text, maxChars = 1400) {
  const keepHeads = [
    /^#\s/m,
    /Bruce|Master Bruce|Receipt|Anti-pattern|Hard stop|Bat-Loop|Graph|graph engineering|Identity|FAIL layer|failure_layer|Gate|proceed|I approve/i,
  ];
  const lines = text.split('\n');
  const out = [];
  // ponytail: lean budget — only loop-engineering starts open; voice-economy via Identity headers
  let keep = name === 'loop-engineering.md';
  let budget = maxChars;
  let tableRows = 0;
  const maxTableRows = name === 'intents.md' ? 24 : 40;
  for (const line of lines) {
    if (/^#{1,3}\s/.test(line)) {
      keep =
        keepHeads.some((re) => re.test(line)) ||
        /Anti-pattern|Hard stop|Receipt|Bruce.?3|Identity|FAIL layer|Graph|Intents|Routing|Approval gates/i.test(line);
    }
    if (/^\|/.test(line)) {
      if (tableRows >= maxTableRows) continue;
      tableRows += 1;
    }
    if (!keep && !/^\|/.test(line) && !/^[-*]\s/.test(line)) continue;
    if (budget <= 0) break;
    out.push(line);
    budget -= line.length + 1;
  }
  if (out.length < 8) {
    return text.slice(0, maxChars);
  }
  return out.join('\n').trim();
}

/** Config keys Alfred/hooks need in the hot-path orient — not the full TOML dump. */
const ORIENT_CONFIG_KEYS = [
  'fox_lock',
  'lean_compact',
  'playbook_substep_compile',
  'engineering_gates_compile',
  'approval_policy',
  'machine_approval',
  'skip_observability_lite',
  'wave_auto_dispatch',
  'auto_robin',
  'converge_required',
  'impeccable_required',
  'plan_check_required',
  'migration_review_required',
  'query_review_required',
  'external_api_resilience_required',
  'context_warn_tokens',
  'context_rotate_tokens',
  'max_context_files',
  'telemetry_required',
  'smoke_required',
  'headless_patrol',
  'superpowers_strict',
  'superpowers_bundle',
  'loop_mode',
  'graph_engineering',
  'graph_model_tiering',
  'graph_node_token_budget',
  'graph_org_strict',
  'context_profile',
  'codebase_memory_auto_offer',
  'codebase_memory_enabled',
  'codebase_memory_query_first',
  'codebase_memory_strict',
  'codebase_memory_skipped',
  'max_parallel_tasks',
  'wave_executor',
  'laptop_mode',
];

/**
 * Split full orient payload into agent hot-path + detail file.
 * Control surface stays; procurement plans / full config / checklist move to detail.
 */
export function partitionOrientation(full) {
  if (!full || typeof full !== 'object') return { agent: full, detail: null };
  // Idempotent: already-slim agent payloads keep existing detail file
  if (full.detail_path && !full.workflow_checklist && full.config && !full.config.patrol_max_tokens) {
    return { agent: full, detail: null };
  }
  const phase = full.phase;
  const needProcurement = phase === 'architecture';
  const needWave = Boolean(full.wave_required || full.wave_auto_dispatch);
  const needRobin = Boolean(full.robin_auto_dispatch);
  const needKickoffPayloads = phase === 'discovery' && Boolean(full.kickoff_research);

  const detail = {
    at: full.at,
    config: full.config ?? null,
    workflow_checklist: full.workflow_checklist ?? null,
    skill_procurement_plan: full.skill_procurement_plan ?? null,
    environment_procurement_plan: full.environment_procurement_plan ?? null,
    kickoff_research_payloads: full.kickoff_research_payloads ?? null,
    requirements_assessment: full.requirements_review?.assessment ?? null,
    wave_payloads: needWave ? null : full.wave_payloads ?? null,
    robin_payloads: full.robin_payloads ?? null,
  };

  const cfg = full.config && typeof full.config === 'object' ? full.config : {};
  const configSlim = {};
  for (const key of ORIENT_CONFIG_KEYS) {
    if (cfg[key] !== undefined) configSlim[key] = cfg[key];
  }

  const agent = { ...full };
  agent.config = configSlim;
  delete agent.workflow_checklist;
  agent.workflow_checklist_path = 'gothamFiles/.gate/workflow-checklist.md';
  // Compact pending IDs for LEAN — full checklist lives in orientation-detail.json
  const pending = Array.isArray(full.workflow_pending_required)
    ? full.workflow_pending_required
    : (Array.isArray(full.workflow_checklist) ? full.workflow_checklist : [])
        .filter((i) => i && i.required !== false && !i.done)
        .map((i) => i.id ?? i)
        .filter(Boolean);
  agent.workflow_checklist_summary = pending.slice(0, 10);
  agent.detail_path = 'gothamFiles/.gate/orientation-detail.json';

  if (!needProcurement) {
    delete agent.skill_procurement_plan;
    delete agent.environment_procurement_plan;
  }
  if (!needKickoffPayloads) {
    delete agent.kickoff_research_payloads;
  }
  if (full.sequential_dispatch || !needWave) agent.wave_payloads = null;
  if (full.sequential_dispatch || !full.robin_payloads) delete agent.robin_payloads;
  if (full.sequential_dispatch) {
    agent.wave_auto_dispatch = false;
    agent.robin_auto_dispatch = false;
  }

  if (agent.requirements_review && typeof agent.requirements_review === 'object') {
    agent.requirements_review = {
      sufficient: agent.requirements_review.sufficient,
      supplied_doc: agent.requirements_review.supplied_doc ?? null,
    };
  }

  return { agent, detail };
}

/** Fox-compiled single read for LEAN — compact by default (lean_compact). */
export function buildLeanManifest(contextProfile = 'standard') {
  const skillRoot = join(root, '.cursor/skills/alfred');
  const config = readAlfredConfig();
  const compact = configFlag(config, 'lean_compact', true);
  const profile = CONTEXT_PROFILES.has(contextProfile) ? contextProfile : 'standard';
  const parts = ['loop-engineering.md', 'autonomy.md', 'voice-economy.md', 'intents.md'];
  if (!isBatLoop(config)) parts.shift();
  const shardBudget = {
    'loop-engineering.md': 1400,
    'autonomy.md': 900,
    'voice-economy.md': 800,
    'intents.md': 1100,
  };
  const chunks = [
    '# Alfred LEAN manifest',
    '',
    compact
      ? `> Fox-compiled compact — butler identity + Bat-Loop gates + context profile **${profile}**. Full shards on FULL activation.`
      : `> Fox-compiled — one \`@\` replaces autonomy + voice-economy + intents in LEAN mode. Context profile: **${profile}**.`,
    '',
    '**You are Alfred Pennyworth.** Address Master Bruce. Receipt ≤4 lines. Proceed when `auto_proceed`. Never claim PASS without Fox verify evidence.',
    '',
  ];
  for (const name of parts) {
    const p = join(skillRoot, name);
    if (!existsSync(p)) continue;
    const body = readFileSync(p, 'utf8');
    const distilled = compact ? distillSkillShard(name, body, shardBudget[name] ?? 1400) : body;
    chunks.push(`---\n\n## ${name}\n\n${distilled}`);
  }
  // Quality floor: always keep control-surface lines even if distiller budget cuts essays
  if (compact) {
    chunks.push(`---

## Control surface (required)

- **Fox Lock:** never claim PASS without fresh Fox verify / spot-verify evidence
- **Infra read-only:** never edit \`.cursor/skills/alfred\`, hooks, or \`scripts/alfred-*\` to pass gates or to fix status/orient. Writable: \`alfred.toml\`, \`project-status.yml\`, \`gothamFiles/\`, product code. Ceremony mismatch → change \`alfred.toml\` knobs; same FAIL ×3 → STUCK for Bruce
- **Status:** *status?* / *What's next?* → read \`orientation.json\` if present; do not run Fox; never patch Fox scripts
- **Hard stops:** STUCK (same FAIL ×3), context POOR/ROTATE, discovery cap, demo → Bruce *I approve* → Fox \`--demo-approve\`
- **Graph:** before sub-step 5, Fox \`--graph-check\` must PASS (\`graph_pre_demo.pre_demo_ready\`); Alfred owns loop+graph — never invite Bruce early
- **Sequential:** when orientation \`sequential_dispatch: true\` (laptop / \`max_parallel_tasks=1\`) — main thread only; no Wave/Robin Tasks; \`adversarial_review: inline\` + write \`FN-review.json\`
- **RAM-safe:** if orientation \`ram_profile.hanging_risk\` (common after upgrade), mention once with override file if any. *system is hanging* / *apply RAM-safe config* → Fox \`--ram-safe\` (all config layers; explicit gate keys unchanged). *restore RAM-safe* → \`--ram-safe-restore\`. *check Alfred config* → \`--ram-safe --check\` only
- **FAIL layer:** repair \`intent\` | \`spec\` | \`code\` only — do not patch the wrong layer
- **Ledger:** trust orientation \`workflow_*\`; load \`workflow-track.json\` only for status/stale
- **Detail:** load \`orientation-detail.json\` only for architecture/procurement
- **Tokens:** prefer \`file_slices[]\` + max 5 preflight files; never re-read full orientation inside preflight
`);
  }
  chunks.push(contextProfileLeanBlock(profile));
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  const out = join(root, 'gothamFiles/.gate/alfred-lean.md');
  writeFileSync(out, `${chunks.join('\n')}\n`);
  return relPath(out);
}

const RECEIPTS_PATH = () => join(root, 'gothamFiles/.gate/receipts.json');

export function appendPatrolReceipt(receipt) {
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  const p = RECEIPTS_PATH();
  return withFileLock(p, () => {
    let data = { receipts: [] };
    if (existsSync(p)) {
      try {
        data = JSON.parse(readFileSync(p, 'utf8'));
      } catch {
        data = { receipts: [] };
      }
    }
    data.receipts = data.receipts ?? [];
    data.receipts.push({ ...receipt, at: new Date().toISOString() });
    data.receipts = data.receipts.slice(-5);
    writeJsonAtomic(p, data);
    return data.receipts;
  });
}

function readPatrolReceipts() {
  const p = RECEIPTS_PATH();
  if (!existsSync(p)) return [];
  try {
    return JSON.parse(readFileSync(p, 'utf8')).receipts ?? [];
  } catch {
    return [];
  }
}

/** Iron law — Receipt PASS must match fresh verify + patrol fingerprint. */
export function validateReceiptEvidence(orient = null) {
  const verifyPath = join(root, 'gothamFiles/.gate/verify-last.json');
  if (!existsSync(verifyPath)) {
    return { ok: false, message: 'No verify evidence — cannot claim Gate PASS' };
  }
  let data;
  try {
    data = JSON.parse(readFileSync(verifyPath, 'utf8'));
  } catch {
    return { ok: false, message: 'verify-last.json unreadable' };
  }
  const last = data.last ?? data.entries?.[data.entries.length - 1];
  if (!last?.at) return { ok: false, message: 'Verify evidence has no timestamp' };
  const expectedFeature = orient?.feature && orient.feature !== 'null' ? orient.feature : null;
  if (expectedFeature && !last.feature) {
    return { ok: false, message: `Verify evidence missing feature ${expectedFeature}` };
  }
  if (expectedFeature && last.feature !== expectedFeature) {
    return { ok: false, message: `Verify evidence is for ${last.feature}, not ${expectedFeature}` };
  }
  const ageMs = Date.now() - new Date(last.at).getTime();
  if (ageMs > 4 * 60 * 60 * 1000) {
    return { ok: false, message: 'Verify evidence older than 4h' };
  }
  const fp = orient?.context_fingerprint ?? readContextFingerprintFromStatePublic();
  if (fp && last.context_fingerprint && last.context_fingerprint !== fp) {
    return { ok: false, message: 'Verify fingerprint stale vs patrol state' };
  }
  if (Number(last.exit ?? 0) !== 0) {
    return { ok: false, message: `Last verify exit ${last.exit}` };
  }
  if (!last.source || last.source === 'alfred_estimate') {
    return { ok: false, message: 'Verify evidence source is missing or estimated' };
  }
  if (last.source === 'agent_report' && !last.spot_verified_at) {
    return { ok: false, message: 'Agent-reported verify needs Fox --spot-verify' };
  }
  if (
    ['script', 'fox_script_verify'].includes(String(last.source ?? '')) &&
    !last.script_executed_at &&
    !last.spot_verified_at
  ) {
    return { ok: false, message: 'Script verify must be executed by Fox this session (--command or npm script)' };
  }
  return { ok: true, message: 'Receipt evidence valid', claim: last.claim, summary: last.summary };
}

export function hasFreshTddEvidence(feature = null) {
  const path = join(root, 'gothamFiles/.gate/verify-last.json');
  if (!existsSync(path)) return false;
  try {
    const data = JSON.parse(readFileSync(path, 'utf8'));
    const entries = Array.isArray(data.entries) ? data.entries : data.last ? [data.last] : [];
    const fingerprint = computeCodeFingerprint(root);
    return entries.some((entry) => {
      if (entry.tdd_red_green !== true) return false;
      if (Number(entry.exit) !== 0) return false;
      if (feature && entry.feature && entry.feature !== feature) return false;
      if (entry.code_fingerprint !== fingerprint) return false;
      if (!entry.script_executed_at && !entry.spot_verified_at) return false;
      const redExit = entry.tdd_red_exit;
      const greenExit = entry.tdd_green_exit;
      if (redExit == null || greenExit == null) return false;
      if (Number(redExit) === 0) return false;
      if (Number(greenExit) !== 0) return false;
      return true;
    });
  } catch {
    return false;
  }
}

function readContextFingerprintFromStatePublic() {
  const p = PATROL_STATE_PATH();
  if (!existsSync(p)) return null;
  const m = readFileSync(p, 'utf8').match(/Context fingerprint:\*\* `([a-f0-9]+)`/);
  return m ? m[1] : null;
}

export function isFoxLockActive(config) {
  if (configFlag(config, 'fox_lock', true)) return true;
  const p = GUTTER_PATH();
  if (!existsSync(p)) return false;
  try {
    const data = JSON.parse(readFileSync(p, 'utf8'));
    const total = Object.values(data.failures ?? {}).reduce((n, f) => n + (f.count ?? 0), 0);
    return total >= 2;
  } catch {
    return false;
  }
}

export function applyAutoGothamLiteTrack(status) {
  if (!status?.path || !status.text) return { applied: false };
  const track = status.text.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  if (track !== 'gotham') return { applied: false };
  if (
    !phaseIsDone(status.text, 'discovery') ||
    !phaseIsDone(status.text, 'prd') ||
    !phaseIsDone(status.text, 'architecture') ||
    phaseField(status.text, 'architecture', 'cave_inspection') !== 'pass'
  ) {
    return { applied: false };
  }
  const features = parseFeatures(status.text);
  const hint = suggestGothamLiteTrack(root, status.text, features.length);
  if (!hint.suggest || hint.track !== 'gotham-lite') return { applied: false };
  // Normalize newlines first — CRLF mid-replace was collapsing YAML lines on Windows
  let text = status.text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (/^\s+track:\s*\S+/m.test(text)) {
    text = text.replace(/^\s+track:\s*\S+/m, '  track: gotham-lite');
  } else {
    text = text.replace(/(^\s+project:\s*\n)/m, '$1  track: gotham-lite\n');
  }
  if (/^\s+complexity:\s*\S+/m.test(text)) {
    text = text.replace(/^\s+complexity:\s*\S+/m, '  complexity: lite');
  } else {
    text = text.replace(/(^\s+track:\s*gotham-lite\s*$)/m, '  track: gotham-lite\n  complexity: lite');
  }
  writeFileSync(status.path, text);
  return { applied: true, reasons: hint.reasons };
}

export function allFeaturesDemoApproved(statusText) {
  const features = parseFeatures(statusText);
  if (features.length === 0) return false;
  return features.every((f) => yamlBoolInFeature(statusText, f.id, 'demo_approved'));
}

export function stampContext7Resolved(packages = [], options = {}) {
  const libraryIds = (options.library_ids ?? options.libraryIds ?? [])
    .map((id) => String(id).trim())
    .filter(Boolean)
    .slice(0, 20);
  const queryHash = String(options.query_hash ?? options.queryHash ?? '').trim();
  if (!queryHash || libraryIds.length === 0) {
    return {
      ok: false,
      error: 'Context7 stamp requires query_hash and at least one library_id from MCP resolve-library-id + query-docs',
    };
  }
  const p = join(root, 'gothamFiles/.gate/verify-last.json');
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  withFileLock(p, () => {
    let data = { entries: [], context7: {} };
    if (existsSync(p)) {
      try {
        data = JSON.parse(readFileSync(p, 'utf8'));
      } catch {
        data = { entries: [], context7: {} };
      }
    }
    data.context7 = {
      at: new Date().toISOString(),
      packages: packages.slice(0, 20),
      library_ids: libraryIds,
      query_hash: queryHash,
      source: 'context7_mcp',
    };
    writeJsonAtomic(p, data);
  });
  return { ok: true, library_ids: libraryIds, query_hash: queryHash };
}

export function checkContext7Stamp() {
  const pkgPath = join(root, 'package.json');
  const stampPath = join(root, 'gothamFiles/.gate/verify-last.json');
  if (!existsSync(pkgPath)) return { ok: true };
  const pkgMtime = statSync(pkgPath).mtimeMs;
  if (!existsSync(stampPath)) {
    return { ok: false, message: 'package.json present but no Context7 stamp — query Context7 MCP before install' };
  }
  try {
    const data = JSON.parse(readFileSync(stampPath, 'utf8'));
    const ctx = data.context7 ?? {};
    const at = ctx.at;
    if (!at) return { ok: false, message: 'Context7 stamp missing after package change' };
    if (!ctx.query_hash || !Array.isArray(ctx.library_ids) || ctx.library_ids.length === 0) {
      return {
        ok: false,
        message: 'Context7 stamp incomplete — Fox --stamp-context7 needs --query-hash and --library-ids from MCP calls',
      };
    }
    if (new Date(at).getTime() < pkgMtime - 5000) {
      return { ok: false, message: 'Context7 stamp older than package.json — re-query Context7 MCP' };
    }
  } catch {
    return { ok: false, message: 'Context7 stamp unreadable' };
  }
  return { ok: true };
}

export function buildPreflight(phase, fid, projectSkillPath, subStep, track = 'gotham', opts = {}) {
  const fileCap = opts.fileCap ?? maxContextFiles(readAlfredConfig());
  const files = [];
  if (track === 'nano') {
    addUnique(files, 'project-status.yml');
    return files.slice(0, fileCap);
  }
  const statusTextForPf = readStatus()?.text ?? '';
  const projectType = yamlNestedVal(statusTextForPf, 'project', 'type') ?? '';
  const uiSurfaces = projectHasUiSurface(statusTextForPf);
  const sweep = readDesignSweep();

  if (designSweepActive(sweep)) {
    addUnique(files, DESIGN_SWEEP_REL);
    addUnique(files, 'project-status.yml');
    addUnique(files, 'gothamFiles/docs/DESIGN.md');
    addUnique(files, 'gothamFiles/docs/DESIGN_SYSTEM.md');
    addUnique(files, 'gothamFiles/docs/DESIGN-TOKENS.md');
    const capSweep = fileCap;
    return files.slice(0, capSweep);
  }

  const engPath = compileEngineeringGatesForPhase(phase, subStep === '—' ? null : subStep);
  if (engPath !== ENG_GATES_REL) addUnique(files, engPath);

  if (phase === 'feature_loop' && fid) {
    const mode = detectMode();
    const anchor = patrolSpecAnchor(fid, track, mode);
    if (existsSync(join(root, 'gothamFiles/.gate/STATE.md'))) {
      addUnique(files, 'gothamFiles/.gate/STATE.md');
    } else {
      addUnique(files, 'gothamFiles/.gate/session-digest.md');
    }
    if (existsSync(join(root, 'gothamFiles/docs/STANDARDS.md'))) {
      addUnique(files, 'gothamFiles/docs/STANDARDS.md');
    }
    if (anchor) addUnique(files, relPath(anchor));
    const oa = openapiPath(fid);
    const step = String(subStep ?? '');

    if (step === '0') {
      addUnique(files, 'gothamFiles/docs/DESIGN_SYSTEM.md');
      if (uiSurfaces || ['web-app', 'mobile', 'desktop'].includes(projectType)) {
        addUnique(files, 'gothamFiles/docs/DESIGN.md');
      }
    }
    if (step === '0.5') {
      const sp = spikePath(fid);
      if (sp) addUnique(files, relPath(sp));
    }
    if (['1', '2', '3', '4', '4.5', '5'].includes(step) && oa) addUnique(files, relPath(oa));
    if (step === '3.5') addUnique(files, 'gothamFiles/docs/OBSERVABILITY.md');
    if (step === '4' || step === '4.5' || step === '5') {
      addUnique(files, 'gothamFiles/docs/DESIGN_SYSTEM.md');
      if (uiSurfaces || ['web-app', 'mobile', 'desktop'].includes(projectType)) {
        addUnique(files, 'gothamFiles/docs/DESIGN.md');
      }
    }
    if (['4.5', '5'].includes(step)) addUnique(files, 'gothamFiles/docs/TRACEABILITY.md');
    if (step === '5.05' && stagingUatRequired(readAlfredConfig(), statusTextForPf)) {
      addUnique(files, PLAYBOOK_QA_REL);
    }
    if (i18nRequiredForProject(statusTextForPf)) addUnique(files, PLAYBOOK_I18N_REL);
    if (projectSkillPath) addUnique(files, projectSkillPath);
    addUnique(files, 'project-status.yml');
  } else {
    const map = {
      discovery: [
        'project-status.yml',
        'gothamFiles/docs/CONSTRAINTS.md',
        'gothamFiles/docs/NFR.md',
        '.cursor/skills/alfred/delivery-surfaces.md',
      ],
      prd: [
        'project-status.yml',
        'gothamFiles/docs/FEATURE_LIST.md',
        'gothamFiles/docs/NFR.md',
        '.cursor/skills/alfred/playbook-edge-cases.md',
        ...(() => {
          const depth = yamlNestedVal(statusTextForPf, 'design_system', 'motion_depth') ?? '';
          const motion = depth && depth !== 'none' ? [DESIGN_MOTION_REL] : [];
          const i18n = i18nRequiredForProject(statusTextForPf) ? [PLAYBOOK_I18N_REL] : [];
          return [...motion, ...i18n];
        })(),
      ],
      architecture: [
        'project-status.yml',
        'gothamFiles/docs/NFR.md',
        'gothamFiles/docs/CONSTRAINTS.md',
        '.cursor/skills/alfred/engineering-gates.md',
        ...(i18nRequiredForProject(statusTextForPf) ? [PLAYBOOK_I18N_REL] : []),
      ],
      design_system: [
        'gothamFiles/docs/CONSTRAINTS.md',
        'gothamFiles/docs/ARCHITECTURE.md',
        'gothamFiles/docs/DESIGN.md',
        ...(() => {
          const depth = yamlNestedVal(statusTextForPf, 'design_system', 'motion_depth') ?? '';
          return depth && depth !== 'none' ? [DESIGN_MOTION_REL] : [];
        })(),
        'project-status.yml',
      ],
      production_readiness: (() => {
        const devops = devOpsRequiredFromStatus(statusTextForPf);
        const base = [
          'project-status.yml',
          'gothamFiles/docs/NFR.md',
          '.cursor/skills/alfred/delivery-surfaces.md',
        ];
        if (devops) {
          base.push('gothamFiles/docs/CICD.md', 'gothamFiles/docs/OBSERVABILITY.md');
        } else {
          base.push('gothamFiles/docs/ARCHITECTURE.md');
        }
        return base;
      })(),
    };
    for (const p of map[phase] ?? ['project-status.yml']) addUnique(files, p);
    if (phase === 'architecture' && fid) {
      const prd = findPrdPath(fid);
      if (prd) addUnique(files, relPath(prd));
    }
    // Solstice report when present — fills the 5th LEAN slot after delivery-surfaces
    if (phase === 'production_readiness' && existsSync(join(root, 'gothamFiles/docs/PRODUCTION-READINESS.md'))) {
      addUnique(files, 'gothamFiles/docs/PRODUCTION-READINESS.md');
    }
  }

  if (detectMode() === 'RETROFIT') addUnique(files, 'gothamFiles/docs/PROJECT-CONTEXT.md');

  return files.slice(0, fileCap);
}

/** @deprecated use buildPreflight */
export function preflightFiles(phase, fid, projectSkillPath, subStep = null, track = 'gotham') {
  return buildPreflight(phase, fid, projectSkillPath, subStep, track);
}

function walkSource(dir, out, depth = 0) {
  if (depth > 10 || out.length > 250 || !existsSync(dir)) return;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (WALK_SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walkSource(p, out, depth + 1);
    else if (SOURCE_EXT.has(e.name.slice(e.name.lastIndexOf('.')))) out.push(p);
  }
}

export function collectSourceFiles() {
  const out = [];
  for (const d of SOURCE_ROOT_DIRS) {
    walkSource(join(root, d), out);
  }
  if (out.length === 0 && hasSourceScaffold()) {
    walkSource(root, out, 0);
  }
  return out;
}

function walkSourceCount(dir, out, depth = 0, max = 5000) {
  if (depth > 12 || out.length >= max || !existsSync(dir)) return;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (WALK_SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walkSourceCount(p, out, depth + 1, max);
    else if (SOURCE_EXT.has(e.name.slice(e.name.lastIndexOf('.')))) out.push(p);
  }
}

/** Full estate file count (excludes vendor/gothamFiles) — orient + environment heuristics. */
export function countEstateSourceFilesFull(max = 5000) {
  const out = [];
  for (const d of SOURCE_ROOT_DIRS) {
    walkSourceCount(join(root, d), out, 0, max);
    if (out.length >= max) return out.length;
  }
  if (out.length === 0 && hasSourceScaffold()) {
    walkSourceCount(root, out, 0, max);
  }
  return out.length;
}

export function estateSizeBucket(fileCount) {
  if (fileCount < 50) return 'small';
  if (fileCount < 200) return 'medium';
  return 'large';
}

export function setAlfredConfigKey(key, value) {
  setConfigKeyInLayer('alfred.toml', key, value);
}

/** Config layers low → high priority (`readAlfredConfig` merge order). */
export const ALFRED_CONFIG_LAYER_PATHS = [
  'gothamFiles/.alfred/custom.toml',
  'alfred.toml',
  'gothamFiles/.alfred/custom.user.toml',
];

function ramSafeBackupPath() {
  return join(root, 'gothamFiles/.alfred/ram-safe-backup.json');
}

function readConfigLayerKeys(relPath) {
  const p = join(root, relPath);
  if (!existsSync(p)) return null;
  return parseAlfredTomlText(readFileSync(p, 'utf8'));
}

/** Upsert one key in any Alfred config layer (TOML). */
export function setConfigKeyInLayer(relPath, key, value) {
  const destPath = join(root, relPath);
  mkdirSync(dirname(destPath), { recursive: true });
  const rendered =
    typeof value === 'boolean' ? (value ? 'true' : 'false') : typeof value === 'number' ? String(value) : `"${value}"`;
  const line = `${key} = ${rendered}`;
  let text = existsSync(destPath) ? readFileSync(destPath, 'utf8') : '';
  const re = new RegExp(`^\\s*${key}\\s*=.*$`, 'm');
  text = re.test(text) ? text.replace(re, line) : `${text.trimEnd()}${text.trim() ? '\n' : ''}${line}\n`;
  writeFileSync(destPath, text);
}

/** Clear stale orient cache (upgrade deploy or RAM-safe apply). */
export function invalidateOrientationCache(reason = 'upgrade') {
  const gateDir = join(root, 'gothamFiles/.gate');
  mkdirSync(gateDir, { recursive: true });
  let cleared = 0;
  for (const name of ['orientation.json', 'orientation-detail.json']) {
    const p = join(gateDir, name);
    if (!existsSync(p)) continue;
    rmSync(p, { force: true });
    cleared += 1;
  }
  return {
    action: cleared ? 'cleared' : 'absent',
    count: cleared,
    reason,
  };
}

/** RAM-safe scheduler keys — quality gates (coverage/smoke/converge/fox_lock) are never changed. */
export const RAM_SAFE_PROFILE = {
  laptop_mode: true,
  max_parallel_tasks: 1,
  wave_executor: false,
  wave_auto_dispatch: false,
  auto_robin: false,
  kickoff_research: false,
  superpowers_bundle: false,
  headless_patrol: false,
};

export const RAM_SAFE_QUALITY_UNTOUCHED = [
  'coverage_required',
  'smoke_required',
  'converge_required',
  'fox_lock',
  'ac_test_check_required',
  'contract_check_required',
];

/** What RAM-safe does not cover — operator runbook hints. */
export const RAM_SAFE_SCOPE_LIMITS = [
  'Scheduler fan-out only (max_parallel_tasks, Wave/Robin, headless patrol).',
  'Does not lower coverage/smoke/converge/fox_lock keys in alfred.toml.',
  'Does not cap context tokens, CBM full index, graph node budgets, or Impeccable bundle load.',
  'laptop_mode may relax scaffold-phase gates via applyLaptopModePreset; demo sub-steps stay gated.',
];

function ramSafeWant(value) {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

/** Layer files that define RAM-safe keys with values that differ from the profile. */
export function findRamSafeLayerOverrides() {
  const overrides = [];
  for (const relPath of ALFRED_CONFIG_LAYER_PATHS) {
    const keys = readConfigLayerKeys(relPath);
    if (!keys) continue;
    for (const [key, want] of Object.entries(RAM_SAFE_PROFILE)) {
      const wantStr = ramSafeWant(want);
      const raw = keys[key];
      if (raw === undefined || raw === '') continue;
      if (String(raw) !== wantStr) {
        overrides.push({ file: relPath, key, from: String(raw), to: wantStr });
      }
    }
  }
  return overrides;
}

/** Snapshot scheduler keys present in any config layer (for --ram-safe-restore). */
export function snapshotRamSafeLayers() {
  const layers = {};
  for (const relPath of ALFRED_CONFIG_LAYER_PATHS) {
    const keys = readConfigLayerKeys(relPath);
    if (!keys) continue;
    const picked = {};
    for (const key of Object.keys(RAM_SAFE_PROFILE)) {
      if (keys[key] !== undefined && keys[key] !== '') picked[key] = keys[key];
    }
    if (Object.keys(picked).length) layers[relPath] = picked;
  }
  return { at: new Date().toISOString(), layers };
}

export function saveRamSafeBackup(snapshot) {
  const dir = join(root, 'gothamFiles/.alfred');
  mkdirSync(dir, { recursive: true });
  const path = ramSafeBackupPath();
  let history = [];
  if (existsSync(path)) {
    try {
      const prev = JSON.parse(readFileSync(path, 'utf8'));
      history = Array.isArray(prev.history) ? prev.history : prev.latest ? [prev.latest] : [];
    } catch {
      history = [];
    }
  }
  history = [snapshot, ...history].slice(0, 5);
  writeFileSync(path, `${JSON.stringify({ latest: snapshot, history }, null, 2)}\n`);
  return path;
}

function coerceRestoredConfigValue(key, value) {
  const profile = RAM_SAFE_PROFILE[key];
  if (profile === undefined) return value;
  if (typeof profile === 'boolean') {
    const s = String(value).toLowerCase();
    return s === 'true' || s === '1' || s === 'yes';
  }
  if (typeof profile === 'number') {
    const n = parseInt(String(value), 10);
    return Number.isFinite(n) ? n : profile;
  }
  return value;
}

/** Restore scheduler keys from the latest RAM-safe backup. */
export function restoreRamSafeConfig() {
  const path = ramSafeBackupPath();
  if (!existsSync(path)) {
    return { ok: false, error: 'no_ram_safe_backup', message: 'No RAM-safe backup — nothing to restore' };
  }
  let backup;
  try {
    backup = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return { ok: false, error: 'corrupt_backup', message: 'RAM-safe backup unreadable' };
  }
  const snapshot = backup.latest ?? backup.history?.[0];
  if (!snapshot?.layers || !Object.keys(snapshot.layers).length) {
    return { ok: false, error: 'empty_backup', message: 'RAM-safe backup has no layer snapshot' };
  }
  const restored = [];
  for (const [relPath, keys] of Object.entries(snapshot.layers)) {
    for (const [key, value] of Object.entries(keys)) {
      const before = readConfigLayerKeys(relPath)?.[key];
      const coerced = coerceRestoredConfigValue(key, value);
      setConfigKeyInLayer(relPath, key, coerced);
      restored.push({
        file: relPath,
        key,
        from: before === undefined || before === '' ? '(unset)' : String(before),
        to: String(value),
      });
    }
  }
  const orient = invalidateOrientationCache('ram_safe_restore');
  const after = inspectRamSafeConfig();
  return { ok: true, restored, after, backup_at: snapshot.at, orient };
}

/** Inspect merged config for hanging-risk fan-out. Missing keys follow RAM-safe code defaults. */
export function inspectRamSafeConfig(config = readAlfredConfig()) {
  const issues = [];
  const current = {};
  for (const key of Object.keys(RAM_SAFE_PROFILE)) {
    current[key] = config?.[key] === undefined || config?.[key] === '' ? '(unset)' : String(config[key]);
  }
  const max = maxParallelTasks(config);
  if (max !== 1) {
    issues.push(
      max === 0
        ? 'max_parallel_tasks=0 — unlimited Wave/Robin Task fan-out'
        : `max_parallel_tasks=${max} — parallel Task fan-out`
    );
  }
  if (configFlag(config, 'wave_auto_dispatch', false) && max !== 1) {
    issues.push('wave_auto_dispatch=true with parallel Tasks enabled');
  }
  if (configFlag(config, 'auto_robin', false) && max !== 1) {
    issues.push('auto_robin=true with parallel Tasks enabled');
  }
  if (configFlag(config, 'wave_executor', false) && max !== 1) {
    issues.push('wave_executor=true with parallel fan-out');
  }
  if (configFlag(config, 'headless_patrol', false)) {
    issues.push('headless_patrol=true — overnight executor can stack agents');
  }
  const override_sources = findRamSafeLayerOverrides();
  return {
    ok: issues.length === 0,
    hanging_risk: issues.length > 0,
    issues,
    current,
    override_sources,
    recommended: Object.fromEntries(
      Object.entries(RAM_SAFE_PROFILE).map(([key, value]) => [key, ramSafeWant(value)])
    ),
    quality_untouched: RAM_SAFE_QUALITY_UNTOUCHED,
    scope_limits: RAM_SAFE_SCOPE_LIMITS,
    apply: 'node scripts/alfred-fox.mjs --ram-safe',
    restore: 'node scripts/alfred-fox.mjs --ram-safe-restore',
    bruce: 'Say “system is hanging” / “apply RAM-safe config” — quality gates stay on',
  };
}

/** Upgrade install audit — surfaces dangerous alfred.toml scheduler defaults (does not auto-fix). */
export function inspectUpgradeAudit(config = readAlfredConfig()) {
  const ram = inspectRamSafeConfig(config);
  return {
    ok: ram.ok,
    hanging_risk: ram.hanging_risk,
    issues: ram.issues,
    current: ram.current,
    recommended: ram.recommended,
    apply: ram.apply,
    bruce: ram.bruce,
    checks: ['ram_scheduler'],
  };
}

/** Pin RAM-safe scheduler keys in every config layer that overrides them. Does not weaken coverage/smoke/converge. */
export function applyRamSafeConfig() {
  const before = inspectRamSafeConfig();
  const layerOverrides = findRamSafeLayerOverrides();
  const snapshot = snapshotRamSafeLayers();
  if (Object.keys(snapshot.layers).length) saveRamSafeBackup(snapshot);

  const changed = [];
  const changedSet = new Set();
  const recordChange = (file, key, from, to) => {
    const id = `${file}:${key}`;
    if (changedSet.has(id)) return;
    changedSet.add(id);
    changed.push({ file, key, from, to });
  };

  for (const fix of layerOverrides) {
    setConfigKeyInLayer(fix.file, fix.key, RAM_SAFE_PROFILE[fix.key]);
    recordChange(fix.file, fix.key, fix.from, fix.to);
  }

  for (const [key, value] of Object.entries(RAM_SAFE_PROFILE)) {
    const want = ramSafeWant(value);
    const alfredKeys = readConfigLayerKeys('alfred.toml') ?? {};
    const from = alfredKeys[key] === undefined || alfredKeys[key] === '' ? '(unset)' : String(alfredKeys[key]);
    if (String(alfredKeys[key] ?? '') !== want) {
      setConfigKeyInLayer('alfred.toml', key, value);
      recordChange('alfred.toml', key, from, want);
    }
  }

  const destPath = join(root, 'alfred.toml');
  if (existsSync(destPath)) {
    const text = readFileSync(destPath, 'utf8');
    if (!/RAM-safe profile applied by Fox --ram-safe/.test(text)) {
      writeFileSync(
        destPath,
        `${text.trimEnd()}\n\n# RAM-safe profile applied by Fox --ram-safe (explicit gate keys unchanged; see scope_limits in Fox --ram-safe --check)\n`
      );
    }
  }

  const after = inspectRamSafeConfig();
  const orient = invalidateOrientationCache(after.ok ? 'ram_safe' : 'ram_safe_partial');
  const blocking_files = after.ok ? [] : [...new Set(findRamSafeLayerOverrides().map((o) => o.file))];
  return {
    ok: after.ok,
    applied: true,
    changed,
    before,
    after,
    orient,
    blocking_files,
    override_sources: layerOverrides,
    quality_untouched: RAM_SAFE_QUALITY_UNTOUCHED,
    scope_limits: RAM_SAFE_SCOPE_LIMITS,
    restore: 'node scripts/alfred-fox.mjs --ram-safe-restore',
  };
}

export function parseOpenApiPaths(yamlPath) {
  if (!yamlPath || !existsSync(yamlPath)) return [];
  return parseOpenApiPathsFromText(readFileSync(yamlPath, 'utf8'));
}

export function parseOpenApiPathsFromText(text) {
  const fromDoc = parseOpenApiPathsFromDocument(text);
  if (Array.isArray(fromDoc) && fromDoc.length) return fromDoc;
  const paths = [];
  for (const m of String(text ?? '').matchAll(/^  (\/[^\s:#]+):\s*$/gm)) paths.push(m[1]);
  return fromDoc?.length === 0 && paths.length === 0 ? [] : paths.length ? paths : fromDoc ?? [];
}

/** Explicit AC ↔ route contract — prefer over keyword heuristic (engineering-gates §14). */
export function parseOpenApiAcIds(yamlPath) {
  const map = new Map();
  if (!yamlPath || !existsSync(yamlPath)) return map;
  const lines = readFileSync(yamlPath, 'utf8').split('\n');
  let currentPath = null;
  for (const line of lines) {
    const pathM = line.match(/^  (\/[^\s:]+):\s*$/);
    if (pathM) currentPath = pathM[1];
    const acM = line.match(/x-ac-ids:\s*\[([^\]]+)\]/);
    if (acM && currentPath) {
      for (const raw of acM[1].split(',')) {
        const id = raw.replace(/['"\s]/g, '');
        if (id) map.set(id.replace(/^AC-/i, ''), currentPath);
      }
    }
  }
  return map;
}

/** Paths with no x-ac-ids on any operation under that path block. */
export function openApiPathsMissingAcIds(yamlPath) {
  if (!yamlPath || !existsSync(yamlPath)) return [];
  const lines = readFileSync(yamlPath, 'utf8').split('\n');
  const missing = [];
  let currentPath = null;
  let hasAcIds = false;
  const flush = () => {
    if (currentPath && !hasAcIds) missing.push(currentPath);
  };
  for (const line of lines) {
    const pathM = line.match(/^  (\/[^\s:]+):\s*$/);
    if (pathM) {
      flush();
      currentPath = pathM[1];
      hasAcIds = false;
      continue;
    }
    if (/x-ac-ids:\s*\[/.test(line)) hasAcIds = true;
  }
  flush();
  return missing;
}

function extractRoutesFromContent(content) {
  const routes = [];
  for (const m of content.matchAll(/\.(get|post|put|patch|delete|all)\s*\(\s*['"`]([^'"`]+)['"`]/g)) {
    routes.push(m[2]);
  }
  for (const m of content.matchAll(/@(Get|Post|Put|Patch|Delete)\s*\(\s*['"`]([^'"`]+)['"`]/g)) {
    routes.push(m[2]);
  }
  return routes;
}

/** Reverse scope drift — code routes not declared in OpenAPI for this feature. */
export function detectScopeDrift(fid) {
  const oa = openapiPath(fid);
  if (!oa) return { ok: true, unplanned: [] };
  const plannedPaths = parseOpenApiPaths(oa);
  if (plannedPaths.length === 0) return { ok: true, unplanned: [] };
  const n = featureNum(fid);
  const lower = fid.toLowerCase();
  const testFiles = new Set(findTestFilesForFeature(fid));
  const sources = collectSourceFiles().filter((f) => {
    if (testFiles.has(f)) return true;
    const r = relPath(f).toLowerCase();
    return r.includes(lower) || r.includes(`f${n}`) || r.includes(`feature-${n}`);
  });
  const unplanned = [];
  const skipRoutes = new Set(['/health', '/healthz', '/ready', '/metrics']);
  for (const file of sources) {
    let content;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const route of extractRoutesFromContent(content)) {
      if (skipRoutes.has(route)) continue;
      const matched = plannedPaths.some((p) => {
        const express = p.replace(/\{(\w+)\}/g, ':$1');
        return route === p || route === express || route.includes(p) || p.includes(route);
      });
      if (!matched) unplanned.push({ file: relPath(file), route });
    }
  }
  const deduped = [...new Map(unplanned.map((u) => [`${u.file}:${u.route}`, u])).values()];
  return { ok: deduped.length === 0, unplanned: deduped };
}

/** Cross-PRD duplicate routes — engineering-gates §8. */
export function scanPrdConflicts() {
  const oaDir = join(root, 'gothamFiles/openapi');
  if (!existsSync(oaDir)) return [];
  const routeMap = new Map();
  const conflicts = [];
  for (const fname of readdirSync(oaDir).filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'))) {
    const m = fname.match(/f(\d+)/i);
    const fid = m ? `F${m[1]}` : fname;
    for (const path of parseOpenApiPaths(join(oaDir, fname))) {
      if (!routeMap.has(path)) routeMap.set(path, []);
      routeMap.get(path).push(fid);
    }
  }
  for (const [route, fids] of routeMap) {
    const unique = [...new Set(fids)];
    if (unique.length > 1) conflicts.push({ route, features: unique, severity: 'HIGH' });
  }
  return conflicts;
}

/** OpenAPI breaking changes vs git HEAD — engineering-gates §10. */
export function detectOpenApiBreakingChanges(fid) {
  const oa = openapiPath(fid);
  if (!oa) return { ok: true, breaking: [] };
  const rel = relPath(oa);
  const r = spawnSync('git', ['show', `HEAD:${rel}`], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) return { ok: true, breaking: [] };
  const oldPaths = parseOpenApiPathsFromText(r.stdout);
  const newPaths = parseOpenApiPaths(oa);
  const breaking = [];
  for (const p of oldPaths) {
    if (!newPaths.includes(p)) breaking.push({ type: 'removed_endpoint', path: p });
  }
  return { ok: breaking.length === 0, breaking };
}

/** Project uses a persistent database (not cli/library-only). */
export function projectHasDatabase(statusText = '') {
  const constraints = readGothamDoc('CONSTRAINTS.md') ?? '';
  const corpus = `${statusText}\n${constraints}`.toLowerCase();
  if (/\b(no database|no db|database:\s*none|db:\s*none)\b/i.test(corpus)) return false;
  if (/\b(drizzle|prisma|postgres|postgresql|sqlite|mysql|mongodb|typeorm|sqlalchemy|supabase|neon)\b/i.test(corpus)) {
    return true;
  }
  const db = statusText.match(/^\s+database:\s*"?([^"\n#]*)/m)?.[1]?.trim();
  return Boolean(db && db !== '""' && db.toLowerCase() !== 'none');
}

function databaseDocPath(statusText = '') {
  const dbPath = join(root, 'gothamFiles/docs/DATABASE.md');
  if (existsSync(dbPath)) return dbPath;
  const tier = readTeamState(statusText).ceremony_tier ?? 'standard';
  if (tier === 'lite') {
    const arch = join(root, 'gothamFiles/docs/ARCHITECTURE.md');
    if (existsSync(arch)) return arch;
  }
  return dbPath;
}

/** Heuristic: DATABASE.md index rows vs CREATE INDEX in migrations — CONCERNS only. */
export function scanDatabaseIndexDrift() {
  const dbPath = join(root, 'gothamFiles/docs/DATABASE.md');
  if (!existsSync(dbPath)) return { ok: true, items: [] };
  const text = readFileSync(dbPath, 'utf8');
  const indexSection = text.split(/##?\s*Index/i)[1]?.split(/^##\s/m)[0] ?? '';
  const columns = [];
  for (const line of indexSection.split('\n')) {
    if (!line.includes('|') || /Entity|---/.test(line)) continue;
    const parts = line.split('|').map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) columns.push(parts[1].replace(/[()]/g, '').toLowerCase());
  }
  if (columns.length === 0) return { ok: true, items: [] };

  let migrationBlob = '';
  const MIGRATION_BLOB_MAX = 2 * 1024 * 1024;
  for (const dir of ['migrations', 'db/migrations', 'prisma/migrations', 'supabase/migrations']) {
    const base = join(root, dir);
    if (!existsSync(base)) continue;
    const stack = [base];
    while (stack.length && migrationBlob.length < MIGRATION_BLOB_MAX) {
      const d = stack.pop();
      let entries;
      try {
        entries = readdirSync(d, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const e of entries) {
        if (e.name === 'node_modules' || e.name === '.git') continue;
        const p = join(d, e.name);
        if (e.isDirectory()) stack.push(p);
        else if (/\.(sql|js|ts)$/i.test(e.name)) {
          try {
            const chunk = readFileSync(p, 'utf8').toLowerCase();
            migrationBlob += chunk.slice(0, Math.max(0, MIGRATION_BLOB_MAX - migrationBlob.length));
          } catch {
            /* skip */
          }
        }
      }
    }
  }
  const items = [];
  for (const col of columns) {
    const tokens = col.split(/,\s*/).filter(Boolean);
    const found = tokens.some((t) => migrationBlob.includes(t) && /index|unique/.test(migrationBlob));
    if (!found && migrationBlob.length > 0) {
      items.push({ level: 'concern', message: `Index table column "${col}" not found in migration files — verify CREATE INDEX` });
    }
  }
  return { ok: items.length === 0, items };
}

/** Multi-tenant + data doc heuristics — engineering-gates §8.4 / §9.1 */
export function runDataHeuristics(statusText = '') {
  const items = [];
  const multiTenant =
    /\bmulti_tenant:\s*true\b/i.test(statusText) ||
    /\b(row-level security|multi-tenant|multitenant)\b/i.test(readGothamDoc('SECURITY.md') ?? '');
  if (!multiTenant) return { verdict: 'SKIP', items, scope: 'data' };

  const docPath = databaseDocPath(statusText);
  if (existsSync(docPath)) {
    const text = readFileSync(docPath, 'utf8');
    if (!/\btenant_id\b/i.test(text)) {
      items.push({
        level: 'fail',
        message: 'multi_tenant enabled but database doc lacks tenant_id on tenant-owned tables',
      });
    }
  }

  const sources = collectSourceFiles().filter((f) => !/\.(test|spec)\./i.test(f));
  for (const file of sources.slice(0, 120)) {
    let content;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    if (!/\.(findMany|findFirst|select|query|from)\(/i.test(content)) continue;
    if (!/(users|orders|posts|tenants|accounts|workspaces)/i.test(content)) continue;
    if (/\btenant_id\b/i.test(content)) continue;
    if (/\/health|healthz/i.test(content)) continue;
    items.push({
      level: 'concern',
      message: `Possible missing tenant filter in ${relPath(file)} — review queries on tenant-owned data`,
    });
    break;
  }

  const fails = items.filter((i) => i.level === 'fail').length;
  const concerns = items.filter((i) => i.level === 'concern').length;
  return {
    verdict: fails > 0 ? 'FAIL' : concerns > 0 ? 'CONCERNS' : 'PASS',
    items,
    scope: 'data',
  };
}

/** Dangerous migration patterns — engineering-gates §9. */
export function scanMigrationSafety() {
  const hits = [];
  const dirs = ['migrations', 'db/migrations', 'prisma/migrations', 'supabase/migrations'];
  const patterns = [
    { re: /DROP\s+TABLE/i, msg: 'DROP TABLE — irreversible' },
    { re: /ADD\s+COLUMN[^;]+NOT\s+NULL(?![^;]*DEFAULT)/i, msg: 'NOT NULL without DEFAULT' },
    { re: /DROP\s+COLUMN/i, msg: 'DROP COLUMN — data loss risk' },
    { re: /RENAME\s+TABLE/i, msg: 'RENAME TABLE — verify ORM mappings and DATABASE.md' },
  ];
  for (const dir of dirs) {
    const base = join(root, dir);
    if (!existsSync(base)) continue;
    const stack = [base];
    while (stack.length) {
      const d = stack.pop();
      let entries;
      try {
        entries = readdirSync(d, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const e of entries) {
        const p = join(d, e.name);
        if (e.isDirectory()) stack.push(p);
        else if (/\.(sql|js|ts)$/i.test(e.name)) {
          let content;
          try {
            content = readFileSync(p, 'utf8');
          } catch {
            continue;
          }
          for (const { re, msg } of patterns) {
            if (re.test(content)) hits.push({ file: relPath(p), msg });
          }
        }
      }
    }
  }
  return hits;
}

/** Source files scoped to a feature id (routes, handlers, UI for FN). */
export function featureSourceFiles(fid) {
  const n = featureNum(fid);
  const lower = fid.toLowerCase();
  const testFiles = new Set(findTestFilesForFeature(fid));
  return collectSourceFiles().filter((f) => {
    if (testFiles.has(f) || /\.(test|spec)\./i.test(f)) return false;
    const r = relPath(f).toLowerCase();
    return r.includes(lower) || r.includes(`f${n}`) || r.includes(`feature-${n}`);
  });
}

/** Migration review required when feature declares migration_added or names a migration file. */
export function featureMigrationReviewRequired(fid, statusText = '') {
  if (yamlBoolInFeature(statusText, fid, 'migration_added')) return true;
  const n = featureNum(fid);
  const nameRe = new RegExp(`(?:^|[/_-])(?:f${n}|${fid.toLowerCase()})[-_.]`, 'i');
  const dirs = ['migrations', 'db/migrations', 'prisma/migrations', 'supabase/migrations'];
  for (const dir of dirs) {
    const base = join(root, dir);
    if (!existsSync(base)) continue;
    const stack = [base];
    while (stack.length) {
      const d = stack.pop();
      let entries;
      try {
        entries = readdirSync(d, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const e of entries) {
        const p = join(d, e.name);
        if (e.isDirectory()) stack.push(p);
        else if (/\.(sql|js|ts)$/i.test(e.name) && nameRe.test(p.replace(/\\/g, '/'))) return true;
      }
    }
  }
  return false;
}

/** Hot-path query heuristics — engineering-gates §9.1. */
export function scanQueryReviewHeuristics(fid, statusText = '') {
  const items = [];
  let sources = featureSourceFiles(fid);
  if (sources.length === 0) {
    sources = collectSourceFiles().filter((f) => !/\.(test|spec)\./i.test(f)).slice(0, 80);
  }
  const multiTenant =
    /\bmulti_tenant:\s*true\b/i.test(statusText) ||
    /\b(row-level security|multi-tenant|multitenant)\b/i.test(readGothamDoc('SECURITY.md') ?? '');

  for (const file of sources) {
    let content;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const rel = relPath(file);
    if (/SELECT\s+\*/i.test(content) && /\.(query|execute|raw|sql|from)\(/i.test(content)) {
      items.push({ level: 'fail', message: `SELECT * on hot path in ${rel}` });
    }
    if (/\.findMany\s*\(\s*\{[^}]*\}\s*\)/i.test(content) && !/\b(take|limit|first)\b/i.test(content)) {
      items.push({ level: 'concern', message: `findMany without take/limit in ${rel}` });
    }
    if (/for\s*\([^)]+\)\s*\{[\s\S]{0,400}?await[\s\S]{0,400}?(findFirst|findMany|query|execute)/i.test(content)) {
      items.push({ level: 'concern', message: `Possible N+1 (await in loop) in ${rel}` });
    }
    if (multiTenant && /\.(findMany|findFirst|select|query|from)\(/i.test(content) && !/\btenant_id\b/i.test(content)) {
      if (/(users|orders|posts|accounts|workspaces|tenants)/i.test(content) && !/\/health|healthz/i.test(content)) {
        items.push({
          level: 'fail',
          message: `multi_tenant enabled but ${rel} may query tenant-owned data without tenant_id filter`,
        });
      }
    }
  }
  const fails = items.filter((i) => i.level === 'fail').length;
  return {
    ok: fails === 0,
    items,
    verdict: fails > 0 ? 'FAIL' : items.length ? 'CONCERNS' : 'PASS',
  };
}

/** External API resilience — engineering-gates §12. */
export function scanExternalApiResilience(fid, statusText = '') {
  const prd = findPrdPath(fid);
  const prdText = prd && existsSync(prd) ? readFileSync(prd, 'utf8') : '';
  const arch = readGothamDoc('ARCHITECTURE.md') ?? '';
  const corpus = `${prdText}\n${arch}`.toLowerCase();
  const mentionsExternal =
    /\b(external api|third[- ]party|oauth|stripe|sendgrid|twilio|openai|payment gateway|webhook outbound)\b/i.test(
      corpus
    );
  if (!mentionsExternal) {
    return { ok: true, items: [], verdict: 'SKIP', skipped: true };
  }

  const items = [];
  const sources = featureSourceFiles(fid);
  const httpRe = /\b(fetch\s*\(|axios\.(get|post|put|patch|delete)|got\s*\(|http\.request\s*\()/i;
  for (const file of sources) {
    let content;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    if (!httpRe.test(content)) continue;
    const rel = relPath(file);
    const hasTimeout =
      /AbortSignal\.timeout|signal:\s*AbortSignal|timeout:\s*\d+|axios\.create\s*\(\s*\{[^}]*timeout/i.test(
        content
      );
    if (!hasTimeout) {
      items.push({ level: 'fail', message: `External HTTP call without explicit timeout in ${rel}` });
    }
    if (!/try\s*\{[\s\S]*?(fetch|axios)|\.catch\s*\(/i.test(content)) {
      items.push({ level: 'concern', message: `External call may lack error boundary in ${rel}` });
    }
  }
  const fails = items.filter((i) => i.level === 'fail').length;
  return {
    ok: fails === 0,
    items,
    verdict: fails > 0 ? 'FAIL' : items.length ? 'CONCERNS' : 'PASS',
    skipped: false,
  };
}

/**
 * Development completion gate — backend sub-step 3 → demo.
 * Enforces TDD evidence, migration safety, query review, external API resilience.
 */
export function runDevelopmentCompletionGate(fid, statusText, config = readAlfredConfig()) {
  const items = [];
  const push = (level, message) => items.push({ level, message });
  const track = statusText.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  if (track === 'bat-signal' || !fid || !isValidFeatureId(fid)) {
    return { ...finalizeGateItems(items, 'development', fid), ok: true, skipped: true };
  }
  if (!yamlBoolInFeature(statusText, fid, 'backend')) {
    return { ...finalizeGateItems(items, 'development', fid), ok: true, skipped: true };
  }

  if (
    configFlag(config, 'superpowers_strict', track === 'gotham' || track === 'oracle') &&
    !hasFreshTddEvidence(fid)
  ) {
    push(
      'fail',
      `${fid}: backend requires TDD red-green evidence (Fox --verify-evidence --tdd --tdd-red-exit N --tdd-green-exit 0)`
    );
  }

  if (configFlag(config, 'migration_review_required', track !== 'bat-signal')) {
    if (featureMigrationReviewRequired(fid, statusText)) {
      if (!yamlBoolInFeature(statusText, fid, 'migration_reviewed')) {
        push(
          'fail',
          `${fid}: migration_reviewed required — review migration safety before backend: true (engineering-gates §9)`
        );
      }
      const hits = scanMigrationSafety();
      const hard = hits.filter((h) => /DROP TABLE|NOT NULL without DEFAULT/i.test(h.msg));
      const riskAccepted = /migration_risk_accepted:\s*true/i.test(featureBlock(statusText, fid));
      if (hard.length > 0 && !riskAccepted) {
        push('fail', `${fid}: dangerous migration — ${hard[0].msg} in ${hard[0].file}`);
      }
    }
  }

  if (configFlag(config, 'query_review_required', track !== 'bat-signal') && projectHasDatabase(statusText)) {
    if (!yamlBoolInFeature(statusText, fid, 'query_review')) {
      push(
        'fail',
        `${fid}: query_review required when backend + database — run query review at sub-step 3 (engineering-gates §9.1)`
      );
    } else {
      const qr = scanQueryReviewHeuristics(fid, statusText);
      for (const issue of qr.items.filter((i) => i.level === 'fail')) {
        push('fail', `${fid}: query review — ${issue.message}`);
      }
      for (const issue of qr.items.filter((i) => i.level === 'concern').slice(0, 2)) {
        push('concern', `${fid}: query review — ${issue.message}`);
      }
    }
  }

  if (configFlag(config, 'external_api_resilience_required', false)) {
    const ext = scanExternalApiResilience(fid, statusText);
    if (!ext.skipped) {
      for (const issue of ext.items.filter((i) => i.level === 'fail')) {
        push('fail', `${fid}: external API — ${issue.message}`);
      }
      for (const issue of ext.items.filter((i) => i.level === 'concern').slice(0, 2)) {
        push('concern', `${fid}: external API — ${issue.message}`);
      }
    }
  }

  const result = finalizeGateItems(items, 'development', fid);
  result.ok = result.verdict === 'PASS';
  return result;
}

function routePathReferenced(apiPath, content) {
  if (content.includes(apiPath)) return true;
  const express = apiPath.replace(/\{(\w+)\}/g, ':$1');
  if (express !== apiPath && content.includes(express)) return true;
  const segments = apiPath.split('/').filter((s) => s && !s.startsWith('{'));
  if (segments.length >= 2 && segments.every((s) => content.includes(s))) return true;
  return false;
}

export function verifyOpenApiRoutes(fid) {
  const oa = openapiPath(fid);
  if (!oa) return { ok: false, missing: ['openapi file'], paths: [] };
  const paths = parseOpenApiPaths(oa);
  if (paths.length === 0) return { ok: true, missing: [], paths: [] };
  const sources = collectSourceFiles();
  const found = new Set();
  for (const file of sources) {
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const p of paths) {
      if (!found.has(p) && routePathReferenced(p, text)) found.add(p);
    }
    if (found.size === paths.length) break;
  }
  const missing = paths.filter((p) => !found.has(p));
  return { ok: missing.length === 0, missing, paths };
}

/**
 * Bound secondary context (skills + playbook) — separate from files[] MAX_PREFLIGHT.
 * Emits skill_slices when a skill exceeds remaining budget.
 */
export function buildSecondaryContextBudget(skills = [], playbook = null, budgetBytes = MAX_SECONDARY_BYTES) {
  const entries = [];
  if (playbook) entries.push({ kind: 'playbook', path: playbook });
  for (const s of skills) {
    if (s) entries.push({ kind: 'skill', path: s });
  }
  let used = 0;
  const keptSkills = [];
  const skill_slices = [];
  const warnings = [];
  for (const entry of entries) {
    const abs = isAbsolute(entry.path) ? entry.path : join(root, entry.path);
    let size = 0;
    let text = '';
    if (existsSync(abs)) {
      try {
        text = readFileSync(abs, 'utf8');
        size = Buffer.byteLength(text, 'utf8');
      } catch {
        size = 0;
      }
    }
    if (entry.kind === 'playbook') {
      used += Math.min(size, budgetBytes);
      if (size > budgetBytes) {
        warnings.push(`playbook ${entry.path} exceeds secondary budget — prefer shard sections`);
      }
      continue;
    }
    if (size === 0) {
      warnings.push(`skill ${entry.path} missing — skipped from preflight`);
      continue;
    }
    const remaining = Math.max(0, budgetBytes - used);
    if (size <= remaining) {
      keptSkills.push(entry.path);
      used += size;
    } else {
      const maxChars = Math.min(2000, Math.max(400, remaining));
      const name = basename(entry.path);
      skill_slices.push({
        path: entry.path,
        sections: ['# ', '## Hard', '## Anti', '## Gate', '## Receipt'],
        max_chars: maxChars,
        distilled_hint: name,
      });
      used += maxChars;
      warnings.push(`skill ${entry.path} sliced to ${maxChars} chars (secondary budget)`);
    }
  }
  return {
    secondary_budget_bytes: budgetBytes,
    secondary_bytes: used,
    secondary_over_budget: used > budgetBytes,
    skills: keptSkills,
    skill_slices,
    warnings: warnings.slice(0, 6),
  };
}

export function writePreflight(payload) {
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  writeJsonAtomic(join(dir, 'preflight.json'), payload);
}

export function parseInterview(statusText) {
  const block = statusText.match(/^interview:\s*\n([\s\S]*?)(?=^[a-z_]+:\s*$|^[a-z_]+:\s*[^\s]|$)/m)?.[1] ?? '';
  const active = /^\s+active:\s*true/m.test(block);
  if (!active) return null;
  const type = block.match(/^\s+type:\s*["']?([^"'\n]*)["']?/m)?.[1]?.trim() ?? '';
  const status = block.match(/^\s+status:\s*(\S+)/m)?.[1] ?? '';
  const count = block.match(/^\s+question_count:\s*(\d+)/m)?.[1] ?? '0';
  const max = block.match(/^\s+max_questions:\s*(\d+)/m)?.[1] ?? '10';
  const current = block.match(/^\s+current_question:\s*["']?([^"'\n]*)["']?/m)?.[1]?.trim() ?? '';
  const summary = block.match(/^\s+summary:\s*["']?([^"'\n]*)["']?/m)?.[1]?.trim() ?? '';
  return { type, status, count, max, current, summary };
}

function push(items, level, message) {
  items.push({ level, message });
}

function flagOrderViolations(statusText, fid, items) {
  const order = ['design', 'spike', 'openapi', 'tests', 'e2e', 'backend', 'observability', 'frontend', 'code_review'];
  const needsE2e = needsE2eStep(statusText);
  const needsObs = needsObservabilityStep(statusText);
  let seenFalse = false;
  for (const field of order) {
    if (field === 'spike' && featureRisk(statusText, fid) !== 'high') continue;
    // skip e2e in order check for non-web-app projects — the field won't be set
    if (field === 'e2e' && !needsE2e) continue;
    if (field === 'observability' && !needsObs) continue;
    const val = yamlBoolInFeature(statusText, fid, field);
    if (!val) seenFalse = true;
    else if (seenFalse) {
      push(items, 'fail', `${fid}: ${field}: true but earlier sub-step not complete — gate violation`);
    }
  }
}

function flagArtifactSync(statusText, fid, items) {
  const prd = findPrdPath(fid);
  const checks = [
    ['design', () => hasDesignArtifacts(fid, prd), `gothamFiles/design/${fid}/ or Figma in PRD`],
    ['spike', () => spikePath(fid), `gothamFiles/docs/spikes/${fid}-spike.md`],
    ['openapi', () => openapiPath(fid), `gothamFiles/openapi/f${featureNum(fid)}.yaml`],
    ['tests', () => openapiPath(fid), `tests for ${fid} (openapi must exist first)`],
    ['backend', () => openapiPath(fid) && yamlBoolInFeature(statusText, fid, 'tests'), 'openapi + tests before backend'],
    ['observability', () => yamlBoolInFeature(statusText, fid, 'backend'), 'backend before observability'],
    ['frontend', () => yamlBoolInFeature(statusText, fid, 'backend'), 'backend before frontend'],
    ['code_review', () => yamlBoolInFeature(statusText, fid, 'frontend'), 'frontend before code_review'],
  ];
  for (const [field, ok, hint] of checks) {
    if (field === 'spike' && featureRisk(statusText, fid) !== 'high') continue;
    if (field === 'observability' && !needsObservabilityStep(statusText)) continue;
    if (!yamlBoolInFeature(statusText, fid, field)) continue;
    if (!ok()) {
      push(items, 'fail', `${fid}: ${field}: true in yaml but artifact missing (${hint})`);
    }
  }
  if (yamlBoolInFeature(statusText, fid, 'openapi')) {
    const oa = openapiPath(fid);
    const oaQ = validateOpenApiSchemas(oa);
    if (!oaQ.ok) {
      for (const issue of oaQ.issues.slice(0, 4)) {
        push(items, 'fail', `${fid}: OpenAPI quality — ${issue}`);
      }
    }
  }
  if (prd) {
    const prdQ = validatePrdAcQuality(prd);
    if (!prdQ.ok) {
      for (const issue of prdQ.issues.slice(0, 4)) {
        push(items, yamlBoolInFeature(statusText, fid, 'tests') ? 'fail' : 'concern', `${fid}: PRD quality — ${issue}`);
      }
    }
  }
  if (yamlBoolInFeature(statusText, fid, 'demo_approved')) {
    const stale = isVerifyEvidenceStale(root, fid);
    if (stale.stale) {
      push(items, 'fail', `${fid}: ${stale.reason}`);
    }
    const ap = demoApprovalPath(fid);
    if (!existsSync(ap)) {
      push(items, 'fail', `${fid}: demo_approved without gothamFiles/.approvals/${fid}.demo — Bruce must approve`);
    } else {
      const body = readFileSync(ap, 'utf8');
      if (!isFoxApprovalStamp(body, 'demo')) {
        push(
          items,
          'fail',
          `${fid}: approval stamp must be Fox --demo-approve (source fox + approved + git identity)`
        );
      }
    }
    if (!traceabilityCoversFeature(fid)) {
      push(items, 'fail', `${fid}: TRACEABILITY.md missing rows for all ACs — engineering-gates.md §5`);
    }
  }
  if (isGitRepo() && yamlBoolInFeature(statusText, fid, 'git_committed')) {
    const stamp = join(root, `gothamFiles/.gate/${fid}-commit.json`);
    if (!existsSync(stamp)) {
      push(items, 'fail', `${fid}: git_committed without Fox --feature-commit stamp`);
    }
  }
  if (yamlBoolInFeature(statusText, fid, 'backend')) {
    const config = readAlfredConfig();
    const dev = runDevelopmentCompletionGate(fid, statusText, config);
    for (const item of dev.items ?? []) {
      if (item.level === 'fail') push(items, 'fail', item.message);
      else if (item.level === 'concern') push(items, 'concern', item.message);
    }
  }
}

/** Fingerprint cave inputs — status + planning docs cave inspects (not yaml alone). */
export function computeCaveFingerprint(statusText = '') {
  const hash = createHash('sha256');
  hash.update(statusText ?? '');
  const docs = [
    'gothamFiles/docs/NFR.md',
    'gothamFiles/docs/SECURITY.md',
    'gothamFiles/docs/ARCHITECTURE.md',
    'gothamFiles/docs/TEST_STRATEGY.md',
    'gothamFiles/docs/FEATURE_LIST.md',
    'gothamFiles/docs/CONSTITUTION.md',
    'gothamFiles/docs/SKILL-MANIFEST.yml',
    'gothamFiles/docs/ENVIRONMENT-MANIFEST.yml',
  ];
  for (const rel of docs) {
    const abs = join(root, rel);
    hash.update(rel);
    if (existsSync(abs)) {
      try {
        hash.update(readFileSync(abs));
      } catch {
        hash.update('unreadable');
      }
    } else {
      hash.update('missing');
    }
  }
  for (const rel of ['package.json', 'tsconfig.json', 'pyproject.toml', 'Cargo.toml', 'go.mod']) {
    const abs = join(root, rel);
    hash.update(`src:${rel}`);
    if (existsSync(abs)) {
      try {
        hash.update(readFileSync(abs));
      } catch {
        hash.update('unreadable');
      }
    } else {
      hash.update('missing');
    }
  }
  hash.update(`code:${computeCodeFingerprint(root)}`);
  const featuresDir = join(root, 'gothamFiles/docs/features');
  if (existsSync(featuresDir)) {
    let names = [];
    try {
      names = readdirSync(featuresDir)
        .filter((f) => /\.md$/i.test(f) && !/\.execution\.md$/i.test(f))
        .sort();
    } catch {
      names = [];
    }
    for (const name of names.slice(0, 40)) {
      const abs = join(featuresDir, name);
      hash.update(name);
      try {
        hash.update(readFileSync(abs));
      } catch {
        hash.update('unreadable');
      }
    }
  }
  return hash.digest('hex').slice(0, 16);
}

export function runCaveInspection(status, options = {}) {
  const { full = false } = options;
  const caveLastPath = join(root, 'gothamFiles/.gate/cave-last.json');
  const fingerprint = computeCaveFingerprint(status.text);

  if (!full && existsSync(caveLastPath)) {
    try {
      const last = JSON.parse(readFileSync(caveLastPath, 'utf8'));
      if (last.yaml_fingerprint === fingerprint && last.verdict === 'PASS') {
        return {
          verdict: 'PASS',
          items: [
            {
              level: 'info',
              message: `Cave patrol cached — Gotham blueprint unchanged since last PASS (${last.at ?? 'prior session'})`,
            },
          ],
          scope: 'cave',
          cached: true,
          yaml_fingerprint: fingerprint,
        };
      }
    } catch {
      /* full patrol */
    }
  }

  const items = [];
  const { text } = status;
  const track = text.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  if (!existsSync(join(root, 'gothamFiles/docs/NFR.md'))) {
    push(items, 'fail', 'NFR.md missing');
  } else if (!nfrLooksComplete()) {
    push(items, 'fail', 'NFR.md incomplete (TBD/TODO or too short)');
  }
  if (!existsSync(join(root, 'gothamFiles/docs/ARCHITECTURE.md'))) {
    push(items, 'fail', 'ARCHITECTURE.md missing');
  }
  if (track === 'gotham-lite' && !existsSync(join(root, 'gothamFiles/docs/SECURITY.md'))) {
    push(items, 'concern', 'SECURITY.md stub missing — expand when feature touches auth/PII');
  } else if (!existsSync(join(root, 'gothamFiles/docs/SECURITY.md'))) {
    push(items, 'fail', 'SECURITY.md missing — see engineering-gates.md §3');
  } else {
    const nfrText = readGothamDoc('NFR.md') ?? '';
    const piiOrOracle =
      track === 'oracle' ||
      /\b(gdpr|hipaa|soc\s*2|pii\s*collected:\s*y)\b/i.test(nfrText);
    const secQ = validateSecurityDocQuality(join(root, 'gothamFiles/docs/SECURITY.md'), {
      requireDataRetention: piiOrOracle,
    });
    if (!secQ.ok) {
      for (const issue of secQ.issues.slice(0, 4)) {
        push(items, 'fail', `SECURITY.md quality — ${issue}`);
      }
    }
  }
  if (!existsSync(join(root, 'gothamFiles/docs/TEST_STRATEGY.md'))) {
    push(items, 'fail', 'TEST_STRATEGY.md missing — see engineering-gates.md §4');
  }
  const wcagLevel = inferredWcagLevel(text);
  const wcagValidated = yamlNestedVal(text, 'design_system', 'wcag_validated');
  if (
    projectTypeFromStatus(text) === 'web-app' &&
    wcagLevel !== 'none' &&
    wcagValidated !== 'true' &&
    wcagValidated !== 'skipped'
  ) {
    push(items, 'fail', `WCAG ${wcagLevel} required — design_system.wcag_validated must be true`);
  }
  if (!stackDeclared(text)) {
    push(items, 'fail', 'Stack not decided — run Don (tech-stack-analyst) or declare in CONSTRAINTS; set architecture.stack_decided: true');
  }
  if (status.archReview !== 'pass') {
    push(items, 'fail', 'architecture.arch_review must be pass — blast-radius review (engineering-gates.md §6)');
  } else if (!archReviewArtifactPass()) {
    push(items, 'fail', 'architecture.arch_review pass requires gothamFiles/docs/ARCH-REVIEW.md on disk');
  }
  if (nfrHasNumericTargets() && !observabilityHasSlos()) {
    push(items, 'fail', 'NFR has numeric targets but OBSERVABILITY.md missing ## SLOs (engineering-gates.md §7)');
  }
  if (projectHasDatabase(text)) {
    const tier = readTeamState(text).ceremony_tier ?? 'standard';
    const docPath = databaseDocPath(text);
    const multiTenant = /\bmulti_tenant:\s*true\b/i.test(text);
    if (!existsSync(docPath) && tier !== 'lite') {
      push(items, 'fail', 'DATABASE.md missing — see engineering-gates.md §8.4');
    } else if (existsSync(docPath)) {
      const dbQ = validateDatabaseDocQuality(docPath, { ceremonyTier: tier, multiTenant });
      const level = tier === 'lite' ? 'concern' : 'fail';
      if (!dbQ.ok) {
        for (const issue of dbQ.issues.slice(0, 4)) {
          push(items, level, `Database doc quality — ${issue}`);
        }
      }
    }
    const drift = scanDatabaseIndexDrift();
    for (const d of drift.items.slice(0, 3)) {
      push(items, d.level ?? 'concern', d.message);
    }
    const archText = readGothamDoc('ARCHITECTURE.md') ?? '';
    if (!/pagination|cursor|offset/i.test(archText)) {
      push(items, 'concern', 'ARCHITECTURE.md missing API pagination strategy (cursor or offset)');
    }
  }
  const devopsInfer = inferDevOpsRequired({
    statusText: text,
    constraints: readGothamDoc('CONSTRAINTS.md'),
    nfr: readGothamDoc('NFR.md'),
  });
  if (devopsInfer.required) {
    const tier = readTeamState(text).ceremony_tier ?? 'standard';
    const costPath = join(root, 'gothamFiles/docs/COST-MODEL.md');
    const costQ = validateCostModelQuality(costPath, { devopsRequired: true });
    const costLevel =
      phase === 'architecture' && tier === 'lite' ? 'concern' : phase === 'architecture' ? 'fail' : 'concern';
    if (!costQ.ok && ['architecture', 'feature_loop', 'done', 'production_readiness', 'platform_ops', 'post_ship'].includes(phase)) {
      for (const issue of costQ.issues.slice(0, 2)) {
        push(items, costLevel, `Cost model — ${issue}`);
      }
    }
    const clientFacing = yamlNestedVal(text, 'project', 'client_facing') === 'true';
    const syncQ = validateCostInfraSync(root, { devopsRequired: true, clientFacing });
    if (!syncQ.ok && ['platform_ops', 'post_ship'].includes(phase)) {
      for (const issue of syncQ.issues.slice(0, 2)) {
        push(items, 'concern', `Cost sync — ${issue}`);
      }
    }
  }
  if (!existsSync(join(root, 'gothamFiles/docs/FEATURE_LIST.md'))) {
    push(items, 'fail', 'FEATURE_LIST.md missing');
  }
  if (!existsSync(join(root, 'gothamFiles/docs/CONSTITUTION.md'))) {
    push(items, 'concern', 'CONSTITUTION.md missing — Alfred writes at kickoff (engineering-gates.md §14)');
  }
  const manifest = parseSkillManifest();
  if (!manifest) {
    push(items, 'fail', 'SKILL-MANIFEST.yml missing');
  } else if (!manifest.approved) {
    push(items, 'fail', 'SKILL-MANIFEST.yml not approved (approved_by_bruce: true)');
  }
  if (status.manifestStatus !== 'approved') {
    push(items, 'fail', 'skill_manifest.status must be approved in project-status.yml');
  }
  const envManifest = parseEnvironmentManifest();
  if (!envManifest) {
    push(items, 'fail', 'ENVIRONMENT-MANIFEST.yml missing — run environment procurement after skill manifest');
  } else if (!envManifest.approved) {
    push(items, 'fail', 'ENVIRONMENT-MANIFEST.yml not approved (approved_by_bruce: true)');
  }
  if (status.environmentManifestStatus !== 'approved') {
    push(items, 'fail', 'environment_manifest.status must be approved in project-status.yml');
  }
  const features = parseFeatures(text);
  const currentFeature = status.feature && status.feature !== 'null' ? status.feature : null;
  if (features.length === 0) {
    push(items, 'concern', 'No features in project-status.yml');
  }
  for (const f of features) {
    // gotham-lite: JIT specs — only F1 + current feature need PRDs at cave
    if (track === 'gotham-lite' && f.id !== 'F1' && f.id !== currentFeature) continue;
    const prd = findPrdPath(f.id);
    if (!prd) {
      push(items, 'fail', `${f.id}: PRD file missing in gothamFiles/docs/features/`);
      continue;
    }
    if (!prdHasAcceptanceCriteria(prd)) {
      push(items, 'fail', `${f.id}: PRD missing numbered acceptance criteria`);
    } else {
      const prdQ = validatePrdAcQuality(prd);
      if (!prdQ.ok) {
        for (const issue of prdQ.issues.slice(0, 2)) {
          push(items, 'fail', `${f.id}: PRD quality — ${issue}`);
        }
      }
      if (f.id !== 'F1') {
        const edgeQ = validatePrdEdgeCaseHarvest(prd);
        if (!edgeQ.ok) {
          for (const issue of edgeQ.issues.slice(0, 2)) {
            push(items, 'fail', `${f.id}: edge-case harvest — ${issue}`);
          }
        }
      }
    }
    if (!prdHasSecurity(prd)) {
      push(items, 'fail', `${f.id}: PRD security section missing or blank`);
    }
    if (f.risk === 'high' && !spikePath(f.id) && !f.flags.spike) {
      push(items, 'fail', `${f.id}: risk high but no spike doc or spike flag`);
    }
  }
  for (const g of scanCapacityProfileGaps(text).gaps) {
    push(items, 'fail', g);
  }
  for (const g of scanPrdArchitectureClassGaps(text).gaps) {
    push(items, 'fail', g);
  }
  for (const g of scanFeatureArchitectureRegistryGaps(text).gaps) {
    push(items, 'fail', g);
  }
  for (const g of scanScalingForecastGaps(text).gaps) {
    push(items, 'concern', g);
  }
  const prdConflicts = scanPrdConflicts();
  for (const c of prdConflicts) {
    push(items, 'fail', `Duplicate route ${c.route} in ${c.features.join(', ')} — PRD-CONFLICTS (HIGH)`);
  }
  const config = readAlfredConfig();
  runDeployableCaveChecks(text, items, config);
  const fails = items.filter((i) => i.level === 'fail').length;
  const concerns = items.filter((i) => i.level === 'concern').length;
  const verdict = fails > 0 ? 'FAIL' : concerns > 0 ? 'CONCERNS' : 'PASS';
  return { verdict, items, scope: 'cave', yaml_fingerprint: fingerprint };
}

export function runGates(options = {}) {
  const {
    verify = false,
    caveOnly = false,
    analyzeOnly = false,
    convergeOnly = false,
    feature: optFeature = null,
    light = false,
    verifyFeature = null,
    fullCave = false,
  } = options;
  const items = [];
  const ponytailOk = existsSync(join(root, '.cursor/rules/ponytail.mdc'));
  if (!ponytailOk) {
    push(items, 'fail', 'Ponytail harness missing (.cursor/rules/ponytail.mdc)');
  }

  const status = readStatus();
  if (!status) {
    const verdict = ponytailOk ? 'CONCERNS' : 'FAIL';
    if (ponytailOk) push(items, 'concern', 'No project-status.yml — discovery not started');
    return { verdict, items, scope: 'bootstrap' };
  }

  const parsed = parseProjectStatusDocument(status.text);
  if (!parsed.ok) {
    push(items, 'fail', parsed.error);
  } else {
    const struct = validateProjectStatusStructure(parsed.doc);
    for (const issue of struct.issues) {
      push(items, 'fail', `project-status.yml schema — ${issue}`);
    }
  }

  if (caveOnly) return runCaveInspection(status, { full: fullCave });

  const { text, phase, feature, caveInspection } = status;
  const activeFeature = optFeature ?? feature;
  const gateSubStep =
    phase === 'feature_loop' && activeFeature ? nextFeatureSubStep(text, activeFeature).step : null;
  const config = resolveAlfredConfig({
    phase,
    statusText: text,
    feature: activeFeature,
    subStep: gateSubStep,
  });

  pushPreBuildPhaseGates(phase, text, items);
  pushEngagementEvidenceGates(phase, text, items, activeFeature);

  if (analyzeOnly && activeFeature) {
    const result = runFeatureAnalyze(activeFeature, text);
    writeGateArtifact('analyze', activeFeature, result);
    return result;
  }
  if (convergeOnly && activeFeature) {
    const result = runFeatureConverge(activeFeature, text);
    writeGateArtifact('converge', activeFeature, result);
    return result;
  }

  if (phase === 'feature_loop' || phase === 'design_system') {
    if (caveInspection !== 'pass') {
      push(items, 'fail', `cave_inspection is "${caveInspection}" — run: node scripts/alfred-gate.mjs --cave`);
    }
    const procurement = procurementGatesRequired(text, config, phase);
    const manifest = parseSkillManifest();
    if (procurement.skill) {
      if (!manifest?.approved) {
        push(items, 'fail', 'Skill manifest not approved — cannot build in feature_loop');
      }
    }
    const envManifest = parseEnvironmentManifest();
    if (procurement.env) {
      if (!envManifest?.approved) {
        push(items, 'fail', 'Environment manifest not approved — run environment-procurement.md after skills');
      }
    }
    // Skip DESIGN_SYSTEM.md when no UI delivery surface (or design_system.status: skipped)
    const nonUiTypes = new Set(['api', 'cli', 'library', 'mobile-backend']);
    const hasUi = projectHasUiSurface(text);
    const designSkipped =
      status.designSystemStatus === 'skipped' ||
      (!hasUi && nonUiTypes.has(status.projectType ?? ''));
    if (phase === 'feature_loop' && !designSkipped) {
      const designAdopted =
        yamlNestedVal(text, 'design_system', 'adopt_existing') === 'true' ||
        status.designSystemStatus === 'adopted';
      if (
        status.designSystemStatus !== 'done' &&
        !designAdopted &&
        !existsSync(join(root, 'gothamFiles/docs/DESIGN_SYSTEM.md'))
      ) {
        push(items, 'fail', 'DESIGN_SYSTEM.md missing before feature_loop');
      }
      // Tokens required for UI surfaces unless estate design adopted as-is
      if (
        !designAdopted &&
        hasUi &&
        !existsSync(join(root, 'gothamFiles/docs/DESIGN-TOKENS.md'))
      ) {
        push(items, 'fail', 'DESIGN-TOKENS.md missing before feature_loop (UI delivery surface)');
      }
    }
  }

  if (['discovery', 'prd', 'architecture'].includes(phase) && !phaseIsDone(text, 'discovery')) {
    const foundation = detectExistingFoundation(root);
    if (foundation.ready) {
      push(
        items,
        'fail',
        'Source scaffold detected during planning — finish discovery → prd → architecture; only F1 may scaffold'
      );
    }
  }

  if (phase === 'feature_loop' && activeFeature) {
    const currentSubStep = nextFeatureSubStep(text, activeFeature).step;
    if (
      currentSubStep === '3' &&
      configFlag(config, 'superpowers_strict', status.track === 'gotham' || status.track === 'oracle') &&
      !hasFreshTddEvidence(activeFeature)
    ) {
      push(items, 'fail', `${activeFeature}: TDD red-green evidence missing before backend implementation`);
    }
  }

  // delivery_surfaces must be persisted once type is known — FAIL at ship; CONCERN earlier
  {
    const type = projectTypeFromStatus(text);
    const declared = deliverySurfacesFromStatus(text);
    if (type && declared.length === 0) {
      const suggested = detectDeliverySurfaces({ statusText: text });
      const suggestList = suggested.surfaces.join(', ') || 'detect via delivery-surfaces.md';
      const msg = `project.delivery_surfaces empty while type is ${type} — persist [${suggestList}] in project-status.yml`;
      if (['done', 'production_readiness', 'platform_ops', 'post_ship'].includes(phase)) {
        push(items, 'fail', msg);
      } else if (
        ['discovery', 'prd', 'architecture', 'design_system', 'feature_loop'].includes(phase)
      ) {
        push(items, 'concern', msg);
      }
    }
    const recon = reconcileDeliverySurfaces({ statusText: text });
    if (recon.declared.length > 0) {
      if (recon.missing_in_declared.length > 0) {
        const msg = `delivery_surfaces missing repo surfaces [${recon.missing_in_declared.join(', ')}] — update yaml or OUT_OF_SCOPE.md`;
        if (['done', 'production_readiness', 'platform_ops', 'post_ship'].includes(phase)) {
          push(items, 'fail', msg);
        } else if (['architecture', 'design_system', 'feature_loop'].includes(phase)) {
          push(items, 'concern', msg);
        }
      }
      if (
        recon.extra_in_declared.length > 0 &&
        ['production_readiness', 'platform_ops', 'post_ship', 'done'].includes(phase)
      ) {
        push(
          items,
          'concern',
          `delivery_surfaces lists [${recon.extra_in_declared.join(', ')}] not detected in repo — scaffold or remove`
        );
      }
      for (const mismatch of recon.type_surface_mismatch) {
        const msg = `${mismatch} — align project.type and delivery_surfaces`;
        if (['done', 'production_readiness', 'platform_ops', 'post_ship'].includes(phase)) {
          push(items, 'fail', msg);
        } else if (['prd', 'architecture', 'design_system', 'feature_loop'].includes(phase)) {
          push(items, 'concern', msg);
        }
      }
    }
  }

  if (phase === 'production_readiness') {
    if (!existsSync(join(root, 'gothamFiles/docs/PRODUCTION-READINESS.md'))) {
      push(items, 'concern', 'Production readiness audit not run — Alfred should suggest this before post_ship');
    }
    const reportPath = join(root, 'gothamFiles/docs/PRODUCTION-READINESS.md');
    if (existsSync(reportPath)) {
      const report = readFileSync(reportPath, 'utf8');
      const reportQ = validateProductionReadinessReport(report, text);
      if (!reportQ.ok) {
        for (const issue of reportQ.issues.slice(0, 4)) {
          push(items, 'concern', `PRODUCTION-READINESS.md — ${issue}`);
        }
      }
    }
    const license = runLicenseCheck(config);
    for (const item of (license.items ?? []).slice(0, 4)) {
      push(items, item.level === 'fail' ? 'fail' : 'concern', item.message);
    }
  }

  if (phase === 'post_ship') {
    pushPostShipSolsticeGates(text, items, config);
    pushPostShipPlatformOpsGates(text, items, config);
  }

  const postShipStatus = yamlNestedVal(text, 'post_ship', 'status');
  if (postShipStatus === 'done' || postShipStatus === 'in_progress') {
    pushPostShipSolsticeGates(text, items, config);
    pushPostShipPlatformOpsGates(text, items, config);
  }

  if (phase === 'platform_ops') {
    pushPlatformOpsGates(text, items);
  }

  const features = parseFeatures(text);
  for (const f of features) {
    flagOrderViolations(text, f.id, items);
    flagArtifactSync(text, f.id, items);
  }

  if (phase === 'feature_loop' && feature) {
    flagCrossFeatureOrder(text, feature, items);
    const next = nextFeatureSubStep(text, feature);
    const prd = findPrdPath(feature);
    if (!prd) {
      push(items, 'fail', `${feature}: no PRD — cannot enter sub-step ${next.step}`);
    }
    if (
      !light &&
      yamlBoolInFeature(text, feature, 'tests') &&
      !yamlBoolInFeature(text, feature, 'backend') &&
      next.step === '3'
    ) {
      let analyze = readAnalyzeCache(feature, text);
      if (!analyze) {
        analyze = runFeatureAnalyze(feature, text);
        writeAnalyzeCache(feature, text, analyze);
      }
      writeGateArtifact('analyze', feature, analyze);
      for (const i of analyze.items) items.push(i);
      if (configFlag(config, 'plan_check_required', true)) {
        const planCheck = runPlanCheck(feature);
        writeGateArtifact('plan-check', feature, planCheck);
        if (!planCheck.ok) {
          push(
            items,
            'fail',
            `${feature}: plan-check before backend — cover ACs in tasks: ${planCheck.missing.slice(0, 5).join(', ')}`
          );
        }
      }
    }
    if (next.step != null && String(next.step) !== '0' && !requirementsClarityPass(text, feature)) {
      push(items, 'fail', `${feature}: requirements_clarity not pass — Bruce must approve the sub-step 0 intent lock`);
    }
    if (
      !light &&
      yamlBoolInFeature(text, feature, 'code_review') &&
      !yamlBoolInFeature(text, feature, 'demo_approved') &&
      next.step === '5' &&
      configFlag(config, 'converge_required', true)
    ) {
      const track = text.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
      if (track !== 'bat-signal') {
        const converge = runFeatureConverge(feature, text);
        writeGateArtifact('converge', feature, converge);
        for (const i of converge.items) items.push(i);
      }
    }
    const prereq = {
      '1': () => prd,
      '2': () => openapiPath(feature),
      '2.5': () => yamlBoolInFeature(text, feature, 'tests'),
      '3': () => openapiPath(feature) && yamlBoolInFeature(text, feature, 'tests'),
      '3.5': () => yamlBoolInFeature(text, feature, 'backend'),
      '4': () => yamlBoolInFeature(text, feature, 'backend'),
      // yamlBoolInFeature returns true for both "true" and "skipped" — no special case needed
      '4.5': () => yamlBoolInFeature(text, feature, 'frontend'),
      '5': () => yamlBoolInFeature(text, feature, 'code_review'),
    };
    const check = prereq[next.step];
    if (check && !check()) {
      push(items, 'fail', `${feature}: cannot start sub-step ${next.step} — prerequisite not met`);
    }
    if (next.step === '5' || yamlBoolInFeature(text, feature, 'code_review')) {
      const stale = isVerifyEvidenceStale(root, feature);
      if (stale.stale) {
        push(items, 'fail', `${feature}: ${stale.reason}`);
      }
      if (isFoxLockActive(config)) {
        const receipt = validateReceiptEvidence({ feature });
        if (!receipt.ok) {
          push(items, 'fail', `Fox Lock — ${receipt.message}`);
        }
      }
    }
  }

  if (verify && phase === 'feature_loop' && feature) {
    const sub = nextFeatureSubStep(text, feature).step;
    const needsVerify = ['3', '3.5', '4', '4.5', '5', 'done'].includes(sub);
    const hasImpl =
      yamlBoolInFeature(text, feature, 'backend') || yamlBoolInFeature(text, feature, 'frontend');
    const vf = verifyFeature ?? feature;
    if (needsVerify && hasImpl && openapiPath(feature)) {
      const oaCheck = verifyOpenApiRoutes(feature);
      if (!oaCheck.ok) {
        push(
          items,
          'fail',
          `${feature}: OpenAPI paths missing in source: ${oaCheck.missing.slice(0, 5).join(', ')}${oaCheck.missing.length > 5 ? '…' : ''}`
        );
      }
      const drift = detectScopeDrift(feature);
      if (!drift.ok) {
        const sample = drift.unplanned
          .slice(0, 3)
          .map((u) => `${u.route} (${u.file})`)
          .join(', ');
        push(items, 'fail', `${feature}: unplanned routes — not in OpenAPI: ${sample}`);
      }
      const breaking = detectOpenApiBreakingChanges(feature);
      if (!breaking.ok) {
        push(
          items,
          'fail',
          `${feature}: OpenAPI breaking change — ${breaking.breaking.map((b) => b.path).join(', ')}`
        );
      }
      const migHits = scanMigrationSafety();
      for (const h of migHits.slice(0, 3)) {
        push(items, 'fail', `Migration risk in ${h.file}: ${h.msg}`);
      }
      const dataH = runDataHeuristics(text);
      if (dataH.verdict === 'FAIL') {
        for (const h of dataH.items.filter((i) => i.level === 'fail').slice(0, 3)) {
          push(items, 'fail', dataH.scope ? `[${dataH.scope}] ${h.message}` : h.message);
        }
      } else if (dataH.verdict === 'CONCERNS') {
        for (const h of dataH.items.slice(0, 2)) {
          push(items, 'concern', h.message);
        }
      }
    }
    if (needsVerify) {
      const ctx = checkContext7Stamp();
      if (!ctx.ok) {
        push(items, 'concern', `Context7 stamp — ${ctx.message}`);
      }
      const dxCommands = parseDxSetupVerifyCommands(root);
      const verifyLock = join(root, 'gothamFiles/.gate/verify-run.lock');
      const verifyLockOpts = { staleMs: 15 * 60 * 1000, attempts: 600, sleepMs: 1000 };
      if (dxCommands) {
        withFileLock(
          verifyLock,
          () => {
            for (const [name, cmd] of Object.entries(dxCommands)) {
              const r = runVerifyCommand(root, cmd);
              if (r.status !== 0) {
                push(items, 'fail', `DX verify ${name} failed (${cmd}) — fix before proceeding`);
              }
            }
          },
          verifyLockOpts
        );
      } else if (existsSync(join(root, 'package.json'))) {
        withFileLock(
          verifyLock,
          () => {
          const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
          const scripts = pkg.scripts ?? {};
          const pm = detectPackageManager(root) ?? 'yarn';
          for (const name of ['lint', 'typecheck', 'test']) {
            if (!scripts[name]) continue;
            const testArgs =
              name === 'test' && vf
                ? findTestFilesForFeature(vf)
                    .slice(0, 12)
                    .map((f) => relPath(f))
                    .filter(Boolean)
                : [];
            const extra =
              testArgs.length > 0
                ? pm === 'npm'
                  ? ['--', '--silent', ...serialTestWorkerArgs(name), ...testArgs]
                  : ['--silent', ...serialTestWorkerArgs(name), ...testArgs]
                : ['--silent', ...serialTestWorkerArgs(name)];
            const r = runPackageScript(root, name, extra);
            if (r.status !== 0) {
              push(items, 'fail', `${r.cmd ?? `${pm} run ${name}`} failed — fix before proceeding`);
            }
          }
          const audit = runDependencyAuditCheck();
          for (const i of audit.items) items.push(i);
          const cov = runCoverageCheck(config, text.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham');
          for (const i of cov.items) items.push(i);
          for (const i of runRuntimeProofCheck(config, text, vf)) items.push(i);
          },
          verifyLockOpts
        );
      } else if (hasSourceCode()) {
        push(items, 'concern', 'Polyglot repo — add ## Verify commands to gothamFiles/docs/DX_SETUP.md');
      }
    }
    if (needsVerify && hasImpl) {
      const sec = runSecurityHeuristics();
      for (const i of sec.items) items.push(i);
    }
  }

  const fails = items.filter((i) => i.level === 'fail').length;
  const concerns = items.filter((i) => i.level === 'concern').length;
  const verdict = fails > 0 ? 'FAIL' : concerns > 0 ? 'CONCERNS' : 'PASS';
  if (verdict === 'FAIL') {
    for (const i of items.filter((x) => x.level === 'fail').slice(0, 3)) {
      recordGateFailure(i.message);
    }
  }
  return { verdict, items, scope: 'full', phase, feature };
}

export function formatGateReport(result) {
  const lines = ['━━━━━━━━ Gatekeeper — Fox patrol ━━━━━━━━', `Verdict   : ${result.verdict}`];
  if (result.phase) lines.push(`Phase     : ${result.phase}`);
  if (result.feature) lines.push(`Feature   : ${result.feature}`);
  if (result.items.length === 0) {
    lines.push('Checks    : all clear');
  } else {
    lines.push('Issues    :');
    for (const i of result.items) {
      const icon = i.level === 'fail' ? '❌' : '⚠️';
      lines.push(`  ${icon} ${i.message}`);
    }
  }
  lines.push('Command   : node scripts/alfred-gate.mjs [--cave] [--verify] [--analyze] [--converge] [--strict]');
  lines.push('━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  return lines.join('\n');
}

/** Project config — alfred.toml (primary) + optional legacy custom.toml + personal custom.user.toml. */
export function readAlfredConfig() {
  const merged = {};
  // Legacy lowest priority; alfred.toml wins; custom.user.toml wins all.
  for (const rel of [
    'gothamFiles/.alfred/custom.toml',
    'alfred.toml',
    'gothamFiles/.alfred/custom.user.toml',
  ]) {
    const p = join(root, rel);
    if (!existsSync(p)) continue;
    Object.assign(merged, parseAlfredTomlText(readFileSync(p, 'utf8')));
  }
  return merged;
}

const LAPTOP_MODE_PLANNING_PHASES = new Set(['discovery', 'prd', 'architecture', 'design_system']);

/** Preset overrides while greenfield scaffold is in flight — demo gates use raw config. */
const LAPTOP_MODE_PRESET = {
  loop_same_chat: 'false',
  coverage_required: 'false',
  smoke_required: 'false',
  kickoff_research: 'false',
  superpowers_bundle: 'false',
  context_warn_tokens: '50000',
  context_rotate_tokens: '60000',
  // RAM/token guard — one agent context at a time; quality gates unchanged.
  max_parallel_tasks: '1',
  wave_auto_dispatch: 'false',
  auto_robin: 'false',
};

/** True when laptop_mode should relax gates (planning + feature_loop before demo sub-step). */
export function laptopModeScaffoldPhase(phase, statusText = '', feature = null, subStep = null) {
  if (!phase) return false;
  if (LAPTOP_MODE_PLANNING_PHASES.has(phase)) return true;
  if (phase !== 'feature_loop' || !feature) return false;
  if (subStep != null && ['5', 'done'].includes(String(subStep))) return false;
  const blockRe = new RegExp(`- id:\\s*${feature}[\\s\\S]*?(?=\\n  - id:|\\nfeatures:\\s*\\[\\]|$)`, 'm');
  const block = statusText.match(blockRe)?.[0] ?? '';
  if (/demo_approved:\s*true/m.test(block)) return false;
  return true;
}

export function applyLaptopModePreset(config, phase, statusText = '', feature = null, subStep = null) {
  if (!configFlag(config, 'laptop_mode', true)) return config;
  if (!laptopModeScaffoldPhase(phase, statusText, feature, subStep)) return config;
  return { ...config, ...LAPTOP_MODE_PRESET };
}

export function resolveAlfredConfig(options = {}) {
  const raw = readAlfredConfig();
  const { phase = null, statusText = '', feature = null, subStep = null } = options;
  if (!phase) return raw;
  return applyLaptopModePreset(raw, phase, statusText, feature, subStep);
}

/** Skip Fox Lock per-edit verify/orient in hooks — run full verify at demo instead. */
export function laptopModeSkipsHookVerify(config, phase, subStep, statusText = '', feature = null) {
  if (!configFlag(config, 'laptop_mode', true)) return false;
  if (!laptopModeScaffoldPhase(phase, statusText, feature, subStep)) return false;
  return phase === 'feature_loop' && subStep && ['3', '4'].includes(String(subStep));
}

export function configFlag(config, key, defaultTrue = false) {
  const raw = config?.[key];
  if (raw === undefined || raw === '') return defaultTrue;
  return raw === 'true' || raw === '1' || raw === 'yes';
}

export function configInt(config, key, defaultVal) {
  const raw = config?.[key];
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : defaultVal;
}

const SECRET_PATTERNS = SECRET_SCAN_PATTERNS;

function isTestOrExampleFile(filePath) {
  return /\.(test|spec)\.[a-z]+$/i.test(filePath) || /\.example\./i.test(filePath) || /__tests__|\/fixtures\//i.test(filePath);
}

export function runSecurityHeuristics() {
  const items = [];
  const sources = collectSourceFiles().filter((f) => !isTestOrExampleFile(f));
  for (const file of sources) {
    let content;
    try {
      content = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const pat of SECRET_PATTERNS) {
      if (pat.test(content)) {
        items.push({
          level: 'fail',
          message: `Possible secret in ${relPath(file)} — remove before demo`,
        });
        break;
      }
    }
  }
  const envExample = join(root, '.env.example');
  if (hasSourceCode() && !existsSync(envExample)) {
    items.push({ level: 'concern', message: '.env.example missing at repo root' });
  }
  const fails = items.filter((i) => i.level === 'fail').length;
  const concerns = items.filter((i) => i.level === 'concern').length;
  return {
    verdict: fails > 0 ? 'FAIL' : concerns > 0 ? 'CONCERNS' : 'PASS',
    items,
    scope: 'security',
  };
}

export function runSastCheck(config = readAlfredConfig()) {
  const required = configFlag(config, 'sast_required', false);
  const result = spawnSync('semgrep', ['--config', 'auto', '--json', '.'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 180000,
  });
  if (result.error?.code === 'ENOENT') {
    const items = required ? [{ level: 'fail', message: 'Semgrep unavailable while sast_required=true' }] : [];
    return { verdict: required ? 'FAIL' : 'SKIP', items, tool: 'semgrep' };
  }
  if (result.status !== 0) {
    return { verdict: 'FAIL', items: [{ level: 'fail', message: 'Semgrep execution failed' }], tool: 'semgrep' };
  }
  try {
    const findings = JSON.parse(result.stdout || '{}').results ?? [];
    const items = findings.slice(0, 20).map((finding) => ({
      level: 'fail',
      message: `${finding.check_id ?? 'SAST finding'} in ${finding.path ?? 'unknown file'}:${finding.start?.line ?? '?'}`,
    }));
    return { verdict: items.length ? 'FAIL' : 'PASS', items, tool: 'semgrep', findings: findings.length };
  } catch {
    return { verdict: 'FAIL', items: [{ level: 'fail', message: 'Semgrep returned invalid JSON' }], tool: 'semgrep' };
  }
}

export function runLicenseCheck(config = readAlfredConfig()) {
  const blockedNames = parseLicensePolicyList(config.license_policy_block, ['GPL-3.0', 'AGPL-3.0', 'SSPL']);
  const blocked = new RegExp(
    `\\b(${blockedNames.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}|GPL-3(?:\\.0)?)(?:-only|-or-later)?\\b`,
    'i'
  );
  const items = [];
  let checked = 0;
  const packagePath = join(root, 'package.json');
  if (existsSync(packagePath)) {
    let pkg;
    try {
      pkg = JSON.parse(readFileSync(packagePath, 'utf8'));
    } catch {
      return { verdict: 'FAIL', items: [{ level: 'fail', message: 'package.json is invalid JSON' }], checked: 0 };
    }
    const names = [...new Set([...Object.keys(pkg.dependencies ?? {}), ...Object.keys(pkg.optionalDependencies ?? {})])];
    for (const name of names) {
      const manifest = join(root, 'node_modules', ...name.split('/'), 'package.json');
      if (!existsSync(manifest)) continue;
      try {
        const dependency = JSON.parse(readFileSync(manifest, 'utf8'));
        checked += 1;
        const license = String(dependency.license ?? dependency.licenses?.[0]?.type ?? 'UNKNOWN');
        if (blocked.test(license)) {
          items.push({ level: 'fail', message: `${name} uses blocked production license ${license}` });
        }
      } catch {
        items.push({ level: 'concern', message: `Could not read license metadata for ${name}` });
      }
    }
    if (names.length && checked === 0) {
      items.push({ level: 'concern', message: 'Production dependencies are not installed; license scan incomplete' });
    }
  }
  const otherEcosystems = [
    ['go.mod', 'Go'],
    ['pyproject.toml', 'Python'],
    ['requirements.txt', 'Python'],
    ['Cargo.toml', 'Rust'],
    ['pom.xml', 'Maven'],
    ['composer.json', 'PHP'],
    ['Gemfile', 'Ruby'],
  ].filter(([file]) => existsSync(join(root, file)));
  if (otherEcosystems.length) {
    const labels = [...new Set(otherEcosystems.map(([, label]) => label))].join(', ');
    items.push({
      level: 'concern',
      message: `License scan covers npm production deps only — review ${labels} licenses before ship`,
    });
  }
  if (!existsSync(packagePath) && otherEcosystems.length === 0) {
    return { verdict: 'SKIP', items: [], checked: 0 };
  }
  return {
    verdict: items.some((item) => item.level === 'fail') ? 'FAIL' : items.length ? 'CONCERNS' : 'PASS',
    items,
    checked,
  };
}

export function runAccessibilityEvidenceCheck(fid) {
  if (!isValidFeatureId(fid)) return { verdict: 'FAIL', items: [{ level: 'fail', message: 'valid feature id required' }] };
  const path = join(root, `gothamFiles/.gate/a11y-${fid}.json`);
  if (!existsSync(path)) {
    return { verdict: 'FAIL', items: [{ level: 'fail', message: `Missing accessibility evidence: ${relPath(path)}` }] };
  }
  const evidence = readJsonFile(path, null);
  if (!evidence) return { verdict: 'FAIL', items: [{ level: 'fail', message: 'Accessibility evidence is invalid JSON' }] };
  const items = [];
  const serious = Number(evidence.serious ?? evidence.violations?.serious ?? 0);
  const critical = Number(evidence.critical ?? evidence.violations?.critical ?? 0);
  if (serious + critical > 0) {
    items.push({ level: 'fail', message: `${serious} serious and ${critical} critical accessibility violations` });
  }
  if (!evidence.runner || String(evidence.runner).trim().length < 2) {
    items.push({ level: 'fail', message: 'accessibility evidence missing independent runner name' });
  }
  if (!evidence.source || /^(alfred|agent|pending|estimate)/i.test(String(evidence.source))) {
    items.push({ level: 'fail', message: 'accessibility evidence missing independent source' });
  }
  const fp = computeCodeFingerprint(root);
  if (!evidence.code_fingerprint || evidence.code_fingerprint !== fp) {
    items.push({ level: 'fail', message: 'accessibility evidence stale — source changed since scan' });
  }
  return {
    verdict: items.length ? 'FAIL' : 'PASS',
    items,
    path: relPath(path),
    serious,
    critical,
  };
}

export function writeA11yEvidence(fid, payload = {}) {
  if (!isValidFeatureId(fid)) return { ok: false, error: 'valid feature id required' };
  const runner = String(payload.runner ?? '').trim();
  const source = String(payload.source ?? '').trim();
  if (runner.length < 2) return { ok: false, error: 'pass --runner (axe|browser-mcp|…)' };
  if (!source || /^(alfred|agent|pending|estimate)/i.test(source)) {
    return { ok: false, error: 'pass --source with independent runner output (not agent_report)' };
  }
  const path = join(root, `gothamFiles/.gate/a11y-${fid}.json`);
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  const data = {
    feature: fid,
    at: new Date().toISOString(),
    runner,
    source,
    serious: Number(payload.serious ?? 0),
    critical: Number(payload.critical ?? 0),
    violations: payload.violations ?? { serious: Number(payload.serious ?? 0), critical: Number(payload.critical ?? 0) },
    code_fingerprint: computeCodeFingerprint(root),
    evidence_hash: payload.evidence_hash ?? null,
  };
  writeJsonAtomic(path, data);
  return { ok: true, path: relPath(path), data };
}

export function runPerformanceRegressionCheck(baselinePath, currentPath, maxRegression = 0.1) {
  const baseline = resolveContainedRelativePath(root, baselinePath);
  const current = resolveContainedRelativePath(root, currentPath);
  if (!baseline || !current || !existsSync(baseline) || !existsSync(current)) {
    return { verdict: 'FAIL', items: [{ level: 'fail', message: 'contained baseline and current performance JSON files are required' }] };
  }
  const before = readJsonFile(baseline, null);
  const after = readJsonFile(current, null);
  const beforeP95 = Number(before?.p95_ms ?? before?.p95);
  const afterP95 = Number(after?.p95_ms ?? after?.p95);
  if (!(beforeP95 > 0) || !(afterP95 > 0)) {
    return { verdict: 'FAIL', items: [{ level: 'fail', message: 'performance evidence requires positive p95_ms values' }] };
  }
  const regression = (afterP95 - beforeP95) / beforeP95;
  const items = regression > Number(maxRegression)
    ? [{ level: 'fail', message: `p95 regressed ${(regression * 100).toFixed(1)}% (${beforeP95}ms → ${afterP95}ms)` }]
    : [];
  return { verdict: items.length ? 'FAIL' : 'PASS', items, baseline_p95_ms: beforeP95, current_p95_ms: afterP95, regression };
}

function findTestFilesForFeature(fid) {
  const lower = fid.toLowerCase();
  const n = featureNum(fid);
  const hits = [];
  for (const dir of ['tests', 'test', '__tests__', 'apps', 'src', 'packages']) {
    const base = join(root, dir);
    if (!existsSync(base)) continue;
    const stack = [base];
    while (stack.length && hits.length < 30) {
      const d = stack.pop();
      let entries;
      try {
        entries = readdirSync(d, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const e of entries) {
        if (e.name === 'node_modules' || e.name === '.git') continue;
        const p = join(d, e.name);
        if (e.isDirectory()) stack.push(p);
        else if (/\.(test|spec)\.[a-z]+$/i.test(e.name)) {
          const rel = relPath(p).toLowerCase();
          if (rel.includes(lower) || rel.includes(`f${n}`) || rel.includes(`feature-${n}`)) hits.push(p);
        }
      }
    }
  }
  return hits;
}

function parseAcFromTaskTitle(title = '') {
  const m = String(title).match(/\bAC[-_\s]?(\d+)\b/i);
  return m ? m[1] : null;
}

function taskMapsAcceptanceCriterion(task, acNum) {
  if (String(task.ac) === String(acNum)) return true;
  const title = task.title ?? '';
  return new RegExp(`\\bAC[-_\\s]?${acNum}\\b`, 'i').test(title);
}

/** Plan-check — every PRD AC must map to a task before backend (sub-step 3). */
export function tasksCoverAcceptanceCriteria(fid) {
  const prd = findPrdPath(fid);
  if (!prd) {
    return { ok: false, uncovered: [], missing: ['PRD'], total: 0, covered: 0 };
  }
  const acs = parsePrdAcIds(prd);
  if (acs.length === 0) {
    return { ok: false, uncovered: [], missing: ['numbered ACs'], total: 0, covered: 0 };
  }
  let data = readFeatureTasks(fid);
  if (!data?.tasks?.length) {
    syncFeatureTasksFromExecution(fid);
    data = readFeatureTasks(fid);
  }
  if (!data?.tasks?.length) {
    return {
      ok: false,
      uncovered: acs.map((a) => a.num),
      missing: acs.map((a) => `AC-${a.num}`),
      total: acs.length,
      covered: 0,
    };
  }
  const uncovered = [];
  for (const ac of acs) {
    const hit = data.tasks.some((t) => taskMapsAcceptanceCriterion(t, ac.num));
    if (!hit) uncovered.push(ac.num);
  }
  return {
    ok: uncovered.length === 0,
    uncovered,
    missing: uncovered.map((n) => `AC-${n}`),
    total: acs.length,
    covered: acs.length - uncovered.length,
  };
}

export function runPlanCheck(fid) {
  const plan = tasksCoverAcceptanceCriteria(fid);
  const items = plan.ok
    ? [{ level: 'pass', message: `${fid}: plan-check — ${plan.covered}/${plan.total} ACs tasked` }]
    : [
        {
          level: 'fail',
          message: `${fid}: plan-check — missing ${plan.missing.join(', ') || 'ACs'} (${plan.covered}/${plan.total})`,
        },
      ];
  return { ...finalizeGateItems(items, 'plan-check', fid), ...plan };
}

/** AC→test gate — every PRD AC must map to a real test file before demo. */
export function runAcTestCheck(fid) {
  const prd = findPrdPath(fid);
  const acIds = prd ? parsePrdAcIds(prd) : [];
  if (acIds.length === 0) {
    const items = [{ level: 'fail', message: `${fid}: ac-test-check — PRD missing numbered acceptance criteria` }];
    return {
      ...finalizeGateItems(items, 'ac-test-check', fid),
      ok: false,
      missing: ['numbered ACs'],
      total: 0,
      covered: 0,
    };
  }
  const verified = verifyTraceabilityRows(fid);
  const uncovered = verified.missing.filter((msg) => /^AC \d+:/.test(msg)).length;
  const covered = Math.max(0, acIds.length - uncovered);
  const items = verified.ok
    ? [{ level: 'pass', message: `${fid}: ac-test-check — ${covered}/${acIds.length} ACs mapped to tests` }]
    : verified.missing.slice(0, 8).map((msg) => ({
        level: 'fail',
        message: `${fid}: ac-test-check — ${msg}`,
      }));
  return {
    ...finalizeGateItems(items, 'ac-test-check', fid),
    ok: verified.ok,
    missing: verified.missing,
    total: acIds.length,
    covered,
  };
}

/** OpenAPI contract gate — planned routes must exist in source before demo. */
export function runContractCheck(fid) {
  const oa = openapiPath(fid);
  if (!oa) {
    const items = [{ level: 'pass', message: `${fid}: contract-check skipped — no OpenAPI file` }];
    return { ...finalizeGateItems(items, 'contract-check', fid), ok: true, skipped: true, missing: [], paths: [] };
  }
  const routes = verifyOpenApiRoutes(fid);
  const items = routes.ok
    ? [
        {
          level: 'pass',
          message: `${fid}: contract-check — ${routes.paths.length} OpenAPI path(s) referenced in source`,
        },
      ]
    : routes.missing.slice(0, 10).map((path) => ({
        level: 'fail',
        message: `${fid}: contract-check — route not in source: ${path}`,
      }));
  return {
    ...finalizeGateItems(items, 'contract-check', fid),
    ok: routes.ok,
    skipped: false,
    missing: routes.missing,
    paths: routes.paths,
  };
}

export function runFeatureAnalyze(fid, statusText) {
  const items = [];
  const push = (level, message) => items.push({ level, message });
  const req = runRequirementsCheck(fid, statusText);
  for (const i of req.items) items.push(i);

  const prd = findPrdPath(fid);
  if (!prd) {
    push('fail', `${fid}: PRD missing — cannot analyze`);
    return finalizeGateItems(items, 'analyze', fid);
  }
  if (!prdHasAcceptanceCriteria(prd)) {
    push('fail', `${fid}: PRD missing numbered acceptance criteria (1. or AC-1)`);
  }
  const oa = openapiPath(fid);
  if (yamlBoolInFeature(statusText, fid, 'tests')) {
    if (!oa) push('fail', `${fid}: tests: true but openapi/f${featureNum(fid)}.yaml missing`);
    const testFiles = findTestFilesForFeature(fid);
    if (testFiles.length === 0) {
      push('concern', `${fid}: no test files found matching feature id — add before backend`);
    }
    if (!existsSync(join(root, 'gothamFiles/docs/TRACEABILITY.md'))) {
      push('concern', `${fid}: TRACEABILITY.md missing — start at sub-step 2`);
    } else if (!traceabilityCoversFeature(fid)) {
      push('fail', `${fid}: TRACEABILITY.md missing rows for all PRD ACs`);
    }
  }
  if (oa && yamlBoolInFeature(statusText, fid, 'tests')) {
    const paths = parseOpenApiPaths(oa);
    if (paths.length === 0) push('concern', `${fid}: OpenAPI has no paths defined`);
  }
  const config = readAlfredConfig();
  if (configFlag(config, 'plan_check_required', true) && yamlBoolInFeature(statusText, fid, 'tests')) {
    const plan = tasksCoverAcceptanceCriteria(fid);
    if (!plan.ok) {
      push(
        'fail',
        `${fid}: plan-check — tasks missing ACs: ${plan.missing.slice(0, 5).join(', ') || 'none'} (${plan.covered}/${plan.total})`
      );
    }
  }
  return finalizeGateItems(items, 'analyze', fid);
}

/**
 * Sub-step 4.5 evidence — FN-review.json required before converge/demo.
 * Sequential laptop: review_method must be inline_fallback (+ findings_count).
 * Dual-task: bugbot_verdict + security_verdict + findings_count.
 */
export function validateCodeReviewEvidence(fid, config = readAlfredConfig()) {
  if (!fid || !isValidFeatureId(fid)) {
    return { ok: false, message: 'invalid feature id for review evidence' };
  }
  const review = readJsonFile(join(root, `gothamFiles/.gate/${fid}-review.json`), null);
  if (!review || typeof review !== 'object') {
    return {
      ok: false,
      message: `${fid}: missing gothamFiles/.gate/${fid}-review.json — complete sub-step 4.5`,
    };
  }
  const method = String(review.review_method ?? '').trim();
  const sequential = sequentialDispatchRequired(config);
  if (sequential || method === 'inline_fallback') {
    if (method !== 'inline_fallback') {
      return {
        ok: false,
        message: `${fid}: sequential_dispatch requires review_method: inline_fallback in ${fid}-review.json`,
      };
    }
    if (typeof review.findings_count !== 'number') {
      return {
        ok: false,
        message: `${fid}: inline review incomplete — set findings_count (0 ok) in ${fid}-review.json`,
      };
    }
    return { ok: true, method: 'inline_fallback', review };
  }
  const passVerdict = (v) => String(v ?? '').toUpperCase() === 'PASS';
  const dualOk =
    passVerdict(review.bugbot_verdict) &&
    passVerdict(review.security_verdict) &&
    typeof review.findings_count === 'number';
  if (!dualOk) {
    const hasFields =
      Boolean(review.bugbot_verdict) &&
      Boolean(review.security_verdict) &&
      typeof review.findings_count === 'number';
    return {
      ok: false,
      message: hasFields
        ? `${fid}: review verdicts must be PASS — got bugbot=${review.bugbot_verdict}, security=${review.security_verdict}`
        : `${fid}: review incomplete — need bugbot_verdict + security_verdict + findings_count (or review_method: inline_fallback)`,
    };
  }
  return { ok: true, method: method || 'dual_task', review };
}

export function runFeatureConverge(fid, statusText) {
  const items = [];
  const push = (level, message) => items.push({ level, message });
  const track = statusText.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  if (track === 'bat-signal') {
    return { verdict: 'PASS', items: [], scope: 'converge', feature: fid, complete: true, gaps: [] };
  }
  const config = readAlfredConfig();
  if (!yamlBoolInFeature(statusText, fid, 'code_review')) {
    push('concern', `${fid}: code_review not true — complete sub-step 4.5 before converge`);
  } else {
    const reviewEv = validateCodeReviewEvidence(fid, config);
    if (!reviewEv.ok) push('fail', reviewEv.message);
  }
  const req = runRequirementsCheck(fid, statusText);
  for (const i of req.items.filter((x) => x.level === 'fail')) items.push(i);
  const design = runDesignGate(fid, statusText);
  for (const i of design.items) items.push(i);
  if (configFlag(config, 'smoke_required', true)) {
    const smoke = validateSmokeEvidence(fid);
    if (!smoke.ok) {
      for (const issue of smoke.issues.slice(0, 4)) {
        push('fail', `${fid}: smoke — ${issue}`);
      }
    }
  }

  if (!traceabilityCoversFeature(fid)) {
    push('fail', `${fid}: not all PRD ACs in TRACEABILITY.md`);
  }
  const traceRows = verifyTraceabilityRows(fid);
  if (!traceRows.ok) {
    push('fail', `${fid}: TRACEABILITY gaps — ${traceRows.missing.slice(0, 3).join('; ')}`);
  }
  if (
    configFlag(config, 'ac_test_check_required', configFlag(config, 'coverage_required', true)) &&
    yamlBoolInFeature(statusText, fid, 'tests')
  ) {
    const acTest = runAcTestCheck(fid);
    if (!acTest.ok) {
      push('fail', `${fid}: ac-test-check — ${acTest.missing.slice(0, 3).join('; ')}`);
    }
  }
  if (configFlag(config, 'contract_check_required', true) && openapiPath(fid)) {
    const contract = runContractCheck(fid);
    if (!contract.ok && !contract.skipped) {
      push('fail', `${fid}: contract-check — ${contract.missing.slice(0, 3).join(', ')}`);
    }
  }
  const hasImpl =
    yamlBoolInFeature(statusText, fid, 'backend') || yamlBoolInFeature(statusText, fid, 'frontend');
  if (hasImpl && openapiPath(fid)) {
    const oaCheck = verifyOpenApiRoutes(fid);
    if (!oaCheck.ok) {
      push('fail', `${fid}: OpenAPI paths not in source: ${oaCheck.missing.slice(0, 5).join(', ')}`);
    }
    const drift = detectScopeDrift(fid);
    if (!drift.ok) {
      push(
        'fail',
        `${fid}: scope drift — routes not in plan: ${drift.unplanned
          .slice(0, 3)
          .map((u) => u.route)
          .join(', ')}`
      );
    }
    const specDrift = detectSpecDrift(fid);
    if (!specDrift.ok) {
      push(
        'fail',
        `${fid}: spec drift — code changed without PRD/OpenAPI/TRACEABILITY update: ${specDrift.drift.slice(0, 3).join(', ')}`
      );
    }
  }
  const tasks = runFeatureTasksGate(fid);
  if (!tasks.ok && tasks.total > 0) {
    push('fail', `${fid}: tasks incomplete — ${tasks.pending.join(', ')} (${tasks.done}/${tasks.total})`);
  }
  const constitution = runConstitutionLint();
  for (const i of constitution.items) items.push(i);
  const dev = runDevelopmentCompletionGate(fid, statusText, config);
  for (const i of dev.items ?? []) {
    if (i.level === 'fail' || i.level === 'concern') items.push(i);
  }
  const gaps = items
    .filter((i) => i.level === 'fail')
    .map((i) => ({ reason: i.message, suggested_sub_step: '4.5' }));
  const result = finalizeGateItems(items, 'converge', fid);
  result.complete = result.verdict === 'PASS';
  result.gaps = gaps;
  return result;
}

function finalizeGateItems(items, scope, fid) {
  const fails = items.filter((i) => i.level === 'fail').length;
  const concerns = items.filter((i) => i.level === 'concern').length;
  const verdict = fails > 0 ? 'FAIL' : concerns > 0 ? 'CONCERNS' : 'PASS';
  return { verdict, items, scope, feature: fid };
}

function readGateArtifact(name, fid) {
  if (!fid || !isValidFeatureId(fid)) return null;
  return readJsonFile(join(root, `gothamFiles/.gate/${fid}-${name}.json`));
}

function summarizeGraphLoops(items) {
  const loops = { operational: 'ok', quality: 'ok', governance: 'ok', anchor: 'ok' };
  for (const item of items) {
    const loop = item.loop ?? 'quality';
    if (!Object.prototype.hasOwnProperty.call(loops, loop)) loops[loop] = 'ok';
    if (item.level === 'fail') loops[loop] = 'fail';
    else if (item.level === 'concern' && loops[loop] === 'ok') loops[loop] = 'warn';
  }
  return loops;
}

/**
 * Graph engineering — paired loops + anchors before Bruce demo (reduce rejections).
 * Blocking checks run only when options.preDemo — mid-loop orient stays soft (health only).
 */
export function runGraphCheck(fid, statusText, options = {}) {
  const config = readAlfredConfig();
  const preDemo = !!options.preDemo;
  if (!configFlag(config, 'graph_engineering', false)) {
    return {
      ...graphCheckLoopPass({
        feature: fid,
        topology: 'loop',
        graph_effective: false,
        disabled: true,
        pre_demo: preDemo,
      }),
    };
  }

  const routing = featureUsesGraphEngineering(fid, statusText, config);
  if (!routing.effective) {
    const info =
      routing.topology === 'loop'
        ? [
            {
              level: 'info',
              message: `${fid}: loop topology — graph-check skipped (${routing.reasons.join('; ')})`,
              loop: 'operational',
            },
          ]
        : [];
    return {
      ...graphCheckLoopPass({
        feature: fid,
        items: info,
        topology: routing.topology,
        graph_effective: false,
        topology_reasons: routing.reasons,
        pre_demo: preDemo,
      }),
    };
  }

  const items = [];
  const push = (level, message, loop = 'quality') => items.push({ level, message, loop });
  const track = statusText.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  if (track === 'bat-signal') {
    const result = finalizeGateItems(items, 'graph', fid);
    result.loops = summarizeGraphLoops(items);
    result.pre_demo_ready = true;
    result.pre_demo = preDemo;
    result.topology = 'graph';
    result.graph_effective = true;
    return result;
  }

  const rejection = readDemoRejectionState(fid);
  const docs = readDocsReconciliationState(fid);
  const rejectionCount = rejection?.count ?? 0;
  const lastCats = rejection?.events?.at(-1)?.categories ?? [];
  const sotPending = !!docs?.required && !docs?.reconciled;

  // Intent debt clears after SoT reconcile — never permanent-block demos.
  if (rejectionCount >= 2 && sotPending) {
    push('fail', `${fid}: intent debt — reconcile PRD/traceability before re-demo`, 'governance');
  } else if (rejectionCount >= 1 && sotPending) {
    const layer = lastCats.some((c) => ['requirement', 'design', 'architecture'].includes(c))
      ? lastCats.filter((c) => ['requirement', 'design', 'architecture'].includes(c)).join('/')
      : 'durable';
    push(
      'fail',
      `${fid}: graph anchor — prior ${layer} rejection; update SoT before demo`,
      'anchor'
    );
  } else if (rejectionCount >= 2 && docs?.reconciled) {
    // Advisory only — must not flip verdict to CONCERNS / block pre_demo_ready.
    items.push({
      level: 'info',
      message: `${fid}: prior demo rejections reconciled — re-demo carefully`,
      loop: 'governance',
    });
  }

  // Mid-loop: soft health only — never block auto_proceed (SoT still gated via reconcile_docs).
  if (!preDemo) {
    const soft = items.map((i) =>
      i.level === 'fail' ? { ...i, level: 'concern' } : i
    );
    if (yamlBoolInFeature(statusText, fid, 'tests') && !traceabilityCoversFeature(fid)) {
      soft.push({
        level: 'concern',
        message: `${fid}: TRACEABILITY incomplete (expected before demo)`,
        loop: 'quality',
      });
    }
    const result = finalizeGateItems(soft, 'graph', fid);
    result.loops = summarizeGraphLoops(soft);
    result.pre_demo_ready = true;
    result.pre_demo = false;
    result.topology = 'graph';
    result.graph_effective = true;
    result.topology_reasons = routing.reasons;
    return result;
  }

  if (configFlag(config, 'plan_check_required', true) && yamlBoolInFeature(statusText, fid, 'tests')) {
    const plan = tasksCoverAcceptanceCriteria(fid);
    if (!plan.ok) {
      push(
        'fail',
        `${fid}: graph counter — ${plan.covered}/${plan.total} ACs task-mapped (${plan.missing.slice(0, 4).join(', ') || 'gaps'})`,
        'quality'
      );
    }
  }

  if (yamlBoolInFeature(statusText, fid, 'tests') && !traceabilityCoversFeature(fid)) {
    push('fail', `${fid}: graph anchor — TRACEABILITY missing PRD AC rows`, 'quality');
  }

  const spot = spotVerifyEvidence(fid);
  if (yamlBoolInFeature(statusText, fid, 'tests')) {
    if (!spot.ok && spot.status === 'FAIL') {
      push('fail', `${fid}: graph counter — ${spot.message}`, 'operational');
    } else if (!spot.ok && spot.status === 'SKIP') {
      push('concern', `${fid}: verify evidence not spot-checked before demo`, 'operational');
    }
  }

  if (yamlBoolInFeature(statusText, fid, 'code_review')) {
    const reviewEv = validateCodeReviewEvidence(fid, config);
    if (!reviewEv.ok) {
      push('fail', `${fid}: graph — ${reviewEv.message}`, 'quality');
    }
  }

  const needsDesign = featureNeedsDesignGate(fid, statusText);
  const gateNames = ['requirements', 'analyze', 'design-gate', 'converge'];
  if (configFlag(config, 'plan_check_required', true) && yamlBoolInFeature(statusText, fid, 'tests')) {
    gateNames.push('plan-check');
  }
  if (
    configFlag(config, 'ac_test_check_required', configFlag(config, 'coverage_required', true)) &&
    yamlBoolInFeature(statusText, fid, 'tests')
  ) {
    gateNames.push('ac-test-check');
  }
  if (configFlag(config, 'contract_check_required', true) && openapiPath(fid)) {
    gateNames.push('contract-check');
  }
  for (const gateName of gateNames) {
    if (gateName === 'design-gate' && !needsDesign) continue;
    const artifact = readGateArtifact(gateName, fid);
    if (!artifact) {
      if (gateName === 'converge' || (gateName === 'design-gate' && needsDesign)) {
        push('fail', `${fid}: graph — run Fox --${gateName} before demo`, 'quality');
      }
      continue;
    }
    if (artifact.verdict === 'FAIL') {
      push('fail', `${fid}: graph — ${gateName} FAIL on disk blocks demo`, 'quality');
    } else if (artifact.verdict === 'CONCERNS' && gateName === 'converge') {
      push('concern', `${fid}: graph — converge CONCERNS — resolve before inviting Bruce`, 'quality');
    }
  }

  if (configFlag(config, 'converge_required', true)) {
    const convergeArtifact = readGateArtifact('converge', fid);
    if (!convergeArtifact) {
      const live = runFeatureConverge(fid, statusText);
      writeGateArtifact('converge', fid, live);
      if (live.verdict === 'FAIL') {
        push('fail', `${fid}: graph — converge FAIL (${live.items[0]?.message ?? 'gaps'})`, 'quality');
      } else if (live.verdict === 'CONCERNS') {
        push('concern', `${fid}: graph — converge CONCERNS before demo`, 'quality');
      }
    }
  }

  const result = finalizeGateItems(items, 'graph', fid);
  result.loops = summarizeGraphLoops(items);
  result.pre_demo_ready = result.verdict === 'PASS';
  result.pre_demo = true;
  result.topology = 'graph';
  result.graph_effective = true;
  result.topology_reasons = routing.reasons;
  result.repair_steps = graphRepairSteps(result);
  return result;
}

export function writeGateArtifact(name, fid, result) {
  const isFixStamp = fid && /^BS-[a-z0-9-]+$/.test(String(fid));
  if (fid && !isFixStamp && !isValidFeatureId(fid)) {
    throw new Error(`Invalid feature id for gate artifact: ${fid}`);
  }
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  const file = fid ? `${fid}-${name}.json` : `${name}.json`;
  const identity = buildGraphIdentity({
    feature: fid,
    nodeId: fid ? `${fid}:${name}` : name,
    nodeKind: nodeKindForGate(name),
    nodeType: name,
  });
  writeTextAtomic(
    join(dir, file),
    `${JSON.stringify({ ...result, ...identity, at: new Date().toISOString() }, null, 2)}\n`
  );
}

const SESSION_STATE_PATH = () => join(root, 'gothamFiles/.gate/session-state.json');

export function readSessionState() {
  const p = SESSION_STATE_PATH();
  const empty = {
    last_phase: null,
    last_feature: null,
    sub_step_count: 0,
    context_bytes: 0,
    rotate_pending: false,
    graph_run_id: null,
    graph_run_feature: null,
  };
  if (!existsSync(p)) return empty;
  try {
    return { ...empty, ...JSON.parse(readFileSync(p, 'utf8')) };
  } catch {
    return empty;
  }
}

export function writeSessionState(patch) {
  const p = SESSION_STATE_PATH();
  return withFileLock(p, () => {
    const prev = readSessionState();
    const payload = { ...prev, ...patch, at: new Date().toISOString() };
    writeJsonAtomic(p, payload);
    return payload;
  });
}

export function updateSessionState(phase, feature, subStep) {
  const p = SESSION_STATE_PATH();
  return withFileLock(p, () => {
    const prev = readSessionState();
    const samePatrol = phase === prev.last_phase && feature === prev.last_feature;
    const previousSubStep = prev.last_sub_step ?? null;
    const nextSubStep = subStep ?? previousSubStep;
    const nextFeature = feature ?? prev.last_feature;
    const payload = {
      last_phase: phase ?? prev.last_phase,
      last_feature: nextFeature,
      last_sub_step: nextSubStep,
      sub_step_count: samePatrol
        ? (prev.sub_step_count ?? 0) + (nextSubStep !== previousSubStep ? 1 : 0)
        : 0,
      discovery_turn_count:
        phase === 'discovery'
          ? (prev.last_phase === 'discovery' ? (prev.discovery_turn_count ?? 0) : 0) + 1
          : 0,
      context_bytes: samePatrol ? (prev.context_bytes ?? 0) : 0,
      rotate_pending: samePatrol ? (prev.rotate_pending ?? false) : false,
      graph_run_id:
        samePatrol && prev.graph_run_id ? prev.graph_run_id : mintGraphRunId(),
      graph_run_feature: nextFeature ?? prev.graph_run_feature ?? null,
      at: new Date().toISOString(),
    };
    writeJsonAtomic(p, payload);
    return payload;
  });
}

export function shouldRecommendFreshChat(phase, feature, subStep) {
  const prev = readSessionState();
  if (prev.last_phase && phase && prev.last_phase !== phase) return true;
  if (prev.last_feature && feature && prev.last_feature !== feature && subStep === '0') return true;
  if ((prev.sub_step_count ?? 0) >= 8) return true;
  return false;
}

/** Bat-Loop: open_questions from project-status.yml */
export function parseOpenQuestions(statusText) {
  const m = statusText.match(
    /^open_questions:\s*\n([\s\S]*?)(?=^notes:|^decisions:|^skill_manifest:|^interview:|$)/m
  );
  if (!m) return [];
  return m[1]
    .split('\n')
    .map((l) => l.match(/^\s+-\s+"(.*)"/)?.[1])
    .filter(Boolean);
}

/** Unresolved items from gothamFiles/docs/OPEN_QUESTIONS.md */
export function readOpenQuestionsDoc() {
  const p = join(root, 'gothamFiles/docs/OPEN_QUESTIONS.md');
  if (!existsSync(p)) return [];
  const text = readFileSync(p, 'utf8');
  const section = text.match(/##\s*Open Questions\s*\n([\s\S]*?)(?=\n##\s|$)/i)?.[1] ?? text;
  const out = [];
  for (const line of section.split('\n')) {
    if (/resolved|won't fix|deferred to post-v1|deferred to v2/i.test(line)) continue;
    const m = line.match(/^\s*(?:[-*]|\d+\.)\s+(?:\[[ x]\]\s*)?(.+)/);
    if (m && m[1].trim().length >= 8) out.push(m[1].trim());
  }
  return out;
}

/** yaml open_questions[] + OPEN_QUESTIONS.md — both block planning → build */
export function getAllOpenQuestions(statusText) {
  return [...new Set([...parseOpenQuestions(statusText), ...readOpenQuestionsDoc()])];
}

const DISCOVERY_BACKLOG_RE = /\[discovery-backlog\]/i;

export function isDiscoveryBacklogQuestion(text) {
  return DISCOVERY_BACKLOG_RE.test(String(text ?? ''));
}

/**
 * Questions that must block planning/build.
 * Dual-track feature_loop: only non-[discovery-backlog] items block (engagement-modes.md).
 */
export function getBlockingOpenQuestions(statusText, opts = {}) {
  const engagement = opts.engagement ?? detectEngagementMode(statusText);
  const phase = opts.phase ?? '';
  const all = getAllOpenQuestions(statusText);
  if (engagement === 'dual-track' && phase === 'feature_loop') {
    return all.filter((q) => !isDiscoveryBacklogQuestion(q));
  }
  return all;
}

function phaseIsDone(statusText, phase) {
  return phaseField(statusText, phase, 'status') === 'done';
}

export { phaseIsDone };

export function featureListApprovalDone(statusText) {
  return ['done', 'approved', 'true'].includes(phaseField(statusText, 'discovery', 'approval') ?? '');
}

/** Enforce discovery → prd → architecture → feature_loop (Fox Gatekeeper). */
export function pushPreBuildPhaseGates(phase, statusText, items) {
  const engagement = detectEngagementMode(statusText);
  const openQs = getBlockingOpenQuestions(statusText, { engagement, phase });
  const featureListExists = existsSync(join(root, 'gothamFiles/docs/FEATURE_LIST.md'));
  if (
    ['discovery', 'prd', 'architecture', 'feature_loop', 'design_system'].includes(phase) &&
    planningCeremonyRequired(statusText) &&
    !isGreenfieldTeamConfirmed(statusText)
  ) {
    push(
      items,
      'fail',
      'team.confirmed must be true — ask Bruce for delivery-team size and collaboration before kickoff or build'
    );
  }
  const team = readTeamState(statusText);
  if (
    ['discovery', 'prd', 'architecture', 'feature_loop', 'design_system'].includes(phase) &&
    team.size > 1 &&
    !TEAM_COLLABORATION.has(team.collaboration)
  ) {
    push(
      items,
      'fail',
      'team.collaboration required when size > 1 — solo / sequential / paired / parallel_owners'
    );
  }
  if (
    ['discovery', 'prd', 'architecture', 'feature_loop', 'design_system'].includes(phase) &&
    planningCeremonyRequired(statusText) &&
    !isDesignSourcesResolved(statusText)
  ) {
    push(
      items,
      'fail',
      'design_sources.resolved must be true — ask Bruce for Figma/web/image refs or explicit none (UI delivery surfaces: web, mobile, desktop)'
    );
  }
  if (
    ['discovery', 'prd', 'architecture', 'feature_loop', 'design_system'].includes(phase) &&
    planningCeremonyRequired(statusText) &&
    !isScheduleResolved(statusText)
  ) {
    push(
      items,
      'fail',
      'schedule.resolved must be true — ask Bruce for a production/go-live date or explicit none before kickoff'
    );
  }
  if (
    ['discovery', 'prd', 'architecture', 'feature_loop', 'design_system'].includes(phase) &&
    planningCeremonyRequired(statusText) &&
    !phaseIsDone(statusText, 'kickoff')
  ) {
    push(items, 'fail', 'phases.kickoff.status must be done — Bruce must proceed after the kickoff debrief');
  }
  if (openQs.length > 0) {
    push(
      items,
      'fail',
      `${openQs.length} open question(s) unresolved — resolve gothamFiles/docs/OPEN_QUESTIONS.md before PRD or build`
    );
  }
  if (!featureListExists && phase !== 'discovery') {
    push(items, 'fail', 'FEATURE_LIST.md missing — complete discovery first (normalize Bruce input into F1 foundation + F2… product features)');
  }
  if (
    ((phase === 'discovery' && featureListExists) ||
      ['prd', 'architecture', 'feature_loop', 'design_system'].includes(phase)) &&
    !featureListApprovalDone(statusText)
  ) {
    push(items, 'fail', 'phases.discovery.approval must be done — Bruce must approve FEATURE_LIST before PRD or architecture');
  }

  if (['prd', 'architecture', 'feature_loop', 'design_system'].includes(phase)) {
    if (!phaseIsDone(statusText, 'discovery')) {
      push(items, 'fail', 'phases.discovery.status must be done before PRD or build');
    }
    for (const doc of ['FEATURE_LIST.md', 'OUT_OF_SCOPE.md', 'CONSTRAINTS.md', 'NFR.md']) {
      const text = readGothamDoc(doc) ?? '';
      if (text.trim().length < 10 || /\b(?:TBD|TODO)\b|\[fill/i.test(text)) {
        push(items, 'fail', `${doc} incomplete — finish discovery artifacts before PRD or build`);
      }
    }
    for (const g of scanPlatformBaselineGaps(statusText).gaps) {
      push(items, 'fail', g);
    }
    for (const g of scanDomainCompletenessGaps(statusText).gaps) {
      push(items, 'fail', g);
    }
    for (const g of scanClarifyCoverageGaps(statusText).gaps) {
      push(items, 'fail', g);
    }
  }
  if (['architecture', 'feature_loop', 'design_system'].includes(phase)) {
    if (!phaseIsDone(statusText, 'prd')) {
      push(items, 'fail', 'phases.prd.status must be done — write PRDs for all features before architecture/build');
    }
    for (const g of scanPrdEdgeCaseGaps(statusText).gaps) {
      push(items, 'fail', g);
    }
    for (const g of scanPrdArchitectureClassGaps(statusText).gaps) {
      push(items, 'fail', g);
    }
  }
  if (['architecture', 'feature_loop', 'design_system'].includes(phase)) {
    for (const g of scanFeatureArchitectureRegistryGaps(statusText).gaps) {
      push(items, 'fail', g);
    }
  }
  if (phase === 'feature_loop' || phase === 'design_system') {
    if (!phaseIsDone(statusText, 'architecture')) {
      push(items, 'fail', 'phases.architecture.status must be done before feature_loop');
    }
    for (const doc of requiredArchitectureDocNames(statusText)) {
      const path = join(root, 'gothamFiles/docs', doc);
      const text = existsSync(path) ? readFileSync(path, 'utf8').trim() : '';
      if (text.length < 40) {
        push(items, 'fail', `${doc} missing or thin — complete architecture before scaffold (F1 is first build feature)`);
      }
    }
    const cave = phaseField(statusText, 'architecture', 'cave_inspection');
    if (cave !== 'pass') {
      push(items, 'fail', `architecture.cave_inspection must be pass before feature_loop (current: ${cave ?? 'pending'})`);
    }
  }

  if (phase === 'discovery') {
    const features = parseFeatures(statusText);
    const featureList = join(root, 'gothamFiles/docs/FEATURE_LIST.md');
    if (features.length > 0 && !existsSync(featureList)) {
      push(
        items,
        'fail',
        'Features listed in project-status.yml but FEATURE_LIST.md missing — normalize Bruce input in discovery first'
      );
    }
  }
}

/** F{n-1} must be demo_approved before F{n} (greenfield sequential build). */
export function priorFeatureId(fid) {
  const n = parseInt(featureNum(fid), 10);
  if (!Number.isFinite(n) || n <= 1) return null;
  return `F${n - 1}`;
}

export function flagCrossFeatureOrder(statusText, fid, items) {
  const track = statusText.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  if (track === 'bat-signal') return;
  const prior = priorFeatureId(fid);
  if (!prior) return;
  if (!yamlBoolInFeature(statusText, prior, 'demo_approved')) {
    const mode = statusText.match(/^mode:\s*(\S+)/m)?.[1] ?? detectMode();
    if (mode === 'RETROFIT') {
      push(items, 'concern', `${fid}: ${prior} not demo_approved — confirm RETROFIT status before building ${fid}`);
      return;
    }
    push(items, 'fail', `${fid}: ${prior} must be demo_approved before starting ${fid}`);
    return;
  }
  if (isGitRepo() && !yamlBoolInFeature(statusText, prior, 'git_committed')) {
    push(items, 'fail', `${fid}: ${prior} must be git_committed before starting ${fid} — commit gate`);
  }
}

/** When F1 foundation scaffold may be skipped (RETROFIT or F1 already shipped). */
export function foundationSkipEligible(statusText, fid, foundationDetect) {
  if (fid && fid !== 'F1') return null;
  if (yamlBoolInFeature(statusText, 'F1', 'demo_approved')) {
    return ['F1 demo_approved'];
  }
  const mode = statusText.match(/^mode:\s*(\S+)/m)?.[1] ?? detectMode();
  if (
    mode === 'RETROFIT' &&
    foundationDetect?.ready &&
    phaseField(statusText, 'architecture', 'cave_inspection') === 'pass'
  ) {
    return foundationDetect.reasons;
  }
  return null;
}

/** Gate for alfred-scaffold.mjs — F1 only after full planning chain. */
export function assertScaffoldAllowed() {
  const status = readStatus();
  const errors = [];
  if (!status) {
    errors.push('No project-status.yml — complete discovery → prd → architecture → cave PASS first');
    return { ok: false, errors };
  }
  const items = [];
  pushPreBuildPhaseGates('feature_loop', status.text, items);
  if (status.phase !== 'feature_loop') {
    errors.push(`current_phase must be feature_loop (got ${status.phase})`);
  }
  const feature = status.feature && status.feature !== 'null' ? status.feature : null;
  if (feature !== 'F1') {
    errors.push(`current_feature must be F1 for preset scaffold (got ${feature ?? 'unset'})`);
  }
  if (getAllOpenQuestions(status.text).length > 0) {
    errors.push('Open questions unresolved — see gothamFiles/docs/OPEN_QUESTIONS.md');
  }
  for (const i of items.filter((x) => x.level === 'fail')) errors.push(i.message);
  return { ok: errors.length === 0, errors };
}

/** Ralph-style token estimate from bytes loaded this patrol (bytes ÷ 4). */
export function bytesToContextTokens(byteCount = 0) {
  return Math.ceil(Math.max(0, byteCount) / 4);
}

export function sumFileBytes(relPaths = []) {
  let total = 0;
  for (const rel of relPaths) {
    if (!rel || typeof rel !== 'string') continue;
    const p = join(root, rel.replace(/\\/g, '/'));
    if (!existsSync(p)) continue;
    try {
      total += statSync(p).size;
    } catch {
      /* skip unreadable */
    }
  }
  return total;
}

/** Smart Ralph thresholds — configurable via custom.toml (default 70k warn / 80k rotate). */
export function computeContextSignal(contextBytes = 0, config = {}) {
  const tokens = bytesToContextTokens(contextBytes);
  const warnAt = configInt(config, 'context_warn_tokens', 50_000);
  const rotateAt = configInt(config, 'context_rotate_tokens', 60_000);
  let signal = 'OK';
  if (tokens >= rotateAt) signal = 'ROTATE';
  else if (tokens >= warnAt) signal = 'WARN';
  return { signal, tokens, bytes: contextBytes, warn_at: warnAt, rotate_at: rotateAt };
}

export function recordContextBytes(deltaBytes = 0, options = {}) {
  const reset = options.reset === true;
  const p = SESSION_STATE_PATH();
  return withFileLock(p, () => {
    const prev = readSessionState();
    const nextBytes = reset ? 0 : Math.max(0, (prev.context_bytes ?? 0) + Math.max(0, deltaBytes));
    const payload = {
      ...prev,
      context_bytes: nextBytes,
      rotate_pending: reset ? false : prev.rotate_pending,
      at: new Date().toISOString(),
    };
    writeJsonAtomic(p, payload);
    return payload;
  });
}

export function recordContextBytesFromPaths(relPaths = [], config = {}) {
  const bytes = sumFileBytes(relPaths);
  if (bytes <= 0) return { added: 0, total: readSessionState().context_bytes ?? 0 };
  const session = recordContextBytes(bytes);
  const signal = computeContextSignal(session.context_bytes ?? 0, config);
  return { added: bytes, total: session.context_bytes ?? 0, signal };
}

export function resetSessionContextBytes() {
  return recordContextBytes(0, { reset: true });
}

/** Bat-Loop: PEAK | GOOD | DEGRADING | POOR from session sub-step load */
export function computeContextQuality(sessionSubStepCount = 0, phase = null) {
  const n = sessionSubStepCount ?? 0;
  const discoveryPenalty = phase === 'discovery' && n > 6 ? 2 : 0;
  const score = n + discoveryPenalty;
  if (score <= 3) return 'PEAK';
  if (score <= 7) return 'GOOD';
  if (score <= 11) return 'DEGRADING';
  return 'POOR';
}

/** Merge sub-step heuristic with Ralph byte signal — ROTATE forces POOR; WARN floors at DEGRADING. */
export function resolveContextQuality(sessionSubStepCount = 0, phase = null, contextSignal = 'OK') {
  const base = computeContextQuality(sessionSubStepCount, phase);
  if (contextSignal === 'ROTATE') return 'POOR';
  if (contextSignal === 'WARN') {
    const order = ['PEAK', 'GOOD', 'DEGRADING', 'POOR'];
    const idx = Math.max(order.indexOf(base), order.indexOf('DEGRADING'));
    return order[idx];
  }
  return base;
}

const STUCK_PATH = () => join(root, 'gothamFiles/.gate/stuck.json');

/** Bat-Loop: 3× same gate FAIL → stuck */
export function checkStuckState() {
  const p = GUTTER_PATH();
  if (!existsSync(p)) return { stuck: false, causes: [] };
  try {
    const data = JSON.parse(readFileSync(p, 'utf8'));
    const failures = data.failures ?? {};
    const hot = Object.values(failures).filter((f) => (f.count ?? 0) >= 3);
    if (hot.length === 0) return { stuck: false, causes: [] };
    return {
      stuck: true,
      causes: hot.map((f) => f.message).slice(0, 3),
      count: Math.max(...hot.map((f) => f.count)),
    };
  } catch {
    return { stuck: false, causes: [] };
  }
}

/**
 * BMAD Quick Dev-style triage — intent vs spec vs code.
 * Prevents code retries when the wrong layer failed.
 */
export function diagnoseFailureLayer({
  causes = [],
  gateIssues = [],
  phase = null,
  subStep = null,
  openQuestionsCount = 0,
  intentDebt = false,
} = {}) {
  const msgs = [
    ...causes,
    ...gateIssues.map((item) => (typeof item === 'string' ? item : item?.message)).filter(Boolean),
  ];
  const text = msgs.join(' ').toLowerCase();
  if (
    intentDebt ||
    openQuestionsCount > 0 ||
    /open.?question|intent debt|intent unclear|discovery cap|feasibility|wrong (feature|product|brief)|demo rejected/.test(
      text
    )
  ) {
    return 'intent';
  }
  if (phase === 'discovery' || phase === 'prd') return 'intent';
  if (
    /openapi|prd|traceab|contract|acceptance|spec drift|reconcile|constitution|architecture|adr|ac[-_ ]?\d|requirements/.test(
      text
    )
  ) {
    return 'spec';
  }
  if (phase === 'architecture' || phase === 'design_system') return 'spec';
  if (['0', '1', '2'].includes(String(subStep ?? ''))) return 'spec';
  return 'code';
}

export function writeStuckState(stuckResult, layer = null) {
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  if (!stuckResult.stuck) {
    if (existsSync(STUCK_PATH())) {
      try {
        unlinkSync(STUCK_PATH());
      } catch {
        /* optional */
      }
    }
    return null;
  }
  const failureLayer =
    layer ??
    diagnoseFailureLayer({
      causes: stuckResult.causes ?? [],
    });
  const payload = {
    at: new Date().toISOString(),
    causes: stuckResult.causes,
    count: stuckResult.count,
    failure_layer: failureLayer,
  };
  writeJsonAtomic(STUCK_PATH(), payload);
  return payload;
}

export function isBatLoop(config) {
  const mode = config?.loop_mode ?? 'bat-loop';
  return mode !== 'off' && mode !== 'false' && mode !== 'manual';
}

export function loopMaxDiscoveryTurns(config) {
  const raw = config?.loop_max_discovery_turns;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : 12;
}

export function discoveryTurnCapReached(session, config) {
  return (session?.discovery_turn_count ?? 0) > loopMaxDiscoveryTurns(config);
}

export function inferComplexity(statusText, featureCount = 0) {
  const track = statusText.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  if (track === 'bat-signal') return 'lite';
  const c = statusText.match(/^\s+complexity:\s*(\S+)/m)?.[1];
  if (c && c !== '""') return c;
  if (track === 'oracle') return 'enterprise';
  if (featureCount > 10) return 'enterprise';
  if (featureCount > 0 && featureCount <= 8) return 'lite';
  return 'standard';
}

function readGothamDoc(name) {
  const p = join(root, 'gothamFiles/docs', name);
  return existsSync(p) ? readFileSync(p, 'utf8') : '';
}

/** Infer workflow profile from brief + artifacts — see workflow-profiles.md */
export function inferWorkflowProfile(opts = {}) {
  const statusText = opts.statusText ?? '';
  const constraints = opts.constraints ?? '';
  const nfr = opts.nfr ?? '';
  const featureList = opts.featureList ?? '';
  const description = opts.description ?? '';
  const corpus = `${statusText}\n${description}\n${constraints}\n${nfr}\n${featureList}`.toLowerCase();
  const projectType = statusText.match(/^\s+type:\s*(\S+)/m)?.[1] ?? '';

  const base = (profile, extra = {}) => ({
    profile,
    phase_chain: extra.phase_chain ?? ['discovery', 'prd', 'architecture', 'design_system', 'feature_loop'],
    requires_design_system: extra.requires_design_system ?? true,
    requires_auth_feature: extra.requires_auth_feature ?? false,
    baseline_features: extra.baseline_features ?? [],
    devops_required_default: extra.devops_required_default,
  });

  const microWebSignals =
    /\b(landing page|brochure|marketing site|portfolio site|small website|static site|single page|promo site|brochureware|coming soon)\b/.test(
      corpus
    );
  const hasBackendNeed = /\b(login|signup|auth|database|postgres|api|dashboard|admin)\b/.test(corpus);
  if (microWebSignals && !hasBackendNeed) {
    return base('micro-web', {
      phase_chain: ['discovery', 'prd', 'architecture', 'feature_loop'],
      requires_design_system: false,
      requires_auth_feature: false,
      baseline_features: [],
      devops_required_default: false,
    });
  }

  if (projectType === 'library' || /\b(npm package|publishable library|sdk package)\b/.test(corpus)) {
    return base('library', {
      phase_chain: ['discovery', 'prd', 'architecture', 'feature_loop'],
      requires_design_system: false,
      requires_auth_feature: false,
      baseline_features: [],
    });
  }
  if (
    projectType === 'cli' ||
    /\b(cli tool|cli\/tooling|command.?line|terminal app|tooling suite|maker workspace|skill suite|bat-computer|portable bundle)\b/.test(
      corpus
    )
  ) {
    return base('cli', {
      phase_chain: ['discovery', 'prd', 'architecture', 'feature_loop'],
      requires_design_system: false,
      requires_auth_feature: /\b(auth|login|user account)\b/.test(corpus),
      baseline_features: [],
    });
  }
  if (projectType === 'api' || /\b(api.?only|rest api|graphql|backend service|microservice)\b/.test(corpus)) {
    const authNeeded = !/\bauth(?:entication)?\s*:\s*none\b/i.test(nfr) && /\b(user|client|token|jwt|oauth)\b/.test(corpus);
    return base('api', {
      phase_chain: ['discovery', 'prd', 'architecture', 'feature_loop'],
      requires_design_system: false,
      requires_auth_feature: authNeeded,
      baseline_features: authNeeded ? ['F2-auth — API authentication (JWT / API key / OAuth)'] : [],
    });
  }
  if (/\b(mobile app|ios app|android app|react native|flutter)\b/.test(corpus)) {
    return base('mobile', {
      requires_auth_feature: true,
      baseline_features: ['F2-auth — login, logout, forgot password, session'],
    });
  }
  if (
    /\b(unity|unreal engine|godot|offline game|single.?player|native game|game development)\b/.test(
      corpus
    ) ||
    projectType === 'game-native'
  ) {
    return base('game-native', {
      phase_chain: ['discovery', 'prd', 'architecture', 'design_system', 'feature_loop'],
      requires_design_system: true,
      requires_auth_feature: false,
      baseline_features: [],
      devops_required_default: false,
    });
  }
  if (
    /\b(desktop app|electron|tauri|wails|native desktop|\.dmg|\.msi)\b/.test(corpus) ||
    projectType === 'desktop'
  ) {
    return base('desktop', {
      requires_auth_feature: /\b(auth|login|user account|sso)\b/.test(corpus),
      baseline_features: /\b(auth|login|user account|sso)\b/.test(corpus)
        ? ['F2-auth — login/session if accounts exist']
        : [],
    });
  }
  if (
    /\b(data platform|data pipeline|etl|elt|warehouse|lakehouse|dbt\b|airflow|spark job|analytics platform)\b/.test(
      corpus
    ) ||
    projectType === 'data-platform'
  ) {
    return base('data-platform', {
      phase_chain: ['discovery', 'prd', 'architecture', 'feature_loop'],
      requires_design_system: false,
      requires_auth_feature: /\b(auth|rbac|pii|row.?level)\b/.test(corpus),
      baseline_features: [
        'F2-pipeline — idempotent ingest + schema contract tests',
        'F2-quality — row counts / checksums / freshness checks',
        ...( /\b(auth|rbac|pii)\b/.test(corpus)
          ? ['F2-auth — access control for PII / warehouse roles']
          : []),
      ],
    });
  }
  if (
    /\b(webhook|webhooks|vendor api|ipaas|event bus|connector|integration service|inbound events)\b/.test(
      corpus
    )
  ) {
    return base('integration', {
      phase_chain: ['discovery', 'prd', 'architecture', 'feature_loop'],
      requires_design_system: false,
      requires_auth_feature: true,
      baseline_features: [
        'F2-auth — API key / OAuth client credentials as vendor requires',
        'F2-webhook — inbound receiver + signature verify when events inbound',
        'F2-resilience — outbound retry + idempotency keys + contract tests vs sandbox',
      ],
    });
  }
  if (/\b(internal tool|employees only|intranet|for our team)\b/.test(corpus)) {
    const authNeeded = !/\bauth(?:entication)?\s*:\s*none\b/i.test(nfr);
    return base('internal-web', {
      requires_design_system: 'optional',
      requires_auth_feature: authNeeded,
      baseline_features: authNeeded
        ? ['F2-auth — login or SSO', 'F2-auth — RBAC if multiple roles stated']
        : [],
    });
  }
  if (
    /\b(role|roles|admin panel|multi.?tenant|saas|subscription|signup|dashboard)\b/.test(corpus) ||
    projectType === 'web-app'
  ) {
    return base('saas-web', {
      requires_auth_feature: !/\bauth(?:entication)?\s*:\s*none\b/i.test(nfr),
      baseline_features: [
        'F2-auth — login, logout, forgot password, session management',
        'F2-auth — RBAC if roles/admin/permissions stated',
      ],
    });
  }
  const usersImplied = /\b(user|login|account|sign.?up)\b/.test(corpus);
  return base('web-app', {
    requires_auth_feature: usersImplied && !/\bauth(?:entication)?\s*:\s*none\b/i.test(nfr),
    baseline_features: usersImplied ? ['F2-auth — login/logout if users exist'] : [],
  });
}

function featureListHasAuth(featureList) {
  return /\b(auth|login|sign.?in|sign.?up|password|forgot|session|oauth|register|rbac)\b/i.test(featureList);
}

function briefImpliesRoles(corpus) {
  return /\b(role|roles|admin|manager|employee|permission|rbac|multi.?tenant)\b/i.test(corpus);
}

function featureListHasRbac(featureList) {
  return /\b(role|rbac|permission|admin|access control)\b/i.test(featureList);
}

const ASSOC_CAPABILITY_RE =
  /\b(map|mapping|mapped|assign|assignment|enroll|enrollment|link|linking|relat(?:e|ion|ionship)|associat|membership|attach|join|roster|allocat|bind|connect|subscribe|invite|grant|pair|belong|register\s+for|add\s+\w+\s+to|remove\s+\w+\s+from)\b/i;
const PLATFORM_FEATURE_RE =
  /\b(auth|login|logout|sign.?in|sign.?up|password|forgot|session|oauth|rbac|permission|access control|design.?system|scaffold|foundation|observability|monitoring|ci\/?cd|deploy|hosting)\b/i;
const ENTITY_CRUD_RE = /\b(manage|management|master\s*data|crud|directory|registry|catalog|administer)\b/i;
const WORKFLOW_CAPABILITY_RE =
  /\b(approv|reject|publish|unpublish|submit|fulfill|cancel|withdraw|transfer|status|lifecycle|workflow|state\s*machine|draft|pending|complete[ds]?|check.?out|check.?in|book|schedule|invoice|refund|promote|demote)\b/i;
const SURFACE_CAPABILITY_RE =
  /\b(list|search|filter|sort|browse|directory|index|pagination|empty\s*state|find)\b/i;
const REPORTING_SIGNAL_RE = /\b(dashboard|report|reports|analytics|metrics|kpi|insight)\b/i;
const PROFILE_BASELINE_CHECKS = {
  'data-platform': [
    { re: /\b(ingest|pipeline|etl|elt)\b/i, label: 'idempotent ingest / pipeline' },
    { re: /\b(quality|checksum|freshness|row.?count|schema.?contract)\b/i, label: 'data quality / freshness checks' },
  ],
  integration: [
    { re: /\b(webhook|inbound|signature\s*verif)/i, label: 'webhook receiver + signature verify' },
    { re: /\b(retry|idempoten|resilience|dead.?letter|contract\s*test)/i, label: 'outbound retry / idempotency / contract tests' },
  ],
};

/** Parse F-id titles from FEATURE_LIST.md (tables, bullets, bold). */
export function parseFeatureListEntries(featureList) {
  const entries = [];
  if (!featureList) return entries;
  const seen = new Set();
  const patterns = [
    /^\s*\|\s*F(\d+)\s*\|\s*([^|]+)\|/gim,
    /^\s*[-*]\s*\*?\*?F(\d+)\*?\*?\s*[—–\-:|]\s*\*?\*?(.+?)(?:\*?\*?)\s*$/gim,
    /^\s*\*?\*?F(\d+)\*?\*?\s*[—–\-:]\s*\*?\*?(.+?)(?:\*?\*?)\s*$/gim,
  ];
  for (const re of patterns) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(featureList)) !== null) {
      const id = `F${m[1]}`;
      const title = String(m[2] || '')
        .replace(/\*\*/g, '')
        .replace(/`/g, '')
        .trim();
      if (!title || seen.has(id)) continue;
      seen.add(id);
      entries.push({ id, title, n: Number(m[1]) });
    }
  }
  return entries.sort((a, b) => a.n - b.n);
}

function isFoundationFeature(entry) {
  return entry.n === 1 || /\b(foundation|scaffold|project scaffold)\b/i.test(entry.title);
}

function isAssociationCapability(title) {
  return ASSOC_CAPABILITY_RE.test(title);
}

function isWorkflowCapability(title) {
  return WORKFLOW_CAPABILITY_RE.test(title);
}

function isSurfaceCapability(title) {
  return SURFACE_CAPABILITY_RE.test(title);
}

function isEntityLikeFeature(title) {
  if (
    PLATFORM_FEATURE_RE.test(title) ||
    isAssociationCapability(title) ||
    isWorkflowCapability(title) ||
    REPORTING_SIGNAL_RE.test(title)
  ) {
    return false;
  }
  if (ENTITY_CRUD_RE.test(title)) return true;
  const words = title
    .replace(/[^a-zA-Z0-9\s-]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words.length >= 1 && words.length <= 4;
}

/** Extract a ## Heading body from FEATURE_LIST. */
export function extractFeatureListSection(featureList, heading) {
  if (!featureList) return null;
  const esc = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const start = featureList.search(new RegExp(`^##\\s*${esc}\\s*$`, 'im'));
  if (start < 0) return null;
  const afterHeading = featureList.indexOf('\n', start);
  if (afterHeading < 0) return '';
  const rest = featureList.slice(afterHeading + 1);
  const next = rest.search(/^##\s/m);
  return (next < 0 ? rest : rest.slice(0, next)).trim();
}

export function extractDomainAssociationsSection(featureList) {
  return extractFeatureListSection(featureList, 'Domain associations');
}

function featureListSectionValid(body, { headerSkipRe } = {}) {
  if (!body) return { ok: false, reason: 'empty' };
  if (/^(none|deferred)\b/i.test(body) && body.length >= 20) {
    return { ok: true, kind: body.slice(0, 6).toLowerCase().startsWith('none') ? 'none' : 'deferred' };
  }
  const rows = body
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^\|/.test(l) && !/^\|\s*-+/.test(l) && !(headerSkipRe && headerSkipRe.test(l)));
  if (!rows.length) return { ok: false, reason: 'no table rows' };
  const resolved = rows.filter((r) =>
    /\|\s*(?:F\d+|OUT_OF_SCOPE|OPEN_QUESTION|Deferred|PRD\s*ACs?)\b/i.test(r)
  );
  if (!resolved.length) {
    return {
      ok: false,
      reason: 'rows lack Resolution (F-id / OUT_OF_SCOPE / OPEN_QUESTION / Deferred / PRD ACs)',
    };
  }
  return { ok: true, kind: 'table', rowCount: resolved.length };
}

function discoveryPassDone(statusText, ...keys) {
  for (const key of keys) {
    const v = phaseField(statusText, 'discovery', key) ?? '';
    if (['done', 'true', 'approved'].includes(v)) return true;
  }
  return false;
}

function pushSectionGap(gaps, {
  label,
  sectionBody,
  missingMsg,
  invalidPrefix,
  headerSkipRe,
  noneForbiddenMsg,
}) {
  if (sectionBody == null) {
    gaps.push(missingMsg);
    return;
  }
  const valid = featureListSectionValid(sectionBody, { headerSkipRe });
  if (!valid.ok) {
    gaps.push(`${invalidPrefix} — ${valid.reason}`);
  } else if (valid.kind === 'none' && noneForbiddenMsg) {
    gaps.push(noneForbiddenMsg);
  }
}

/**
 * Domain association gaps — entity joins must be F-ids or explicit deferral.
 */
export function scanDomainAssociationGaps(statusText) {
  const featureList = readGothamDoc('FEATURE_LIST.md') ?? '';
  const gaps = [];
  const entries = parseFeatureListEntries(featureList).filter((e) => !isFoundationFeature(e));
  if (entries.length < 2) {
    return { gaps: [], product_count: entries.length, entity_like: [], association_features: [] };
  }

  const entityLike = entries.filter((e) => isEntityLikeFeature(e.title));
  const assocFeatures = entries.filter((e) => isAssociationCapability(e.title));
  const sectionBody = extractFeatureListSection(featureList, 'Domain associations');
  const noneForbidden =
    entityLike.length >= 2 && assocFeatures.length === 0
      ? `Domain association pass: entity-like features (${entityLike
          .slice(0, 5)
          .map((e) => e.title)
          .join(', ')}) claim None with no map/assign/enroll/link F-id — propose association features or park ASSOC-* in OPEN_QUESTIONS`
      : null;

  pushSectionGap(gaps, {
    label: 'Domain associations',
    sectionBody,
    missingMsg:
      'Domain association pass: FEATURE_LIST needs ## Domain associations (table of entity joins → F-id, or None/Deferred with rationale) when ≥2 product features',
    invalidPrefix: 'Domain association pass: ## Domain associations invalid',
    headerSkipRe: /\bentity\s*a\b/i,
    noneForbiddenMsg: noneForbidden,
  });

  if (!discoveryPassDone(statusText, 'association_pass', 'domain_completeness_pass') && phaseIsDone(statusText, 'discovery')) {
    gaps.push(
      'phases.discovery.association_pass (or domain_completeness_pass) must be done — complete domain association pass before PRD'
    );
  }

  return {
    gaps: gaps.slice(0, 5),
    product_count: entries.length,
    entity_like: entityLike.map((e) => e.title),
    association_features: assocFeatures.map((e) => e.title),
  };
}

/** Lifecycle / multi-step workflow gaps. */
export function scanDomainWorkflowGaps(statusText) {
  const featureList = readGothamDoc('FEATURE_LIST.md') ?? '';
  const desc = statusText.match(/^\s+description:\s*"?([^"\n]+)/m)?.[1] ?? '';
  const gaps = [];
  const entries = parseFeatureListEntries(featureList).filter((e) => !isFoundationFeature(e));
  const entityLike = entries.filter((e) => isEntityLikeFeature(e.title));
  const workflowFeatures = entries.filter((e) => isWorkflowCapability(e.title));
  // Titles + project description only — do not scan section rationales ("None — no approve…")
  const signalCorpus = `${desc}\n${entries.map((e) => e.title).join('\n')}`;
  const lifecycleSignal = WORKFLOW_CAPABILITY_RE.test(signalCorpus);
  if (entries.length < 2 && !lifecycleSignal) return { gaps: [] };

  const sectionBody = extractFeatureListSection(featureList, 'Domain workflows');
  const noneForbidden =
    lifecycleSignal && workflowFeatures.length === 0
      ? 'Domain workflow pass: lifecycle/status signals in brief/FEATURE_LIST claim None with no approve/submit/publish/cancel (etc.) F-id — propose workflow features or park FLOW-* in OPEN_QUESTIONS'
      : null;

  pushSectionGap(gaps, {
    sectionBody,
    missingMsg:
      'Domain workflow pass: FEATURE_LIST needs ## Domain workflows (states/steps → F-id, or None/Deferred with rationale) when ≥2 product features or lifecycle signals',
    invalidPrefix: 'Domain workflow pass: ## Domain workflows invalid',
    headerSkipRe: /\bentity\b.*\bstates?\b|\bconcept\b/i,
    noneForbiddenMsg: noneForbidden,
  });

  if (
    !discoveryPassDone(statusText, 'workflow_pass', 'domain_completeness_pass') &&
    phaseIsDone(statusText, 'discovery') &&
    (entries.length >= 2 || lifecycleSignal)
  ) {
    gaps.push('phases.discovery.workflow_pass (or domain_completeness_pass) must be done before PRD');
  }
  return { gaps: gaps.slice(0, 5) };
}

/** List / search / filter surfaces for entity-like features. */
export function scanEntitySurfaceGaps(statusText) {
  const featureList = readGothamDoc('FEATURE_LIST.md') ?? '';
  const gaps = [];
  const entries = parseFeatureListEntries(featureList).filter((e) => !isFoundationFeature(e));
  const entityLike = entries.filter((e) => isEntityLikeFeature(e.title));
  if (!entityLike.length) return { gaps: [] };

  const surfaceFeatures = entries.filter((e) => isSurfaceCapability(e.title));
  const sectionBody = extractFeatureListSection(featureList, 'Entity surfaces');
  const titlesCoverList = entityLike.some((e) => SURFACE_CAPABILITY_RE.test(e.title));
  const noneForbidden =
    !titlesCoverList &&
    surfaceFeatures.length === 0 &&
    entityLike.length >= 1
      ? `Entity surface pass: entity-like features (${entityLike
          .slice(0, 5)
          .map((e) => e.title)
          .join(', ')}) claim None with no list/search/filter capability — add surfaces (or PRD ACs resolution) or park SURF-* in OPEN_QUESTIONS`
      : null;

  pushSectionGap(gaps, {
    sectionBody,
    missingMsg:
      'Entity surface pass: FEATURE_LIST needs ## Entity surfaces (list/search/filter/empty → F-id or PRD ACs, or None/Deferred) when entity-like features exist',
    invalidPrefix: 'Entity surface pass: ## Entity surfaces invalid',
    headerSkipRe: /^\|\s*entity\s*\|/i,
    noneForbiddenMsg: noneForbidden,
  });

  if (
    !discoveryPassDone(statusText, 'surface_pass', 'domain_completeness_pass') &&
    phaseIsDone(statusText, 'discovery')
  ) {
    gaps.push('phases.discovery.surface_pass (or domain_completeness_pass) must be done before PRD');
  }
  return { gaps: gaps.slice(0, 5) };
}

/** Role → action matrix when roles are implied. */
export function scanRoleActionGaps(statusText) {
  const featureList = readGothamDoc('FEATURE_LIST.md') ?? '';
  const constraints = readGothamDoc('CONSTRAINTS.md') ?? '';
  const desc = statusText.match(/^\s+description:\s*"?([^"\n]+)/m)?.[1] ?? '';
  const corpus = `${desc}\n${constraints}\n${featureList}`;
  if (!briefImpliesRoles(corpus)) return { gaps: [] };

  const gaps = [];
  const sectionBody = extractFeatureListSection(featureList, 'Role actions');
  pushSectionGap(gaps, {
    sectionBody,
    missingMsg:
      'Role-action pass: roles/permissions in brief — FEATURE_LIST needs ## Role actions (role → can/cannot → F-id, or None/Deferred with rationale)',
    invalidPrefix: 'Role-action pass: ## Role actions invalid',
    headerSkipRe: /^\|\s*role\s*\|/i,
    noneForbiddenMsg: null,
  });

  if (
    !discoveryPassDone(statusText, 'role_action_pass', 'domain_completeness_pass') &&
    phaseIsDone(statusText, 'discovery')
  ) {
    gaps.push('phases.discovery.role_action_pass (or domain_completeness_pass) must be done before PRD');
  }
  return { gaps: gaps.slice(0, 5) };
}

/** Dashboard / reports need a data source resolution. */
export function scanReportingGaps(statusText) {
  const featureList = readGothamDoc('FEATURE_LIST.md') ?? '';
  const desc = statusText.match(/^\s+description:\s*"?([^"\n]+)/m)?.[1] ?? '';
  const corpus = `${desc}\n${featureList}`;
  if (!REPORTING_SIGNAL_RE.test(corpus)) return { gaps: [] };

  const gaps = [];
  const sectionBody = extractFeatureListSection(featureList, 'Reporting & analytics');
  const hasReportFeature = parseFeatureListEntries(featureList).some((e) =>
    REPORTING_SIGNAL_RE.test(e.title)
  );
  const noneForbidden =
    hasReportFeature
      ? 'Reporting pass: dashboard/report feature exists but ## Reporting & analytics claims None — name data source / events F-id or defer with OPEN_QUESTION'
      : null;

  pushSectionGap(gaps, {
    sectionBody,
    missingMsg:
      'Reporting pass: dashboard/report/analytics signal — FEATURE_LIST needs ## Reporting & analytics (surface → data source → F-id, or None/Deferred)',
    invalidPrefix: 'Reporting pass: ## Reporting & analytics invalid',
    headerSkipRe: /^\|\s*surface\s*\|/i,
    noneForbiddenMsg: noneForbidden,
  });
  return { gaps: gaps.slice(0, 5) };
}

/** Aggregate domain completeness scans (associations + workflows + surfaces + roles + reporting). */
export function scanDomainCompletenessGaps(statusText) {
  const tier = inferDeliveryTier({
    statusText,
    track: yamlNestedVal(statusText, 'project', 'track') ?? 'gotham',
    featureCount: parseFeatures(statusText).length,
  });
  if (tier === 'micro' || tier === 'nano') {
    return { gaps: [], skipped: true, reason: `${tier} delivery — domain completeness light pass only` };
  }
  const gaps = [];
  for (const scan of [
    scanDomainAssociationGaps,
    scanDomainWorkflowGaps,
    scanEntitySurfaceGaps,
    scanRoleActionGaps,
    scanReportingGaps,
  ]) {
    for (const g of scan(statusText).gaps) gaps.push(g);
  }
  return { gaps: gaps.slice(0, 10) };
}

/** PRD edge-case harvest gaps for non-F1 features. */
export function scanPrdEdgeCaseGaps(statusText) {
  const gaps = [];
  const features = parseFeatures(statusText);
  for (const f of features) {
    if (f.id === 'F1') continue;
    const prd = findPrdPath(f.id);
    if (!prd) continue;
    const edgeQ = validatePrdEdgeCaseHarvest(prd);
    if (!edgeQ.ok) {
      gaps.push(`${f.id}: edge-case harvest — ${edgeQ.issues[0]}`);
    }
  }
  return { gaps: gaps.slice(0, 8) };
}

/** Live/realtime/broadcast architecture signals (Fox REALTIME_ARCH scan). */
export const REALTIME_ARCH_SIGNAL_RE =
  /\b(live\s*(?:chat|commentary|stream|session|feed|room)|real[- ]?time|websocket|sse\b|server[- ]sent|broadcast|fan[- ]?out|push\s*notification|message\s*bus|kafka|redis\s*pub|commentary\s*session|chat\s*room|typing\s*indicator|presence)\b/i;

export const FANOUT_ARCH_SIGNAL_RE =
  /\b(broadcast|notify\s*(?:all|every)|mass\s*(?:notification|email|push)|announcement|fan[- ]?out|\d+\s*(?:k|thousand)\s*(?:users|recipients|subscribers))\b/i;

export function inferArchitectureClass(corpus) {
  if (FANOUT_ARCH_SIGNAL_RE.test(corpus)) return 'fan-out';
  if (REALTIME_ARCH_SIGNAL_RE.test(corpus)) return 'realtime';
  return 'crud';
}

export function corpusHasHotArchitectureFeatures(statusText = '') {
  const featureList = readGothamDoc('FEATURE_LIST.md') ?? '';
  const nfr = readGothamDoc('NFR.md') ?? '';
  const corpus = `${featureList}\n${nfr}\n${statusText}`;
  if (REALTIME_ARCH_SIGNAL_RE.test(corpus) || FANOUT_ARCH_SIGNAL_RE.test(corpus)) return true;
  for (const f of parseFeatures(statusText)) {
    if (f.id === 'F1') continue;
    const prd = findPrdPath(f.id);
    const prdText = prd && existsSync(prd) ? readFileSync(prd, 'utf8') : '';
    if (inferArchitectureClass(`${featureList}\n${prdText}`) !== 'crud') return true;
  }
  return false;
}

function featureCorpusForId(fid, statusText) {
  const featureList = readGothamDoc('FEATURE_LIST.md') ?? '';
  const prd = findPrdPath(fid);
  const prdText = prd && existsSync(prd) ? readFileSync(prd, 'utf8') : '';
  return `${featureList}\n${prdText}\n${statusText}`;
}

export function hotFeaturesFromStatus(statusText) {
  const hot = [];
  for (const f of parseFeatures(statusText)) {
    if (f.id === 'F1') continue;
    const cls = inferArchitectureClass(featureCorpusForId(f.id, statusText));
    if (cls !== 'crud') hot.push({ id: f.id, class: cls });
  }
  return hot;
}

function hasFnArchitectureDoc(fid) {
  const dir = join(root, 'gothamFiles/docs/features');
  if (!existsSync(dir)) return false;
  const needle = fid.toLowerCase();
  for (const name of readdirSync(dir)) {
    if (!/architecture/i.test(name)) continue;
    if (name.toLowerCase().includes(needle)) return true;
  }
  return false;
}

/** NFR capacity profile when hot architecture features exist. */
export function scanCapacityProfileGaps(statusText) {
  const gaps = [];
  if (!corpusHasHotArchitectureFeatures(statusText)) return { gaps: [] };
  const nfr = readGothamDoc('NFR.md') ?? '';
  const featureList = readGothamDoc('FEATURE_LIST.md') ?? '';
  if (!/##\s*capacity profile/i.test(nfr)) {
    gaps.push(
      'NFR.md missing ## Capacity profile — required when FEATURE_LIST has live/realtime/broadcast features'
    );
  }
  if (!/peak concurrent/i.test(nfr) || /\[(?:answer|TBD|TODO)\]/i.test(nfr)) {
    gaps.push('NFR.md Scale — Peak concurrent sessions required for hot-path features');
  }
  if (!/hot[- ]?path|messages?\s*\/\s*sec|write rate|msg\/s|events?\s*\/\s*min/i.test(nfr)) {
    gaps.push('NFR.md — hot-path write rate (messages/sec or events/min) required for realtime/broadcast features');
  }
  if (
    hotFeaturesFromStatus(statusText).length > 0 &&
    !/##\s*feature architecture signals/i.test(featureList)
  ) {
    gaps.push(
      'FEATURE_LIST.md missing ## Feature architecture signals — tag each hot F-id with architecture_class'
    );
  }
  return { gaps: gaps.slice(0, 5) };
}

/** PRD architecture class + non-functional sections for hot features. */
export function scanPrdArchitectureClassGaps(statusText) {
  const gaps = [];
  for (const hf of hotFeaturesFromStatus(statusText)) {
    const prd = findPrdPath(hf.id);
    if (!prd) continue;
    const prdText = readFileSync(prd, 'utf8');
    if (!/##\s*architecture class/i.test(prdText)) {
      gaps.push(`${hf.id}: PRD missing ## Architecture class (${hf.class} detected)`);
    }
    if (!/##\s*non-functional/i.test(prdText)) {
      gaps.push(`${hf.id}: PRD missing ## Non-functional for ${hf.class} feature`);
    }
  }
  return { gaps: gaps.slice(0, 8) };
}

/** ARCHITECTURE.md feature registry + infra manifest for hot paths. */
export function scanFeatureArchitectureRegistryGaps(statusText) {
  const gaps = [];
  const hot = hotFeaturesFromStatus(statusText);
  if (hot.length === 0) return { gaps: [] };
  const architecture = readGothamDoc('ARCHITECTURE.md') ?? '';
  if (!/##\s*feature architecture registry/i.test(architecture)) {
    gaps.push(
      'ARCHITECTURE.md missing ## Feature architecture registry — required for realtime/fan-out features'
    );
    return { gaps };
  }
  const registry = architecture.split(/##\s*feature architecture registry/i)[1]?.split(/^##\s/m)[0] ?? '';
  for (const hf of hot) {
    if (!new RegExp(`\\b${hf.id}\\b`, 'i').test(registry)) {
      gaps.push(`${hf.id}: missing from Feature architecture registry`);
      continue;
    }
    const row = registry.match(new RegExp(`\\|\\s*${hf.id}\\s*\\|([^\\n]+)`, 'i'))?.[1] ?? '';
    const cells = row.split('|').map((c) => c.trim());
    const writePath = cells[2] ?? '';
    const readPath = cells[3] ?? '';
    const adrRef = cells[4] ?? '';
    const loadTest = cells[5] ?? '';
    if (!writePath || /^(tbd|unknown|\[.*\])$/i.test(writePath)) {
      if (!hasFnArchitectureDoc(hf.id)) {
        gaps.push(`${hf.id}: registry Write path empty/TBD — complete row or add FN-architecture.md`);
      }
    }
    if (!readPath || /^(tbd|unknown|\[.*\])$/i.test(readPath)) {
      gaps.push(`${hf.id}: registry Read path empty/TBD`);
    }
    if (
      hf.class === 'fan-out' &&
      /sync\s*db|postgres\s*insert|direct\s*db\s*write/i.test(writePath) &&
      !/adr|justif|spike/i.test(registry)
    ) {
      gaps.push(`${hf.id}: fan-out cannot use sync DB-per-message write path without ADR justification`);
    }
    const adrMatch = adrRef.match(/ADR-\d+/i);
    if (adrMatch) {
      const adrGlob = join(root, 'gothamFiles/docs/adr');
      const adrFile = existsSync(adrGlob)
        ? readdirSync(adrGlob).find((n) => n.toLowerCase().startsWith(adrMatch[0].toLowerCase()))
        : null;
      if (!adrFile) {
        gaps.push(`${hf.id}: registry references ${adrMatch[0]} but gothamFiles/docs/adr/${adrMatch[0]}-*.md missing`);
      }
    }
    const loadMatch = loadTest.match(/tests\/load\/[^\s|]+\.(?:js|yml|yaml|ts)/i);
    if (loadMatch && !existsSync(join(root, loadMatch[0]))) {
      gaps.push(`${hf.id}: load test stub ${loadMatch[0]} referenced in registry but missing on disk`);
    }
  }
  if (
    /redis|kafka|nats|queue|worker|message\s*bus/i.test(architecture) &&
    !existsSync(join(root, 'gothamFiles/docs/INFRA-MANIFEST.yml'))
  ) {
    gaps.push('INFRA-MANIFEST.yml missing — required when registry uses Redis/queue/workers/message bus');
  }
  return { gaps: gaps.slice(0, 10) };
}

/** SCALING-FORECAST.md when devops + NFR scale captured — engineering-gates §21b */
export function scanScalingForecastGaps(statusText) {
  const gaps = [];
  if (!devOpsRequiredFromStatus(statusText)) return { gaps: [] };
  const nfr = readGothamDoc('NFR.md') ?? '';
  const hasScale =
    (/target prod users|prod_users_12mo|peak concurrent/i.test(nfr) &&
      !/\[(?:answer|TBD|TODO)\]/i.test(nfr)) ||
    /##\s*capacity profile/i.test(nfr);
  if (!hasScale) return { gaps: [] };
  const forecastPath = join(root, 'gothamFiles/docs/SCALING-FORECAST.md');
  if (!existsSync(forecastPath)) {
    gaps.push(
      'SCALING-FORECAST.md missing — forward phase roadmap (Lambda→ECS, cache, queue, Kafka) with cost deltas'
    );
    return { gaps };
  }
  const q = validateScalingForecastQuality(forecastPath, { devopsRequired: true });
  for (const issue of q.issues.slice(0, 2)) gaps.push(issue);
  return { gaps: gaps.slice(0, 3) };
}

/**
 * Clarify coverage: high-risk spike flags, external integrations vs CONSTRAINTS.
 */
export function scanClarifyCoverageGaps(statusText) {
  const gaps = [];
  const featureList = readGothamDoc('FEATURE_LIST.md') ?? '';
  const constraints = readGothamDoc('CONSTRAINTS.md') ?? '';
  const nfr = readGothamDoc('NFR.md') ?? '';
  const outOfScope = readGothamDoc('OUT_OF_SCOPE.md') ?? '';
  const features = parseFeatures(statusText);

  for (const f of features) {
    if (f.risk !== 'high') continue;
    const hasSpike =
      f.flags.spike ||
      !!spikePath(f.id) ||
      new RegExp(`${f.id}[^\\n]{0,80}\\bspike\\b`, 'i').test(featureList) ||
      new RegExp(`\\bspike\\b[^\\n]{0,40}${f.id}`, 'i').test(featureList);
    if (!hasSpike) {
      gaps.push(`${f.id}: risk high with no spike flag/doc — mark spike in FEATURE_LIST / yaml or lower risk`);
    }
  }

  const integrationHints = [
    { re: /\b(oauth|sso|openid|auth0|okta|cognito)\b/i, need: /\b(oauth|sso|openid|auth0|okta|cognito|identity\s*provider)\b/i, label: 'OAuth/SSO provider' },
    { re: /\b(stripe|paypal|braintree|payment\s*gateway)\b/i, need: /\b(stripe|paypal|braintree|payment)\b/i, label: 'payment provider' },
    { re: /\b(s3|gcs|azure\s*blob|object\s*storage|file\s*upload|bucket)\b/i, need: /\b(s3|gcs|blob|bucket|object\s*storage|upload|storage)\b/i, label: 'file/object storage' },
    { re: /\b(sendgrid|ses|mailgun|postmark|smtp|email\s*provider)\b/i, need: /\b(sendgrid|ses|mailgun|postmark|smtp|email)\b/i, label: 'email provider' },
  ];
  const flCorpus = `${featureList}\n${statusText}`;
  const declared = `${constraints}\n${nfr}\n${outOfScope}`;
  for (const hint of integrationHints) {
    if (hint.re.test(flCorpus) && !hint.need.test(declared)) {
      gaps.push(
        `External integration: ${hint.label} implied in FEATURE_LIST but not declared in CONSTRAINTS/NFR/OUT_OF_SCOPE`
      );
    }
  }

  if (/\bpii\s*collected:\s*y\b/i.test(nfr) || /\b(gdpr|hipaa|soc\s*2)\b/i.test(nfr)) {
    const auditOk =
      /\b(audit\s*log|audit\s*trail|soft.?delete|deleted_at|data\s*retention)\b/i.test(featureList) ||
      /\b(audit|soft.?delete|retention)\b/i.test(outOfScope) ||
      extractFeatureListSection(featureList, 'Compliance & audit') != null;
    if (!auditOk) {
      gaps.push(
        'Compliance signal in NFR — FEATURE_LIST needs audit/soft-delete/retention F-id, ## Compliance & audit section, or OUT_OF_SCOPE deferral'
      );
    }
  }

  for (const g of scanCapacityProfileGaps(statusText).gaps) gaps.push(g);
  for (const g of scanPrdArchitectureClassGaps(statusText).gaps) gaps.push(g);

  return { gaps: gaps.slice(0, 10) };
}

function domainAssociationPassDone(statusText, featureList) {
  return scanDomainAssociationGaps(statusText).gaps.length === 0;
}

function domainCompletenessChecklistDone(statusText) {
  return scanDomainCompletenessGaps(statusText).gaps.length === 0;
}

/** Platform baseline gaps — auth, RBAC, profile baselines, design_system */
export function scanPlatformBaselineGaps(statusText) {
  const nfr = readGothamDoc('NFR.md');
  const constraints = readGothamDoc('CONSTRAINTS.md');
  const featureList = readGothamDoc('FEATURE_LIST.md');
  const outOfScope = readGothamDoc('OUT_OF_SCOPE.md') ?? '';
  const desc = statusText.match(/^\s+description:\s*"?([^"\n]+)/m)?.[1] ?? '';
  const corpus = `${desc}\n${constraints}\n${featureList}`;
  const coverCorpus = `${featureList}\n${outOfScope}`;
  const profile = inferWorkflowProfile({ statusText, description: desc, constraints, nfr, featureList });
  const deliveryTier = inferDeliveryTier({ statusText, featureCount: parseFeatures(statusText).length });
  const gaps = [];

  if (deliveryTier !== 'micro' && profile.requires_auth_feature && featureList && !featureListHasAuth(featureList)) {
    gaps.push(
      `Platform baseline (${profile.profile}): FEATURE_LIST needs auth feature (login, forgot password, session) — or NFR Authentication: none + OUT_OF_SCOPE rationale`
    );
  }
  if (deliveryTier !== 'micro' && briefImpliesRoles(corpus) && featureList && !featureListHasRbac(featureList)) {
    gaps.push('Roles/permissions in brief but no RBAC/admin feature in FEATURE_LIST');
  }

  const profileChecks = PROFILE_BASELINE_CHECKS[profile.profile] ?? [];
  for (const check of profileChecks) {
    if (!check.re.test(coverCorpus)) {
      gaps.push(
        `Platform baseline (${profile.profile}): FEATURE_LIST/OUT_OF_SCOPE missing ${check.label}`
      );
    }
  }

  const designStatus = phaseField(statusText, 'design_system', 'status') ?? 'pending';
  const phase = statusText.match(/^current_phase:\s*(\S+)/m)?.[1] ?? 'discovery';
  if (
    profile.requires_design_system === true &&
    phase === 'feature_loop' &&
    designStatus !== 'done' &&
    designStatus !== 'skipped'
  ) {
    gaps.push(
      `Profile ${profile.profile} requires design_system (DESIGN.md, DESIGN-TOKENS.md) before feature_loop — or mark phases.design_system.status: skipped with reason`
    );
  }

  return { gaps: gaps.slice(0, 6), profile };
}

function checklistItem(id, label, done, required = true) {
  return { id, label, done: !!done, required };
}

/** Profile-aware workflow checklist for orient + workflow-checklist.md */
export function buildWorkflowChecklist(statusText) {
  const nfr = readGothamDoc('NFR.md');
  const constraints = readGothamDoc('CONSTRAINTS.md');
  const featureListPath = join(root, 'gothamFiles/docs/FEATURE_LIST.md');
  const featureList = readGothamDoc('FEATURE_LIST.md');
  const desc = statusText.match(/^\s+description:\s*"?([^"\n]+)/m)?.[1] ?? '';
  const profile = inferWorkflowProfile({ statusText, description: desc, constraints, nfr, featureList });
  const yamlProfile = statusText.match(/^\s+workflow_profile:\s*(\S+)/m)?.[1];
  const items = [];

  const docOk = (name, min = 40) => {
    const p = join(root, 'gothamFiles/docs', name);
    return existsSync(p) && readFileSync(p, 'utf8').trim().length >= min;
  };

  items.push(
    checklistItem('discovery.feature_list', 'FEATURE_LIST.md (F1 + product features)', docOk('FEATURE_LIST.md', 20)),
    checklistItem('discovery.constraints', 'CONSTRAINTS.md', docOk('CONSTRAINTS.md')),
    checklistItem('discovery.nfr', 'NFR.md', docOk('NFR.md')),
    checklistItem('discovery.out_of_scope', 'OUT_OF_SCOPE.md', docOk('OUT_OF_SCOPE.md', 10)),
    checklistItem(
      'discovery.baseline_pass',
      'Platform baseline pass (auth/RBAC/profile baselines)',
      scanPlatformBaselineGaps(statusText).gaps.length === 0
    ),
    checklistItem(
      'discovery.domain_completeness',
      'Domain completeness (associations, workflows, surfaces, roles, reporting)',
      domainCompletenessChecklistDone(statusText)
    ),
    checklistItem('discovery.done', 'Discovery phase complete', phaseIsDone(statusText, 'discovery'))
  );
  items.push(
    checklistItem(
      'prd.done',
      'PRDs for all features',
      phaseIsDone(statusText, 'prd') && allFeaturesHavePrd(statusText)
    ),
    checklistItem(
      'architecture.skill_plan',
      'Skill procurement plan (find commands per layer)',
      existsSync(join(root, 'gothamFiles/.gate/skill-procurement-plan.md'))
    ),
    checklistItem(
      'architecture.skill_manifest',
      'SKILL-MANIFEST.yml curated + Bruce approved',
      (() => {
        const m = parseSkillManifest();
        return m?.approved && (yamlNestedVal(statusText, 'skill_manifest', 'status') ?? '') === 'approved';
      })()
    ),
    checklistItem(
      'architecture.environment_manifest',
      'ENVIRONMENT-MANIFEST.yml (MCP, plugins, rules) + Bruce approved',
      (() => {
        const m = parseEnvironmentManifest();
        return (
          m?.approved && (yamlNestedVal(statusText, 'environment_manifest', 'status') ?? '') === 'approved'
        );
      })()
    ),
    checklistItem(
      'architecture.done',
      'Architecture docs + cave PASS',
      phaseIsDone(statusText, 'architecture') &&
        architectureDocsComplete(statusText) &&
        phaseField(statusText, 'architecture', 'cave_inspection') === 'pass'
    )
  );

  if (profile.requires_design_system === true) {
    items.push(
      checklistItem(
        'design_system.done',
        'Design system (DESIGN.md, tokens) — required for this profile',
        phaseField(statusText, 'design_system', 'status') === 'done'
      )
    );
  } else if (profile.requires_design_system === 'optional') {
    items.push(
      checklistItem(
        'design_system.done',
        'Design system — optional for internal-web',
        ['done', 'skipped'].includes(phaseField(statusText, 'design_system', 'status') ?? ''),
        false
      )
    );
  }
  items.push(checklistItem('feature_loop.started', 'Feature loop (F1 scaffold first)', phaseIsDone(statusText, 'architecture') && existsSync(featureListPath)));

  const devops = devOpsRequiredFromStatus(statusText);
  if (devops) {
    const costPath = join(root, 'gothamFiles/docs/COST-MODEL.md');
    const costOk =
      existsSync(costPath) && validateCostModelQuality(costPath, { devopsRequired: true }).ok;
    items.push(
      checklistItem('architecture.cost_model', 'COST-MODEL.md (baseline + spike estimates)', costOk, true),
      checklistItem(
        'platform_ops.docs',
        'PLATFORM-OPS.md (deploy, backup, thresholds)',
        existsSync(join(root, 'gothamFiles/docs/PLATFORM-OPS.md')) &&
          validatePlatformOpsQuality(join(root, 'gothamFiles/docs/PLATFORM-OPS.md'), { devopsRequired: true }).ok,
        true
      ),
      checklistItem(
        'platform_ops.done',
        'Platform ops phase complete',
        platformOpsPhaseStatus(statusText) === 'done',
        true
      )
    );
  }

  const pendingRequired = items.filter((i) => i.required && !i.done);
  return {
    profile: yamlProfile || profile.profile,
    phase_chain: profile.phase_chain,
    baseline_features: profile.baseline_features,
    items,
    pending_required: pendingRequired.map((i) => i.id),
  };
}

export function writeWorkflowChecklistArtifact(statusText) {
  const checklist = buildWorkflowChecklist(statusText);
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  const lines = [
    `# Workflow checklist — ${new Date().toISOString().slice(0, 10)}`,
    '',
    `**Profile:** ${checklist.profile}`,
    `**Phase chain:** ${checklist.phase_chain.join(' → ')}`,
    '',
  ];
  if (checklist.baseline_features.length) {
    lines.push('**Baseline features (propose if missing):**', ...checklist.baseline_features.map((b) => `- ${b}`), '');
  }
  lines.push('## Items', '');
  for (const item of checklist.items) {
    const mark = item.done ? '[x]' : '[ ]';
    const req = item.required ? '' : ' *(optional)*';
    lines.push(`${mark} ${item.label}${req}`);
  }
  if (checklist.pending_required.length) {
    lines.push('', `**Pending required:** ${checklist.pending_required.join(', ')}`);
  }
  lines.push('');
  const out = join(dir, 'workflow-checklist.md');
  writeFileSync(out, `${lines.join('\n')}\n`);
  return { path: 'gothamFiles/.gate/workflow-checklist.md', ...checklist };
}

function grillWithDocsInstalled() {
  const paths = [
    join(root, '.agents/skills/grill-with-docs/SKILL.md'),
    join(root, '.cursor/skills/grill-with-docs/SKILL.md'),
    join(homedir(), '.agents/skills/grill-with-docs/SKILL.md'),
    join(homedir(), '.cursor/skills/grill-with-docs/SKILL.md'),
  ];
  return paths.some((p) => existsSync(p));
}

const WORKFLOW_OVERRIDE_VALUES = new Set(['pending', 'done', 'skip']);
const WORKFLOW_OVERRIDE_KEYS = new Set(['vicki_research', 'harper_prfaq', 'grill', 'tower_review']);

function workflowStepState(statusText, key) {
  const value = phaseField(statusText, 'discovery', key);
  if (value === 'true') return 'done';
  if (value === 'skipped') return 'skip';
  return value;
}

function readWorkflowTrackOverrides(statusText) {
  const overrides = {};
  for (const key of WORKFLOW_OVERRIDE_KEYS) {
    const value = workflowStepState(statusText, key);
    if (WORKFLOW_OVERRIDE_VALUES.has(value)) overrides[key] = value;
  }
  return overrides;
}

function updatePhaseFieldText(text, phase, key, value) {
  const phasesMatch = text.match(/^phases:\s*$/m);
  if (!phasesMatch || phasesMatch.index == null) {
    return `${text.trimEnd()}\n\nphases:\n  ${phase}:\n    ${key}: ${value}\n`;
  }
  const phasesStart = phasesMatch.index + phasesMatch[0].length;
  const tail = text.slice(phasesStart);
  const endOffset = tail.search(/^(?:current_phase|current_feature|milestones|features):/m);
  const phasesEnd = endOffset < 0 ? text.length : phasesStart + endOffset;
  const phasesBlock = text.slice(phasesStart, phasesEnd);
  const phaseMatch = phasesBlock.match(new RegExp(`^  ${phase}:\\s*$`, 'm'));
  if (!phaseMatch || phaseMatch.index == null) {
    return `${text.slice(0, phasesEnd).trimEnd()}\n  ${phase}:\n    ${key}: ${value}\n${text.slice(phasesEnd)}`;
  }
  const phaseStart = phasesStart + phaseMatch.index + phaseMatch[0].length;
  const afterPhase = text.slice(phaseStart, phasesEnd);
  const nextPhaseOffset = afterPhase.search(/^  \S[^:\n]*:\s*$/m);
  const phaseEnd = nextPhaseOffset < 0 ? phasesEnd : phaseStart + nextPhaseOffset;
  const phaseBody = text.slice(phaseStart, phaseEnd);
  const field = new RegExp(`^(\\s{4}${key}:\\s*).*$`, 'm');
  if (field.test(phaseBody)) {
    return `${text.slice(0, phaseStart)}${phaseBody.replace(field, `$1${value}`)}${text.slice(phaseEnd)}`;
  }
  return `${text.slice(0, phaseEnd).trimEnd()}\n    ${key}: ${value}\n${text.slice(phaseEnd)}`;
}

function updateTopLevelSectionFields(text, section, fields) {
  const sectionMatch = text.match(new RegExp(`^${section}:\\s*$`, 'm'));
  if (!sectionMatch || sectionMatch.index == null) {
    const body = Object.entries(fields).map(([key, value]) => `  ${key}: ${value}`).join('\n');
    return `${text.trimEnd()}\n\n${section}:\n${body}\n`;
  }
  const start = sectionMatch.index + sectionMatch[0].length;
  const tail = text.slice(start);
  const nextOffset = tail.search(/^[a-z_][a-z0-9_]*:\s*(?:$|[^\s])/m);
  const end = nextOffset < 0 ? text.length : start + nextOffset;
  let body = text.slice(start, end);
  for (const [key, value] of Object.entries(fields)) {
    const field = new RegExp(`^(\\s{2}${key}:\\s*).*$`, 'm');
    body = field.test(body)
      ? body.replace(field, `$1${value}`)
      : `${body.trimEnd()}\n  ${key}: ${value}\n`;
  }
  return `${text.slice(0, start)}${body}${text.slice(end)}`;
}

export function confirmDeliveryTeam(sizeInput, collaboration) {
  const size = Number(sizeInput);
  if (!Number.isInteger(size) || size < 1) {
    return { ok: false, error: 'team size must be a positive integer' };
  }
  if (!TEAM_COLLABORATION.has(collaboration)) {
    return { ok: false, error: `collaboration must be one of: ${[...TEAM_COLLABORATION].join(', ')}` };
  }
  if ((size === 1 && collaboration !== 'solo') || (size > 1 && collaboration === 'solo')) {
    return { ok: false, error: 'solo collaboration requires size 1; multi-human teams require a shared collaboration model' };
  }
  const path = join(root, 'project-status.yml');
  if (!existsSync(path)) return { ok: false, error: 'project-status.yml missing' };
  let ceremonyTier = size > 1 ? 'standard' : 'lite';
  withFileLock(path, () => {
    let updated = updateTopLevelSectionFields(readFileSync(path, 'utf8'), 'team', {
      mode: size > 1 ? 'team' : 'solo',
      size,
      confirmed: true,
      collaboration,
      parallel_work_enabled: collaboration === 'parallel_owners',
    });
    const featureCount = parseFeatures(updated).length;
    const track = yamlNestedVal(updated, 'project', 'track') ?? 'gotham';
    ceremonyTier = track === 'oracle' || featureCount > 20 ? 'enterprise' : size > 1 || featureCount > 5 ? 'standard' : 'lite';
    updated = updateTopLevelSectionFields(updated, 'project', { ceremony_tier: ceremonyTier });
    writeTextAtomic(path, updated);
  });
  return {
    ok: true,
    team: {
      mode: size > 1 ? 'team' : 'solo',
      size,
      confirmed: true,
      collaboration,
      parallel_work_enabled: collaboration === 'parallel_owners',
    },
    ceremony_tier: ceremonyTier,
  };
}

const TEAM_STATE_PATH = 'gothamFiles/.gate/team-state.json';
const TEAM_RESERVATIONS_PATH = 'gothamFiles/.gate/reservations.json';

export function detectDeveloperIdentity(name = '', email = '') {
  let gitName = '';
  let gitEmail = '';
  if (isGitRepo()) {
    const readGit = (key) => spawnSync('git', ['config', key], {
      cwd: root,
      encoding: 'utf8',
      timeout: 5000,
    });
    const nameResult = readGit('user.name');
    const emailResult = readGit('user.email');
    if (nameResult.status === 0) gitName = nameResult.stdout?.trim() ?? '';
    if (emailResult.status === 0) gitEmail = emailResult.stdout?.trim() ?? '';
  }
  const resolvedName = String(name || gitName || process.env.USERNAME || process.env.USER || 'local-developer').trim();
  const resolvedEmail = String(email || gitEmail || '').trim();
  return {
    id: createHash('sha256').update(`${resolvedName}\0${resolvedEmail}`).digest('hex').slice(0, 12),
    name: resolvedName,
    email: resolvedEmail || null,
    source: name ? 'explicit' : gitName ? 'git' : 'local',
    git_available: isGitRepo(),
  };
}

export function registerTeamDeveloper(name = '', email = '') {
  const identity = detectDeveloperIdentity(name, email);
  const path = join(root, TEAM_STATE_PATH);
  let state;
  withFileLock(path, () => {
    state = readJsonFile(path, { schema: 1, developers: [] });
    const existing = state.developers.find((item) => item.id === identity.id);
    if (existing) Object.assign(existing, identity, { last_seen_at: new Date().toISOString() });
    else state.developers.push({ ...identity, registered_at: new Date().toISOString(), last_seen_at: new Date().toISOString() });
    state.current_developer = identity.id;
    writeJsonAtomic(path, state);
  });
  return { ok: true, developer: identity, state_path: TEAM_STATE_PATH, state };
}

function activeReservations() {
  const path = join(root, TEAM_RESERVATIONS_PATH);
  const config = readAlfredConfig();
  const staleMs = configInt(config, 'reservation_stale_hours', 4) * 60 * 60 * 1000;
  const now = Date.now();
  const state = readJsonFile(path, { schema: 1, reservations: [] });
  state.reservations = state.reservations.filter((item) => {
    const at = Date.parse(item.since ?? '');
    return Number.isFinite(at) && now - at < staleMs;
  });
  return { path, state };
}

function normalizeReservationFiles(files) {
  return [...new Set((files ?? []).map((item) => String(item).trim().replace(/\\/g, '/')).filter(Boolean))]
    .filter((item) => resolveContainedRelativePath(root, item));
}

export function reserveTeamFiles({ feature, subStep, files, developer = '' }) {
  if (!isValidFeatureId(feature)) return { ok: false, error: 'valid --feature F-id required' };
  const owned = normalizeReservationFiles(files);
  if (!owned.length) return { ok: false, error: 'at least one contained --files path required' };
  const identity = registerTeamDeveloper(developer).developer;
  const { path } = activeReservations();
  let result;
  withFileLock(path, () => {
    const { state } = activeReservations();
    const conflicts = state.reservations.filter(
      (item) => item.developer_id !== identity.id && owned.includes(item.file)
    );
    if (conflicts.length) {
      result = { ok: false, conflicts };
      return;
    }
    state.reservations = state.reservations.filter(
      (item) => !(item.developer_id === identity.id && owned.includes(item.file))
    );
    const since = new Date().toISOString();
    for (const file of owned) {
      state.reservations.push({
        file,
        developer_id: identity.id,
        developer: identity.name,
        feature,
        sub_step: String(subStep ?? ''),
        since,
      });
    }
    writeJsonAtomic(path, state);
    result = { ok: true, developer: identity, reserved: owned, path: TEAM_RESERVATIONS_PATH };
  });
  return result;
}

export function releaseTeamFiles({ feature, files, developer = '' }) {
  const identity = registerTeamDeveloper(developer).developer;
  const owned = normalizeReservationFiles(files);
  const { path } = activeReservations();
  let released = [];
  withFileLock(path, () => {
    const { state } = activeReservations();
    const keep = [];
    for (const item of state.reservations) {
      const matchesOwner = item.developer_id === identity.id;
      const matchesFeature = !feature || item.feature === feature;
      const matchesFile = !owned.length || owned.includes(item.file);
      if (matchesOwner && matchesFeature && matchesFile) released.push(item.file);
      else keep.push(item);
    }
    state.reservations = keep;
    writeJsonAtomic(path, state);
  });
  return { ok: true, developer: identity, released: [...new Set(released)], path: TEAM_RESERVATIONS_PATH };
}

export function teamStatus({ developer = '' } = {}) {
  const registration = registerTeamDeveloper(developer);
  const status = readStatus();
  const team = readTeamState(status?.text ?? '');
  const registry = readJsonFile(join(root, TEAM_STATE_PATH), { schema: 1, developers: [] });
  const reservations = activeReservations().state.reservations;
  const assignments = parseFeatures(status?.text ?? '').map((feature) => ({
    feature: feature.id,
    title: yamlFeatureScalar(status?.text ?? '', feature.id, 'title') || feature.id,
    assigned_to: yamlFeatureScalar(status?.text ?? '', feature.id, 'assigned_to') || null,
    paired_with: yamlFeatureScalar(status?.text ?? '', feature.id, 'paired_with') || null,
  }));
  return {
    ok: true,
    git_available: isGitRepo(),
    current_developer: registration.developer,
    team,
    developers: registry.developers,
    assignments,
    reservations,
  };
}

export function checkTeamFileConflicts({ files, developer = '' } = {}) {
  const identity = registerTeamDeveloper(developer).developer;
  const targets = normalizeReservationFiles(files);
  const reservations = activeReservations().state.reservations;
  const conflicts = reservations.filter(
    (item) => item.developer_id !== identity.id && (!targets.length || targets.includes(item.file))
  );
  return { ok: conflicts.length === 0, developer: identity, conflicts };
}

export function writeWorkflowOverride(key, value) {
  if (!WORKFLOW_OVERRIDE_KEYS.has(key)) {
    return { ok: false, error: `unsupported workflow step "${key}"`, allowed_keys: [...WORKFLOW_OVERRIDE_KEYS] };
  }
  if (!WORKFLOW_OVERRIDE_VALUES.has(value)) {
    return { ok: false, error: `unsupported workflow value "${value}"`, allowed_values: [...WORKFLOW_OVERRIDE_VALUES] };
  }
  const path = join(root, 'project-status.yml');
  if (!existsSync(path)) return { ok: false, error: 'project-status.yml missing' };
  withFileLock(path, () => {
    const updated = updatePhaseFieldText(readFileSync(path, 'utf8'), 'discovery', key, value);
    writeTextAtomic(path, updated);
  });
  const status = readStatus();
  const ledger = status ? writeWorkflowTrackArtifact(status.text) : null;
  return { ok: true, key, value, source: 'project-status.yml', ledger: ledger?.path ?? null };
}

function projectDescription(statusText) {
  const m = statusText.match(/^\s+description:\s*"?([^"\n]+)/m);
  return (m?.[1] ?? '').trim();
}

function readSuppliedRequirementsDoc() {
  for (const name of ['SUPPLIED-REQUIREMENTS.md', 'BRUCE-REQUIREMENTS.md']) {
    const doc = readGothamDoc(name);
    if (doc && doc.trim().length >= 120) return { name, text: doc };
  }
  return null;
}

/** Gap-scan Bruce-supplied PRD / feature requirements — sufficient → optional discovery not recommended. */
export function assessRequirementsCoverage(text = '') {
  const corpus = String(text ?? '').trim();
  if (corpus.length < 200) {
    return { sufficient: false, score: 0, gaps: ['document too short for a full requirements pass'] };
  }
  const checks = {
    features: /\b(feature|F\d|user stor(?:y|ies)|must have|shall|requirement|capability)\b/i.test(corpus),
    users: /\b(user|customer|persona|role|admin|tenant|buyer|audience)\b/i.test(corpus),
    scope: /\b(out of scope|non-goal|won't|will not|v1|phase 1|milestone)\b/i.test(corpus) || corpus.length > 900,
    acceptance: /\b(acceptance|AC[\s-]?\d|given.*when|criteria|testable|shall)\b/i.test(corpus),
    constraints: /\b(stack|constraint|NFR|performance|security|scale|compliance|GDPR|HIPAA)\b/i.test(corpus),
  };
  const score = Object.values(checks).filter(Boolean).length;
  const gaps = Object.entries(checks)
    .filter(([, ok]) => !ok)
    .map(([key]) => {
      const labels = {
        features: 'named features or requirements',
        users: 'users, personas, or roles',
        scope: 'scope boundaries or v1 limits',
        acceptance: 'acceptance criteria or testable requirements',
        constraints: 'stack, NFR, or security constraints',
      };
      return labels[key] ?? key;
    });
  return {
    sufficient: score >= 4 && checks.features,
    score,
    gaps,
    checks,
  };
}

function bruceRequirementsSufficient(statusText) {
  const review = phaseField(statusText, 'discovery', 'requirements_review');
  if (review === 'sufficient') return true;
  if (review === 'gaps') return false;
  const supplied = readSuppliedRequirementsDoc();
  if (supplied) return assessRequirementsCoverage(supplied.text).sufficient;
  return false;
}

function shouldRecommendHarperPrfaq(statusText, overrides) {
  if (bruceRequirementsSufficient(statusText)) return { recommend: false, reason: null, opinion_skip: true };
  if (overrides.harper_prfaq === 'skip') return { recommend: false, reason: null };
  if (existsSync(join(root, 'gothamFiles/docs/PRFAQ.md'))) return { recommend: false, reason: null };
  const featureList = readGothamDoc('FEATURE_LIST.md');
  if (featureList && featureList.trim().length >= 20) return { recommend: false, reason: null };
  const desc = projectDescription(statusText);
  const narrative = desc.length >= 60;
  const structured =
    /\b(F\d|feature \d|must have|requirements:|user stories|acceptance criteria)\b/i.test(desc);
  if (narrative && !structured) {
    return {
      recommend: true,
      reason: 'Vision is clear but not yet forged into a product brief — Harper can draft PRFAQ',
    };
  }
  return { recommend: false, reason: null };
}

function shouldRecommendVickiResearch(statusText, overrides) {
  if (bruceRequirementsSufficient(statusText)) return { recommend: false, reason: null, opinion_skip: true };
  if (overrides.vicki_research === 'skip') return { recommend: false, reason: null };
  if (existsSync(join(root, 'gothamFiles/docs/RESEARCH.md'))) return { recommend: false, reason: null };
  const desc = projectDescription(statusText);
  const constraints = readGothamDoc('CONSTRAINTS.md') ?? '';
  const corpus = `${desc} ${constraints}`;
  const hasUsers = /\b(user|customer|tenant|audience|market|buyer|persona)\b/i.test(corpus);
  const thin = desc.length < 80 || !hasUsers;
  const newDomain =
    /\b(new domain|first time|never built|exploring|unfamiliar|don't know the market)\b/i.test(corpus);
  if (thin || newDomain) {
    const reason = thin
      ? 'Brief lacks users or market context — Vicki can investigate'
      : 'New domain — research reduces planning risk before FEATURE_LIST';
    return { recommend: true, reason };
  }
  return { recommend: false, reason: null };
}

function shouldRecommendGrill(statusText, overrides) {
  if (bruceRequirementsSufficient(statusText)) return { recommend: false, reason: null, opinion_skip: true };
  if (overrides.grill === 'skip') return { recommend: false, reason: null };
  const desc = projectDescription(statusText);
  const mode = statusText.match(/^mode:\s*(\S+)/m)?.[1] ?? detectMode();
  const vague = desc.length < 40;
  const retrofit = mode === 'RETROFIT';
  const complex =
    /\b(health|hipaa|finance|bank|multi-tenant|saas|enterprise|compliance)\b/i.test(desc) ||
    /\b(health|hipaa|finance|bank|multi-tenant|saas|enterprise|compliance)\b/i.test(
      readGothamDoc('CONSTRAINTS.md') ?? ''
    );
  if (vague || retrofit || complex) {
    const reason = vague
      ? 'Brief is still thin — domain grill sharpens terms before FEATURE_LIST'
      : retrofit
        ? 'Brownfield — grill maps existing domain language to artifacts'
        : 'Complex domain — grill reduces terminology risk before FEATURE_LIST';
    return { recommend: true, reason };
  }
  return { recommend: false, reason: null };
}

function percentDone(items) {
  const applicable = items.filter((item) => item.status !== 'skip');
  if (applicable.length === 0) return 100;
  return Math.round((applicable.filter((item) => item.status === 'done').length / applicable.length) * 100);
}

function markActive(raw) {
  let activeFound = false;
  return raw.map(({ done, skipped, blocked, ...item }) => {
    if (done) return { ...item, status: 'done' };
    if (skipped) return { ...item, status: 'skip' };
    if (blocked && !activeFound) {
      activeFound = true;
      return { ...item, status: 'blocked' };
    }
    if (!activeFound) {
      activeFound = true;
      return { ...item, status: 'in_progress' };
    }
    return { ...item, status: 'pending' };
  });
}

function planningWorkflow(statusText, overrides, projectDone = false) {
  const desc = projectDescription(statusText);
  const mode = statusText.match(/^mode:\s*(\S+)/m)?.[1] ?? detectMode();
  const featureList = readGothamDoc('FEATURE_LIST.md');
  const hasFeatureList = !!featureList && featureList.trim().length >= 20;
  const kickoffDone = phaseIsDone(statusText, 'kickoff');
  const teamState = readTeamState(statusText);
  const teamConfirmed = isGreenfieldTeamConfirmed(statusText);
  const designSourcesResolved = isDesignSourcesResolved(statusText);
  const scheduleResolved = isScheduleResolved(statusText);
  const requiresDesignSources = projectRequiresDesignSources(statusText);
  const grillState = workflowStepState(statusText, 'grill');
  const grillDone = grillState === 'done';
  const grillSkipped = grillState === 'skip' || overrides.grill === 'skip';
  const vickiState = workflowStepState(statusText, 'vicki_research');
  const vickiDone = vickiState === 'done';
  const vickiSkipped = vickiState === 'skip' || overrides.vicki_research === 'skip';
  const harperState = workflowStepState(statusText, 'harper_prfaq');
  const harperDone = harperState === 'done';
  const harperSkipped = harperState === 'skip' || overrides.harper_prfaq === 'skip';
  const towerState = workflowStepState(statusText, 'tower_review');
  const towerDone = towerState === 'done';
  const towerSkipped = towerState === 'skip' || overrides.tower_review === 'skip';
  const featureListApproved = ['done', 'approved', 'true'].includes(
    phaseField(statusText, 'discovery', 'approval') ?? ''
  );
  const discoveryDone = phaseIsDone(statusText, 'discovery');
  const installed =
    existsSync(join(root, '.gitignore')) &&
    (existsSync(join(root, '.cursor/skills/alfred/SKILL.md')) ||
      existsSync(join(root, 'scripts/alfred-fox.mjs')));
  const grillRec = shouldRecommendGrill(statusText, overrides);
  const grillRecommended = grillRec.recommend;
  const grillInstalled = grillWithDocsInstalled();
  const grillBlocked = grillRecommended && !grillInstalled && !grillDone && !grillSkipped;
  const vickiRec = shouldRecommendVickiResearch(statusText, overrides);
  const vickiRecommended = vickiRec.recommend;
  const harperRec = shouldRecommendHarperPrfaq(statusText, overrides);
  const harperRecommended = harperRec.recommend;
  const requirementsSufficient = bruceRequirementsSufficient(statusText);
  const preFeatureListReady =
    (vickiDone || vickiSkipped || !vickiRecommended) &&
    (harperDone || harperSkipped || !harperRecommended) &&
    (grillDone || grillSkipped || !grillRecommended);

  const steps = markActive([
    {
      id: 'setup',
      label: 'Install Alfred + repo hygiene (.gitignore, .cursorignore)',
      required: true,
      done: installed || projectDone,
      skipped: false,
    },
    ...(mode === 'RETROFIT'
      ? [{
          id: 'retrofit_survey',
          label: 'Map existing product and domain before planning changes',
          required: true,
          done: projectDone || workflowStepState(statusText, 'retrofit_survey') === 'done',
          skipped: false,
        }]
      : []),
    {
      id: 'idea',
      label: 'Describe the app (problem, users, stack)',
      required: true,
      done: projectDone || desc.length >= 10 || hasFeatureList,
      skipped: false,
    },
    ...(mode === 'RETROFIT'
      ? []
      : [{
          id: 'delivery_team',
          label: 'Confirm delivery-team size and collaboration model',
          required: true,
          done: projectDone || teamConfirmed,
          skipped: false,
          ...(!teamConfirmed && {
            blocked_reason: 'Bruce must confirm human count and solo, sequential, paired, or parallel ownership',
          }),
        }]),
    ...(mode === 'RETROFIT' || !requiresDesignSources
      ? []
      : [{
          id: 'design_sources',
          label: 'Design references — Figma, web URL, or explicit none',
          required: true,
          done: projectDone || designSourcesResolved,
          skipped: false,
          ...(!designSourcesResolved && {
            blocked_reason:
              'UI project — Bruce must supply Figma/web/XD URLs or say none before kickoff',
          }),
        }]),
    ...(mode === 'RETROFIT'
      ? []
      : [{
          id: 'schedule',
          label: 'Production target date — ISO date or explicit none',
          required: true,
          done: projectDone || scheduleResolved,
          skipped: false,
          ...(!scheduleResolved && {
            blocked_reason:
              'Bruce must give a go-live/production date or say none (Alfred will date milestones)',
          }),
        }]),
    {
      id: 'kickoff',
      label: `Kickoff debrief (${teamState.ceremony_tier} ceremony) — Bruce proceeds`,
      required: true,
      done: projectDone || kickoffDone,
      skipped: false,
      ...(!kickoffDone &&
        (!teamConfirmed ||
          (requiresDesignSources && !designSourcesResolved) ||
          !scheduleResolved) && {
          blocked_reason:
            'Complete foundation gaps (team, design sources on UI, production schedule) before kickoff',
        }),
    },
    {
      id: 'vicki_research',
      label: 'Vicki Vale — landscape research (optional)',
      required: false,
      done: vickiDone,
      skipped: projectDone || vickiSkipped || !vickiRecommended,
      recommend: vickiRecommended,
      ...(vickiRec.reason && { recommend_reason: vickiRec.reason }),
    },
    {
      id: 'harper_prfaq',
      label: 'Harper Row — product brief + PRFAQ (optional)',
      required: false,
      done: harperDone,
      skipped: projectDone || harperSkipped || !harperRecommended,
      recommend: harperRecommended,
      ...(harperRec.reason && { recommend_reason: harperRec.reason }),
    },
    {
      id: 'grill',
      label: 'Domain grill (grill-with-docs)',
      required: false,
      done: grillDone,
      skipped: projectDone || grillSkipped || (!grillRecommended && !grillDone),
      blocked: grillBlocked,
      recommend: grillRecommended,
      available: grillInstalled,
      ...(grillBlocked && { blocked_reason: 'grill-with-docs is recommended but not installed — install it or record an explicit skip' }),
      ...(grillRec.reason && { recommend_reason: grillRec.reason }),
    },
    {
      id: 'feature_list',
      label: 'Draft FEATURE_LIST (F1 foundation + product features) — mandatory',
      required: true,
      done: projectDone || hasFeatureList,
      skipped: false,
      blocked: kickoffDone && !preFeatureListReady && !hasFeatureList && !requirementsSufficient,
      ...(!preFeatureListReady &&
        kickoffDone &&
        !hasFeatureList &&
        !requirementsSufficient && {
          blocked_reason:
            'Complete or skip optional research / PRFAQ / grill before FEATURE_LIST — or supply a sufficient requirements doc',
        }),
    },
    {
      id: 'tower_review',
      label: 'Tower review — Barbara stress-tests the idea',
      required: false,
      done: towerDone,
      skipped: projectDone || towerSkipped || discoveryDone,
    },
    {
      id: 'approval',
      label: 'Approve FEATURE_LIST or request changes',
      required: true,
      done: projectDone || featureListApproved,
      skipped: false,
    },
  ]);

  return {
    id: 'planning',
    label: 'Idea-to-feature-list planning',
    status:
      projectDone || (discoveryDone && featureListApproved)
        ? 'done'
        : grillBlocked
          ? 'blocked'
          : 'in_progress',
    progress_percent: percentDone(steps),
    current: steps.find((step) => step.status === 'in_progress' || step.status === 'blocked') ?? null,
    next: (() => {
      const active = steps.findIndex((step) => step.status === 'in_progress');
      return steps.slice(active + 1).find((step) => step.status === 'pending') ?? null;
    })(),
    steps,
  };
}

function featureWorkflow(statusText, feature, activeFeatures, projectDone = false) {
  const next = nextFeatureSubStep(statusText, feature.id);
  const risk = featureRisk(statusText, feature.id);
  const needsE2e = needsE2eStep(statusText);
  const needsObs = needsObservabilityStep(statusText);
  const definitions = [
    ...SUB_STEPS.map((step) => ({
      ...step,
      applicable:
        (!step.needsHighRisk || risk === 'high') &&
        (!step.needsE2e || needsE2e) &&
        (!step.needsObservability || needsObs),
    })),
    { field: 'demo_approved', step: '5', label: 'Demo and Bruce approval (sub-step 5)', applicable: true },
    { field: 'git_committed', step: '5.1', label: 'Git commit — ROADMAP + CHANGELOG + conventional commit', applicable: isGitRepo() },
  ];
  const isActive = activeFeatures.has(feature.id);
  const steps = definitions.map((step) => ({
    id: `${feature.id}.${step.step}`,
    sub_step: step.step,
    field: step.field,
    label: step.label,
    status: !step.applicable
      ? 'skip'
      : projectDone || yamlBoolInFeature(statusText, feature.id, step.field)
        ? 'done'
        : isActive && next.step === step.step
          ? 'in_progress'
          : 'pending',
  }));
  const done =
    projectDone ||
    (yamlBoolInFeature(statusText, feature.id, 'demo_approved') &&
      (!isGitRepo() || yamlBoolInFeature(statusText, feature.id, 'git_committed')));
  return {
    id: feature.id,
    title: yamlFeatureScalar(statusText, feature.id, 'title') || feature.id,
    risk,
    status: done ? 'done' : isActive ? 'in_progress' : 'pending',
    progress_percent: percentDone(steps),
    current_sub_step: isActive && !done ? next.step : null,
    next_action: isActive && !done ? next.label : done ? null : `Select ${feature.id} as current_feature`,
    steps,
  };
}

function parseParallelWork(statusText) {
  const parsed = parseProjectStatusDocument(statusText);
  const entries = parsed.ok && Array.isArray(parsed.doc?.parallel) ? parsed.doc.parallel : [];
  const work = [];
  for (const entry of entries) {
    const parentId = entry?.id ?? `parallel.${work.length + 1}`;
    if (Array.isArray(entry?.assignments)) {
      for (const [index, assignment] of entry.assignments.entries()) {
        if (assignment?.status !== 'in_progress') continue;
        const label = assignment.mission ?? assignment.task ?? assignment.deliverable ?? `${parentId} assignment ${index + 1}`;
        work.push({
          type: 'parallel_task',
          id: `${parentId}.${index + 1}`,
          label,
          status: 'in_progress',
          phase: entry.phase ?? null,
          owner: assignment.robin ?? assignment.assigned_to ?? null,
          deliverable: assignment.deliverable ?? null,
          feature: assignment.feature ?? String(label).match(/\bF\d+\b/i)?.[0]?.toUpperCase() ?? null,
        });
      }
      continue;
    }
    if (entry?.status !== 'in_progress') continue;
    const label = entry.task ?? entry.mission ?? entry.deliverable ?? parentId;
    work.push({
      type: 'parallel_task',
      id: parentId,
      label,
      status: 'in_progress',
      phase: entry.phase ?? null,
      owner: entry.robin ?? entry.assigned_to ?? null,
      deliverable: entry.deliverable ?? null,
      feature: entry.feature ?? String(label).match(/\bF\d+\b/i)?.[0]?.toUpperCase() ?? null,
    });
  }
  return work;
}

function projectPhases(statusText, checklist, features) {
  const currentPhase = yamlVal(statusText, 'current_phase') ?? 'discovery';
  const devops = devOpsRequiredFromStatus(statusText);
  const phaseOrder = ['kickoff', ...checklist.phase_chain, 'done', 'production_readiness'];
  if (devops) phaseOrder.push('platform_ops');
  phaseOrder.push('post_ship');
  const unique = [...new Set(phaseOrder)];
  return unique.map((id) => {
    const explicit = phaseField(statusText, id, 'status');
    const featureLoopDone = id === 'feature_loop' && features.length > 0 && features.every((f) => f.status === 'done');
    const projectDone = currentPhase === 'done' || currentPhase === 'post_ship';
    const phaseItems = checklist.items.filter((item) => item.id.startsWith(`${id}.`));
    const requiredClear =
      phaseItems.length === 0 || phaseItems.filter((item) => item.required).every((item) => item.done);
    // Never mark a phase done over incomplete required checklist items — ledger honesty
    const claimedDone =
      explicit === 'done' ||
      featureLoopDone ||
      (projectDone && id !== 'production_readiness');
    const status =
      id === 'platform_ops' && !devOpsRequiredFromStatus(statusText)
        ? 'skip'
        : claimedDone && requiredClear
          ? 'done'
          : explicit === 'skipped' || explicit === 'skip'
            ? 'skip'
            : claimedDone && !requiredClear
              ? 'in_progress'
              : id === currentPhase
                ? 'in_progress'
                : 'pending';
    let activeStepFound = false;
    const steps = phaseItems.map((item) => {
        const stepStatus = item.done
          ? 'done'
          : status === 'in_progress' && !activeStepFound
            ? 'in_progress'
            : 'pending';
        if (stepStatus === 'in_progress') activeStepFound = true;
        return {
          id: item.id,
          label: item.label,
          required: item.required,
          status: stepStatus,
        };
      });
    return {
      id,
      label: id.replaceAll('_', ' '),
      status,
      progress_percent:
        id === 'feature_loop'
          ? features.length === 0
            ? 0
            : Math.round(features.reduce((sum, f) => sum + f.progress_percent, 0) / features.length)
          : steps.length > 0
            ? percentDone(steps)
            : status === 'done'
              ? 100
              : 0,
      ...(steps.length > 0 && { steps }),
    };
  });
}

/** Complete project workflow ledger — planning, phases, features, current work, next work, and gaps. */
export function buildSessionFlowTrack(statusText) {
  const overrides = readWorkflowTrackOverrides(statusText);
  const checklist = buildWorkflowChecklist(statusText);
  const currentPhase = yamlVal(statusText, 'current_phase') ?? 'discovery';
  const projectDone = currentPhase === 'done' || currentPhase === 'post_ship';
  const currentFeatureRaw = yamlVal(statusText, 'current_feature');
  const currentFeature =
    currentFeatureRaw && !['null', 'none', '~', '-'].includes(String(currentFeatureRaw).toLowerCase())
      ? currentFeatureRaw
      : null;
  const parallelWork = parseParallelWork(statusText);
  const activeFeatures = new Set(
    [
      currentFeature,
      ...parseFeatures(statusText)
        .filter((feature) => yamlFeatureScalar(statusText, feature.id, 'status') === 'in_progress')
        .map((feature) => feature.id),
      ...parallelWork.map((work) => work.feature),
    ].filter(Boolean)
  );
  const planning = planningWorkflow(statusText, overrides, projectDone);
  const features = parseFeatures(statusText).map((feature) =>
    featureWorkflow(statusText, feature, activeFeatures, projectDone)
  );
  const phases = projectPhases(statusText, checklist, features);
  const activeFeatureWorkflows = features.filter((feature) => feature.status === 'in_progress');
  const activePhase = phases.find((phase) => phase.status === 'in_progress');
  const featureWork = activeFeatureWorkflows.map((activeFeatureWorkflow) => ({
            type: 'feature_sub_step',
            id: `${activeFeatureWorkflow.id}.${activeFeatureWorkflow.current_sub_step}`,
            label: activeFeatureWorkflow.next_action,
            feature: activeFeatureWorkflow.id,
            sub_step: activeFeatureWorkflow.current_sub_step,
            status: 'in_progress',
          }));
  const active =
    !projectDone && !phaseIsDone(statusText, 'discovery') && planning.current
      ? [{ type: 'planning_step', ...planning.current }, ...parallelWork]
      : featureWork.length > 0 || parallelWork.length > 0
        ? [...featureWork, ...parallelWork]
        : activePhase
          ? [{ type: 'phase', id: activePhase.id, label: activePhase.label, status: 'in_progress' }]
          : [{
              type: 'project',
              id: currentPhase,
              label: projectDone ? 'Project development complete' : `Resume ${currentPhase}`,
              status: projectDone ? 'done' : 'in_progress',
            }];
  const current = active[0] ?? null;
  const upNext =
    !projectDone && !phaseIsDone(statusText, 'discovery') && planning.next
      ? [{ type: 'planning_step', ...planning.next }]
      : activeFeatureWorkflows.length > 0
        ? activeFeatureWorkflows
            .map((feature) => feature.steps.find((step) => step.status === 'pending'))
            .filter(Boolean)
        : [phases.slice(Math.max(0, phases.findIndex((phase) => phase.status === 'in_progress') + 1))
            .find((phase) => phase.status === 'pending')].filter(Boolean);
  const next = upNext[0] ?? null;
  const openQuestions = getAllOpenQuestions(statusText);
  const invalidActiveFeatures = [...activeFeatures].filter(
    (featureId) => !features.some((feature) => feature.id === featureId)
  );
  const checklistClear = checklist.pending_required.length === 0;
  const gaps = [
    ...(projectDone
      ? []
      : planning.steps
          .filter((step) => step.status === 'blocked')
          .map((step) => ({
            type: 'blocked_planning_step',
            id: `planning.${step.id}`,
            message: step.blocked_reason ?? `${step.label} is blocked`,
          }))),
    // Always surface incomplete required checklist items (even if current_phase says done)
    ...checklist.items
      .filter((item) => item.required && !item.done)
      .map((item) => ({ type: 'required_workflow_item', id: item.id, message: item.label })),
    ...openQuestions.map((question, index) => ({
      type: 'open_question',
      id: `open_question.${index + 1}`,
      message: question,
    })),
    ...(currentPhase === 'feature_loop' && activeFeatures.size === 0
      ? [{ type: 'missing_current_feature', id: 'feature_loop.current_feature', message: 'Select current_feature' }]
      : []),
    ...invalidActiveFeatures.map((featureId) => ({
          type: 'invalid_current_feature',
          id: 'feature_loop.current_feature',
          message: `${featureId} is not present in project-status.yml features[]`,
        })),
  ];
  const requiredPhases = phases.filter((phase) => phase.status !== 'skip' && phase.id !== 'production_readiness');
  const trulyDone = projectDone && checklistClear;

  return {
    version: 3,
    updated_at: new Date().toISOString(),
    project: {
      name: yamlNestedVal(statusText, 'project', 'name') || yamlVal(statusText, 'project_name') || '',
      mode: statusText.match(/^mode:\s*(\S+)/m)?.[1] ?? detectMode(),
      engagement_mode: detectEngagementMode(statusText),
      track: yamlNestedVal(statusText, 'project', 'track') ?? 'gotham',
      workflow_profile: checklist.profile,
      status:
        trulyDone && gaps.length === 0
          ? 'done'
          : openQuestions.length > 0 || planning.status === 'blocked' || gaps.length > 0
            ? 'blocked'
            : 'in_progress',
      progress_percent:
        trulyDone && gaps.length === 0
          ? 100
          : requiredPhases.length === 0
            ? 0
            : Math.round(requiredPhases.reduce((sum, phase) => sum + phase.progress_percent, 0) / requiredPhases.length),
    },
    current,
    active,
    next,
    up_next: upNext,
    recommended_action:
      current.status === 'in_progress' || current.status === 'blocked'
        ? current.blocked_reason ?? current.label
        : phaseNext(currentPhase, statusText),
    planning,
    phases,
    features,
    parallel_work: parallelWork,
    gaps,
    blockers: [
      ...openQuestions,
      ...gaps.filter((gap) => gap.type === 'blocked_planning_step').map((gap) => gap.message),
    ],
    overrides,
  };
}

export function writeWorkflowTrackArtifact(statusText) {
  const track = buildSessionFlowTrack(statusText);
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  const out = join(dir, 'workflow-track.json');
  writeTextAtomic(out, `${JSON.stringify(track, null, 2)}\n`);
  return { path: 'gothamFiles/.gate/workflow-track.json', ...track };
}

export function detectParallelOpportunity(statusText, phase) {
  if (phase !== 'architecture' && phase !== 'feature_loop' && phase !== 'prd') return null;
  const teamState = readTeamState(statusText);
  if (!teamState.parallel_work_enabled) return null;
  const features = parseFeatures(statusText);
  const inProgress = features.filter((f) => {
    const block = featureBlock(statusText, f.id);
    return block && !/demo_approved:\s*true/m.test(block);
  });
  if (phase === 'prd' && inProgress.length >= 2) {
    return { robin: 'stephanie', task: `PRDs for ${inProgress.slice(0, 2).map((f) => f.id).join(', ')}` };
  }
  if (phase === 'architecture') {
    const archDone = phaseField(statusText, 'architecture', 'file_exists') === 'true';
    if (!archDone) {
      return { robin: 'dick', task: 'ARCHITECTURE.md + DATABASE.md while Jason drafts CICD' };
    }
  }
  const readyBackend = inProgress.filter((f) => yamlBoolInFeature(statusText, f.id, 'openapi'));
  if (readyBackend.length >= 2) {
    return {
      robin: 'dick',
      task: `Backend loops for ${readyBackend.slice(0, 2).map((f) => f.id).join(' and ')}`,
      feature_lane: readyBackend[1]?.id,
    };
  }
  return null;
}

export function generateProjectContext() {
  const lines = [
    '# Project Context',
    '',
    '> Fox-generated — conventions for agents. Regenerate: Fox `--context --force`.',
    '',
  ];
  const deps = [];
  const scripts = [];
  if (existsSync(join(root, 'package.json'))) {
    try {
      const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
      lines.push(
        `**Package:** ${pkg.name ?? 'app'} · scripts: ${Object.keys(pkg.scripts ?? {}).join(', ') || 'none'}`
      );
      scripts.push(...Object.keys(pkg.scripts ?? {}));
      const allDeps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
      for (const name of [
        'react',
        'next',
        'vue',
        'svelte',
        'express',
        'hono',
        'fastify',
        '@nestjs/core',
        'tailwindcss',
        'drizzle-orm',
        'prisma',
        'typeorm',
        'vitest',
        'jest',
        'playwright',
        'typescript',
      ]) {
        if (allDeps[name]) deps.push(`${name}@${allDeps[name]}`);
      }
    } catch {
      lines.push('**Package:** package.json present (parse failed)');
    }
  }
  for (const [file, label] of [
    ['pyproject.toml', 'Python (pyproject)'],
    ['go.mod', 'Go'],
    ['Cargo.toml', 'Rust'],
    ['pom.xml', 'Java (Maven)'],
    ['composer.json', 'PHP'],
    ['Gemfile', 'Ruby'],
  ]) {
    if (existsSync(join(root, file))) lines.push(`**Stack file:** ${label}`);
  }
  if (deps.length) lines.push(`**Key deps:** ${deps.slice(0, 12).join(', ')}`);

  const roots = [
    'src',
    'apps',
    'packages',
    'lib',
    'server',
    'api',
    'tests',
    'test',
    '__tests__',
    'e2e',
  ].filter((d) => existsSync(join(root, d)));
  lines.push(`**Layout:** ${roots.join(', ') || 'root-level sources'}`);
  lines.push(`**Source files (sampled):** ${Math.min(countEstateSourceFiles(250), 250)}+`);

  const ci = [];
  if (existsSync(join(root, '.github/workflows'))) ci.push('GitHub Actions');
  if (existsSync(join(root, '.gitlab-ci.yml'))) ci.push('GitLab CI');
  if (existsSync(join(root, 'azure-pipelines.yml'))) ci.push('Azure Pipelines');
  if (existsSync(join(root, '.circleci'))) ci.push('CircleCI');
  if (existsSync(join(root, 'Jenkinsfile'))) ci.push('Jenkins');
  if (existsSync(join(root, 'bitbucket-pipelines.yml'))) ci.push('Bitbucket Pipelines');
  if (ci.length) lines.push(`**CI:** ${ci.join(', ')}`);
  if (existsSync(join(root, 'Dockerfile'))) lines.push('**Deploy:** Dockerfile present');
  if (existsSync(join(root, 'docker-compose.yml')) || existsSync(join(root, 'compose.yml'))) {
    lines.push('**Deploy:** docker-compose present');
  }

  const testHints = [];
  if (scripts.some((s) => /test|vitest|jest|playwright|cypress/i.test(s))) {
    testHints.push(`npm/yarn scripts: ${scripts.filter((s) => /test|e2e|vitest|jest/i.test(s)).join(', ')}`);
  }
  for (const d of ['tests', 'test', '__tests__', 'e2e', 'spec']) {
    if (existsSync(join(root, d))) testHints.push(`${d}/`);
  }
  if (testHints.length) lines.push(`**Tests:** ${testHints.join('; ')}`);

  const designHints = [];
  if (existsSync(join(root, 'tailwind.config.js')) || existsSync(join(root, 'tailwind.config.ts'))) {
    designHints.push('Tailwind config');
  }
  if (existsSync(join(root, 'gothamFiles/docs/DESIGN-TOKENS.md'))) designHints.push('Alfred DESIGN-TOKENS');
  if (existsSync(join(root, 'gothamFiles/docs/DESIGN_SYSTEM.md'))) designHints.push('Alfred DESIGN_SYSTEM');
  for (const p of ['src/styles', 'src/theme', 'packages/ui', 'packages/design-system']) {
    if (existsSync(join(root, p))) designHints.push(p);
  }
  if (designHints.length) lines.push(`**Design:** ${designHints.join(', ')}`);

  const envHints = ['.env.example', '.env.sample', '.env.template', 'env.example'].filter((f) =>
    existsSync(join(root, f))
  );
  if (envHints.length) lines.push(`**Env patterns:** ${envHints.join(', ')}`);

  // Existing product docs outside gothamFiles (do not invent — list for Alfred to ingest)
  const foreignDocs = [];
  for (const p of [
    'README.md',
    'docs',
    'REQUIREMENTS.md',
    'PRD.md',
    'openapi.yaml',
    'openapi.yml',
    'swagger.yaml',
  ]) {
    if (existsSync(join(root, p))) foreignDocs.push(p);
  }
  if (foreignDocs.length) {
    lines.push(`**Foreign docs (ingest if Bruce confirms):** ${foreignDocs.join(', ')}`);
  }

  const constraints = join(root, 'gothamFiles/docs/CONSTRAINTS.md');
  if (existsSync(constraints)) {
    const c = readFileSync(constraints, 'utf8').split('\n').slice(0, 15).join('\n');
    lines.push('', '## Locked constraints (excerpt)', c);
  }
  lines.push(
    '',
    '## Agent rules',
    '- Ponytail — minimal diff; prefer estate conventions over Alfred defaults',
    '- Do not rewrite working code to fit Alfred docs without Bruce proceed',
    '- Adopt existing design system when present — never impose Tailwind unless CONSTRAINTS says so',
    '- Gates — yaml must match disk',
    '- Bruce approves demos only'
  );
  const out = join(root, 'gothamFiles/docs/PROJECT-CONTEXT.md');
  mkdirSync(join(root, 'gothamFiles/docs'), { recursive: true });
  writeFileSync(out, `${lines.join('\n')}\n`);
  return out;
}

const FRESH_PATROL_SUB_STEPS = new Set(['0', '0.5', '1', '2', '2.5', '3', '3.5', '4', '4.5']);

/** GSD-style fresh context at sub-step boundaries — Bat-Loop: same chat when context ≤ GOOD; Ralph ROTATE always fresh */
export function requiresFreshPatrol(phase, subStep, contextQuality = 'GOOD', config = {}, contextSignal = 'OK') {
  if (contextSignal === 'ROTATE') return true;
  if (phase !== 'feature_loop' || subStep == null) return false;
  if (!FRESH_PATROL_SUB_STEPS.has(String(subStep))) return false;
  if (configFlag(config, 'loop_same_chat', false) && (contextQuality === 'PEAK' || contextQuality === 'GOOD')) {
    return false;
  }
  return contextQuality === 'DEGRADING' || contextQuality === 'POOR';
}

/** Copy-paste prompt for Bruce's next Agent chat — STATE.md + preflight carry memory. */
export function buildFreshChatPrompt(orient) {
  if (!orient) return null;
  const files = '@gothamFiles/.gate/preflight.json @gothamFiles/.gate/STATE.md';
  const phase = orient.phase ?? 'discovery';
  const feature = orient.feature;
  const subStep = orient.sub_step;
  const next = orient.next ?? 'continue workflow';
  const action = orient.bruce_action;

  if (action === 'approve' && feature) {
    return `Alfred: read ${files} — review ${feature} demo; say *I approve* or describe changes.`;
  }
  if (action === 'commit' && feature) {
    return `Alfred: read ${files} — say *commit* to checkpoint ${feature}.`;
  }
  if (action === 'block') {
    return `Alfred: read ${files} — fix blockers in orientation.json, then continue.`;
  }
  if (phase === 'done') {
    return `Alfred: read ${files} — status or next milestone when ready.`;
  }
  const loc =
    phase === 'feature_loop' && feature
      ? `${feature}${subStep != null ? ` sub ${subStep}` : ''}`
      : phase;
  return `Alfred: read ${files} — continue ${loc} (${next}). Fox orient first; Receipt only; stop at demo or STUCK.`;
}

export function graphModelTieringEnabled(config = readAlfredConfig()) {
  return configFlag(config, 'graph_model_tiering', true);
}

/** Graph node model tiers — cheap explore, code impl, reasoning review. */
export const GRAPH_MODEL_TIERS = new Set(['fast', 'code', 'reasoning']);

/** Instruction weight for Bruce's Cursor model choice — gates stay constant. */
export const CONTEXT_PROFILES = new Set(['frontier', 'standard', 'compact']);

const STEERING_PATH = () => join(root, 'gothamFiles/.gate/steering.md');
const CONTEXT_AUDIT_PATH = () => join(root, 'gothamFiles/.gate/context-audit.json');

/** Read Bruce override from steering.md (Fox clears after Alfred acts). */
export function readSteeringContextProfile() {
  const p = STEERING_PATH();
  if (!existsSync(p)) return null;
  const text = readFileSync(p, 'utf8').trim();
  if (!text) return null;
  const explicit = text.match(/context_profile\s*[:=]\s*(frontier|standard|compact)/i)?.[1];
  if (explicit) return explicit.toLowerCase();
  if (/\b(thinking|frontier|opus|reasoning)\b/i.test(text) && /\bmodel\b/i.test(text)) return 'frontier';
  if (/\b(fast|cheap|compact|economy|mini)\b/i.test(text) && /\bmodel\b/i.test(text)) return 'compact';
  if (/\buse compact\b/i.test(text)) return 'compact';
  if (/\buse frontier\b/i.test(text)) return 'frontier';
  return null;
}

/** Tag-only COOKBOOK — set `cookbook: part2` (or `full`) in gothamFiles/.gate/steering.md when Bruce asks. */
export function readSteeringCookbookRequest() {
  const p = STEERING_PATH();
  if (!existsSync(p)) return { requested: false, part: null };
  const text = readFileSync(p, 'utf8');
  if (/cookbook\s*[:=]\s*(part3|reference|full|all)/i.test(text)) {
    return { requested: true, part: 'full' };
  }
  if (
    /cookbook\s*[:=]\s*(part2|part-2|scenarios|true|yes)/i.test(text) ||
    /\b(open cookbook|load cookbook|scenario prompts|cheat sheet|how do i say)\b/i.test(text)
  ) {
    return { requested: true, part: 'part2' };
  }
  if (/\bcookbook\b/i.test(text)) return { requested: true, part: 'part2' };
  return { requested: false, part: null };
}

/** Preflight tagged load for COOKBOOK — Part 2 by default; full only when Bruce tags part3/full. */
export function buildCookbookTaggedLoad(part = 'part2') {
  const rel = '.cursor/skills/alfred/COOKBOOK.md';
  if (part === 'full') return { path: rel, part: 'full', sections: null, max_chars: null };
  return {
    path: rel,
    part: 'part2',
    sections: [
      '### Pick your flow first',
      '### Flow A — Greenfield (new product)',
      '### Flow B — Brownfield (existing app)',
      '### Flow C — Upgrade Alfred',
      '### Flow D — Continue this project',
      '### Then pick a job',
      '### Execute pack — paste into Agent, then only speak at gates',
      '### Cheat sheet',
    ],
    max_chars: 24000,
  };
}

/** Tag-only reference — steering `reference: yes` or Bruce asks yaml schema / ROADMAP format / recovery. */
export function readSteeringReferenceRequest() {
  const p = STEERING_PATH();
  if (!existsSync(p)) return false;
  const text = readFileSync(p, 'utf8');
  return (
    /reference\s*[:=]\s*(true|yes|full)/i.test(text) ||
    /\b(yaml schema|ROADMAP format|recovery prompts|skill commands|file layout reference)\b/i.test(text)
  );
}

/** Scan skill shards for load_scope: never-lean frontmatter. */
export function collectNeverLeanSkillFiles(skillRootRel = '.cursor/skills/alfred') {
  const dir = join(root, skillRootRel);
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.md')) continue;
    const text = readFileSync(join(dir, name), 'utf8');
    const fm = text.match(/^---\n([\s\S]*?)\n---/);
    if (fm && /load_scope:\s*never-lean/i.test(fm[1])) out.push(name);
  }
  return out;
}

const PREFLIGHT_ALWAYS_SKIP = [
  'character.md STEPS 1-5',
  'standing-orders.md',
  'playbook-new.md',
  'fox.md',
  'autonomy.md',
  'voice-economy.md',
  'intents.md',
  'concerns-capture.md',
  'workflow-track.json',
  'orientation-detail.json',
  'HOW-TO-USE.md',
  'DAY-1.md',
  'INSTALL.md',
];

/** Cold-storage shards — skip unless Bruce tagged this turn (steering.md). */
export function buildPreflightSkipLoad({
  cookbookRequested = false,
  referenceRequested = false,
  neverLeanFiles = [],
} = {}) {
  const skip = [...PREFLIGHT_ALWAYS_SKIP, ...neverLeanFiles.filter((f) => !PREFLIGHT_ALWAYS_SKIP.includes(f))];
  if (!cookbookRequested) skip.push('COOKBOOK.md');
  if (!referenceRequested) skip.push('reference.md');
  return [...new Set(skip)];
}

/** Auto-map task shape → profile when context_profile = auto. */
export function inferContextProfileAuto(ctx = {}) {
  const activation = ctx.activation ?? 'full';
  const phase = ctx.phase ?? null;
  const subStep = ctx.subStep != null ? String(ctx.subStep) : null;
  const track = ctx.track ?? 'gotham';
  if (activation === 'nano' || track === 'nano' || track === 'bat-signal') return 'compact';
  if (['discovery', 'architecture', 'prd'].includes(phase) && activation === 'full') return 'frontier';
  if (phase === 'feature_loop' && ['0', '5'].includes(subStep)) return 'frontier';
  if (phase === 'production_readiness' || phase === 'done') return 'standard';
  if (activation === 'lean') return 'standard';
  return 'standard';
}

/** Resolve profile: config → steering → auto inference. Bruce picks model; Alfred picks instruction weight. */
export function resolveContextProfile(config = readAlfredConfig(), ctx = {}) {
  const raw = String(config.context_profile ?? 'auto')
    .trim()
    .toLowerCase()
    .replace(/^["']|["']$/g, '');
  if (CONTEXT_PROFILES.has(raw)) return { profile: raw, source: 'config' };
  const steering = readSteeringContextProfile();
  if (steering && CONTEXT_PROFILES.has(steering)) return { profile: steering, source: 'steering' };
  const inferred = inferContextProfileAuto(ctx);
  return { profile: inferred, source: 'auto' };
}

export function scaffoldingLevelForProfile(profile) {
  if (profile === 'frontier') return 'low';
  if (profile === 'compact') return 'high';
  return 'medium';
}

export function instructionHintForProfile(profile) {
  if (profile === 'frontier') {
    return 'Outcome over process. Gates, Fox verify, secrets, and CONSTRAINTS stay mandatory.';
  }
  if (profile === 'compact') {
    return 'Explicit steps: read preflight files → minimal fix → run verify command → receipt with evidence.';
  }
  return 'Default Alfred lean — butler identity, Bat-Loop gates, distilled shards.';
}

export function suggestedModelTierForProfile(profile) {
  if (profile === 'frontier') return 'reasoning';
  if (profile === 'compact') return 'fast';
  return 'code';
}

function contextProfileLeanBlock(profile) {
  const safe = CONTEXT_PROFILES.has(profile) ? profile : 'standard';
  const lines = [
    '---',
    '',
    `## Context profile: ${safe}`,
    '',
    instructionHintForProfile(safe),
    '',
    '**Immutable regardless of profile:** Fox Lock, gate-honesty, secrets-safety, demo approval, STUCK/POOR context stops.',
    '',
  ];
  if (safe === 'frontier') {
    lines.push(
      '- Prefer one outcome sentence over step lists when rules overlap',
      '- Cut obvious instructions (helpful, accurate, thorough) — keep project-specific traps only',
      '- Resolve conflicting rules before adding new ones',
      ''
    );
  } else if (safe === 'compact') {
    lines.push(
      '1. `@` only `preflight.json → files[]` (max cap) — no broad repo grep unless blocked',
      '2. One-line assumption when ambiguous — one AskQuestion if needed',
      '3. Smallest correct diff — no drive-by refactors',
      '4. Run Fox verify / tests before any PASS claim',
      '5. Receipt: done · shipped · gate · next',
      ''
    );
  }
  lines.push(
    `Bruce selects the Cursor model; Alfred adapts instruction weight (\`orientation.json → context_profile\`). Override: \`context_profile\` in alfred.toml or \`context_profile: compact\` in steering.md.`,
    ''
  );
  return lines.join('\n');
}

/** Lightweight 4-layer audit — recommendations only; Bruce approves cuts. */
export function runContextAudit(options = {}) {
  const config = readAlfredConfig();
  const findings = [];
  const recommendations = [];
  const rulesDir = join(root, '.cursor/rules');
  if (existsSync(rulesDir)) {
    const ruleFiles = readdirSync(rulesDir).filter((n) => n.endsWith('.mdc'));
    if (ruleFiles.length > 8) {
      findings.push({ layer: 'tools', severity: 'info', message: `${ruleFiles.length} rule files — review unused MCP/skills` });
    }
    const bodies = ruleFiles.map((n) => readFileSync(join(rulesDir, n), 'utf8'));
    const hasVerbose = bodies.some((b) => /\b(be helpful|be thorough|think step by step)\b/i.test(b));
    const hasTerse = bodies.some((b) => /\b(minimal|terse|receipt)\b/i.test(b));
    if (hasVerbose && hasTerse) {
      findings.push({
        layer: 'standing_instructions',
        severity: 'warn',
        message: 'Possible voice/verbosity conflict across .cursor/rules',
      });
      recommendations.push('Run Conflict Finder on merged rules — delete one side of verbosity contradictions');
    }
  }
  const guardPath = join(root, 'gothamFiles/.gate/guardrails.md');
  if (existsSync(guardPath)) {
    const gLines = readFileSync(guardPath, 'utf8').split('\n').filter((l) => l.trim()).length;
    if (gLines > 40) {
      findings.push({
        layer: 'standing_instructions',
        severity: 'info',
        message: `guardrails.md ${gLines} lines — Fox trims Signs; review obsolete Signs`,
      });
    }
  }
  const pfCap = maxContextFiles(config);
  if (pfCap > 5) {
    recommendations.push(`max_context_files=${pfCap} — consider ≤5 per context-engineering guidance`);
  }
  const profileRaw = String(config.context_profile ?? 'auto').toLowerCase();
  if (profileRaw === 'compact' && configFlag(config, 'kickoff_research', false)) {
    findings.push({
      layer: 'knowledge',
      severity: 'info',
      message: 'compact profile + kickoff_research — heavy context on economy model',
    });
  }
  let lastAudit = null;
  const auditPath = CONTEXT_AUDIT_PATH();
  if (existsSync(auditPath)) {
    try {
      lastAudit = JSON.parse(readFileSync(auditPath, 'utf8')).at ?? null;
    } catch {
      lastAudit = null;
    }
  }
  const auditDue =
    !lastAudit ||
    Date.now() - Date.parse(lastAudit) > 90 * 24 * 60 * 60 * 1000 ||
    options.force;
  const payload = {
    at: new Date().toISOString(),
    audit_due: auditDue,
    last_audit: lastAudit,
    context_profile: profileRaw,
    findings,
    recommendations,
    layers: ['standing_instructions', 'memory', 'knowledge', 'tools'],
    memory_note: 'Cursor memory is outside Fox — Bruce reviews Settings → Personalization → Manage memories',
  };
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeJsonAtomic(auditPath, payload);
  return payload;
}

/** True when quarterly context audit is due (does not write audit file). */
export function contextAuditDue() {
  const auditPath = CONTEXT_AUDIT_PATH();
  if (!existsSync(auditPath)) return true;
  try {
    const at = JSON.parse(readFileSync(auditPath, 'utf8')).at;
    if (!at) return true;
    return Date.now() - Date.parse(at) > 90 * 24 * 60 * 60 * 1000;
  } catch {
    return true;
  }
}

/** Heterogeneous node kinds (TrueFoundry enterprise checklist — portable). */
export const GRAPH_NODE_KINDS = new Set(['agent', 'deterministic', 'router', 'join', 'human']);

/** Default per-node soft token budget (0 = disabled). Override: graph_node_token_budget. */
export function graphNodeTokenBudget(config = readAlfredConfig()) {
  const raw = config?.graph_node_token_budget;
  if (raw === undefined || raw === null || raw === '') return 80000;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 80000;
}

export function mintGraphRunId() {
  return `run-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Stable run_id for correlating Fox + Wave + Robin nodes in one feature patrol. */
export function ensureGraphRunId(feature = null) {
  const session = readSessionState();
  const featureKey = feature && feature !== 'null' ? feature : session.last_feature ?? 'project';
  if (session.graph_run_id && session.graph_run_feature === featureKey) {
    return session.graph_run_id;
  }
  const runId = mintGraphRunId();
  writeSessionState({ graph_run_id: runId, graph_run_feature: featureKey });
  return runId;
}

export function nodeKindForGate(name) {
  if (name === 'wave-barrier' || name === 'robin-barrier') return 'join';
  if (name === 'demo-pack' || name === 'demo') return 'human';
  return 'deterministic';
}

export function nodeKindForTelemetry(nodeType, explicit = null) {
  if (explicit && GRAPH_NODE_KINDS.has(explicit)) return explicit;
  if (nodeType === 'wave_task' || nodeType === 'robin' || nodeType === 'reviewer') return 'agent';
  if (nodeType === 'wave_barrier' || nodeType === 'robin_barrier') return 'join';
  if (nodeType === 'router' || nodeType === 'wave_router') return 'router';
  if (nodeType === 'bruce' || nodeType === 'human' || nodeType === 'demo') return 'human';
  return 'deterministic';
}

/**
 * Correlation spine for every graph node / gate artifact.
 * graph_id = feature (or project); run_id = patrol session; node_id = local node.
 */
export function buildGraphIdentity({
  feature = null,
  nodeId,
  nodeKind = null,
  nodeType = null,
  runId = null,
} = {}) {
  const graphId = feature && feature !== 'null' ? feature : 'project';
  const kind = nodeKindForTelemetry(nodeType, nodeKind);
  return {
    graph_id: graphId,
    run_id: runId ?? ensureGraphRunId(graphId === 'project' ? null : graphId),
    node_id: nodeId ?? 'unknown',
    node_kind: kind,
  };
}

export function checkNodeTokenBudget(totalTokens, config = readAlfredConfig()) {
  const budget = graphNodeTokenBudget(config);
  const used = Number(totalTokens ?? 0);
  if (!budget || budget <= 0) {
    return { ok: true, budget: 0, used, over: false, disabled: true };
  }
  const over = used > budget;
  return { ok: !over, budget, used, over, disabled: false };
}

/** Default org-graph mandates — Robins + Fox + Bruce. Override via org-graph.yml. */
export const DEFAULT_ORG_GRAPH = {
  version: 1,
  nodes: [
    {
      id: 'dick',
      kind: 'agent',
      mandate: 'backend / OpenAPI / DB',
      owns: ['apps/api/', 'gothamFiles/openapi/', 'gothamFiles/docs/DATABASE.md'],
    },
    {
      id: 'jason',
      kind: 'agent',
      mandate: 'security / DevOps / runbooks',
      owns: ['.github/', 'gothamFiles/docs/SECURITY.md', 'gothamFiles/docs/CICD.md', 'gothamFiles/docs/RUNBOOK.md'],
    },
    {
      id: 'tim',
      kind: 'agent',
      mandate: 'spikes / ADRs / perf',
      owns: ['gothamFiles/docs/spikes/', 'gothamFiles/docs/adr/', 'gothamFiles/docs/ARCHITECTURE.md'],
    },
    {
      id: 'damian',
      kind: 'agent',
      mandate: 'frontend / UI',
      owns: ['apps/web/', 'packages/ui/', 'packages/shared/'],
    },
    {
      id: 'stephanie',
      kind: 'agent',
      mandate: 'design / UX / tokens',
      owns: [
        'gothamFiles/docs/DESIGN.md',
        'gothamFiles/docs/DESIGN_SYSTEM.md',
        'gothamFiles/docs/DESIGN-TOKENS.md',
      ],
    },
    {
      id: 'fox',
      kind: 'deterministic',
      mandate: 'gates / verify / graph-check',
      owns: ['gothamFiles/.gate/'],
    },
    {
      id: 'bruce',
      kind: 'human',
      mandate: 'demo approve / reject',
      owns: [],
    },
  ],
};

export function orgGraphPath() {
  return join(root, 'gothamFiles/.gate/org-graph.yml');
}

export function readOrgGraph() {
  const p = orgGraphPath();
  if (!existsSync(p)) return { ...DEFAULT_ORG_GRAPH, source: 'default' };
  const parsed = parseProjectStatusDocument(readFileSync(p, 'utf8'));
  if (!parsed.ok || !Array.isArray(parsed.doc?.nodes)) {
    return { ...DEFAULT_ORG_GRAPH, source: 'default', error: parsed.error ?? 'org-graph.yml invalid' };
  }
  return {
    version: parsed.doc.version ?? 1,
    nodes: parsed.doc.nodes,
    source: 'file',
  };
}

export function orgNodeForRobin(robin, org = readOrgGraph()) {
  const id = String(robin ?? '').toLowerCase();
  return org.nodes.find((n) => String(n.id).toLowerCase() === id) ?? null;
}

/** Soft ownership check — path must match a prefix in node.owns (or owns empty = unrestricted). */
export function pathOwnedByOrgNode(relPath, node) {
  if (!node) return false;
  const owns = Array.isArray(node.owns) ? node.owns : [];
  if (!owns.length) return true;
  const norm = String(relPath ?? '').replace(/\\/g, '/');
  return owns.some((prefix) => {
    const p = String(prefix).replace(/\\/g, '/');
    return norm === p || norm.startsWith(p.endsWith('/') ? p : `${p}/`) || norm.startsWith(p);
  });
}

/**
 * Validate Robin file_locks against org-graph mandates.
 * Soft by default; graph_org_strict = true elevates to blocking.
 */
export function validateOrgFileLocks(robin, fileLocks = [], config = readAlfredConfig()) {
  const org = readOrgGraph();
  const node = orgNodeForRobin(robin, org);
  const locks = (fileLocks ?? []).filter(Boolean);
  if (!node || !locks.length) {
    return { ok: true, warnings: [], blocking: false, org_source: org.source, node };
  }
  const outsiders = locks.filter((f) => !pathOwnedByOrgNode(f, node));
  const strict = configFlag(config, 'graph_org_strict', false);
  const warnings = outsiders.map(
    (f) => `${robin}: ${f} outside org mandate (${node.mandate}) — owns ${ (node.owns ?? []).join(', ') || '∅' }`
  );
  return {
    ok: !strict || outsiders.length === 0,
    warnings,
    blocking: strict && outsiders.length > 0,
    org_source: org.source,
    node,
    outsiders,
  };
}

/**
 * Spawn policy under stable org graph — Robins cannot nest agents;
 * inherit locks/SoT/correlation IDs; timeout → sequential fallback.
 */
export function graphSpawnPolicy(nodeKind = 'agent') {
  const kind = GRAPH_NODE_KINDS.has(nodeKind) ? nodeKind : 'agent';
  const isAgent = kind === 'agent';
  return {
    may_spawn_agents: !isAgent,
    nest_depth_max: isAgent ? 0 : 1,
    inherit: ['file_locks', 'sot', 'graph_id', 'run_id', 'org_owns'],
    on_timeout: 'sequential_fallback',
    on_cancel: 'abandon_deliverable_no_yaml_flags',
  };
}

export function assertSpawnPolicy(options = {}) {
  const parentKind = options.parent_kind ?? 'deterministic';
  const childKind = options.child_kind ?? 'agent';
  const policy = graphSpawnPolicy(parentKind);
  const issues = [];
  if (childKind === 'agent' && !policy.may_spawn_agents) {
    issues.push('spawn denied — agent nodes cannot nest further agents (Robins do not dispatch Robins)');
  }
  return { ok: issues.length === 0, issues, policy };
}

export function modelTierForWave(subStep) {
  return String(subStep) === '2' ? 'code' : 'code';
}

export function modelTierForRobin(robin) {
  if (robin === 'tim') return 'fast';
  if (robin === 'stephanie') return 'reasoning';
  return 'code';
}

export function modelTierPromptLine(tier) {
  const safe = GRAPH_MODEL_TIERS.has(tier) ? tier : 'code';
  return `MODEL TIER: ${safe} — fast=explore/spike, code=impl, reasoning=review/judgment`;
}

/** Node I/O contract — inputs/outputs/done_when required on wave tasks. */
export function enrichTaskContract(task, fid, subStep, layerPath, extraInputs = []) {
  const inputs = [
    ...new Set(
      [...(Array.isArray(task.inputs) ? task.inputs : []), ...extraInputs].filter(Boolean)
    ),
  ];
  const outputs = [
    ...new Set(
      [...(Array.isArray(task.outputs) ? task.outputs : []), layerPath].filter(Boolean)
    ),
  ];
  const done_when = task.done_when ?? task.title ?? `${task.id} complete`;
  return { ...task, inputs, outputs, done_when };
}

export function graphNodeTelemetryPath() {
  return join(root, 'gothamFiles/.gate/graph-nodes.jsonl');
}

export function recordGraphNodeTelemetry(event) {
  const p = graphNodeTelemetryPath();
  mkdirSync(dirname(p), { recursive: true });
  const config = readAlfredConfig();
  const feature = event.feature ?? null;
  const nodeType = event.node_type ?? null;
  const identity = buildGraphIdentity({
    feature,
    nodeId: event.node_id,
    nodeKind: event.node_kind,
    nodeType,
    runId: event.run_id,
  });
  const tokens = Number(event.total_tokens ?? 0);
  const budget = checkNodeTokenBudget(tokens, config);
  const payload = {
    at: new Date().toISOString(),
    schema: 2,
    ...event,
    ...identity,
    budget_tokens: budget.budget,
    budget_ok: budget.ok,
    budget_warning: budget.over,
  };
  writeFileSync(p, `${JSON.stringify(payload)}\n`, { flag: 'a' });
  return payload;
}

export function readGraphNodeTelemetry(feature = null) {
  const p = graphNodeTelemetryPath();
  if (!existsSync(p)) return [];
  return readFileSync(p, 'utf8')
    .split('\n')
    .filter(Boolean)
    .flatMap((line) => {
      try {
        const row = JSON.parse(line);
        if (feature && row.feature && row.feature !== feature) return [];
        return [row];
      } catch {
        return [];
      }
    });
}

export function summarizeGraphNodeTelemetry(feature = null) {
  const rows = readGraphNodeTelemetry(feature);
  const byNode = {};
  const byTier = {};
  const byKind = {};
  const overBudget = [];
  for (const row of rows) {
    const key = row.node_id ?? row.node_type ?? 'unknown';
    byNode[key] ??= { runs: 0, total_tokens: 0, duration_ms: 0, node_kind: row.node_kind ?? null };
    byNode[key].runs += 1;
    byNode[key].total_tokens += Number(row.total_tokens ?? 0);
    byNode[key].duration_ms += Number(row.duration_ms ?? 0);
    const tier = row.model_tier ?? 'code';
    byTier[tier] ??= { runs: 0, total_tokens: 0 };
    byTier[tier].runs += 1;
    byTier[tier].total_tokens += Number(row.total_tokens ?? 0);
    const kind = row.node_kind ?? 'deterministic';
    byKind[kind] ??= { runs: 0, total_tokens: 0 };
    byKind[kind].runs += 1;
    byKind[kind].total_tokens += Number(row.total_tokens ?? 0);
    if (row.budget_warning) {
      overBudget.push({
        node_id: row.node_id,
        total_tokens: row.total_tokens,
        budget_tokens: row.budget_tokens,
        run_id: row.run_id,
      });
    }
  }
  return {
    runs: rows.length,
    by_node: byNode,
    by_tier: byTier,
    by_kind: byKind,
    over_budget: overBudget,
    graph_id: feature ?? rows[0]?.graph_id ?? null,
    run_id: rows[0]?.run_id ?? null,
  };
}

/** Fan-in barrier after wave/Robin fan-out — dedupe outputs, surface errors, early-exit. */
export function runWaveBarrier(fid, subStep, options = {}) {
  syncFeatureTasksFromExecution(fid);
  const data = readFeatureTasks(fid);
  const tasks = data?.tasks ?? [];
  const passed = tasks.filter((t) => t.passes);
  const pending = tasks.filter((t) => !t.passes);
  const externalResults = Array.isArray(options.results) ? options.results : [];
  const errors = externalResults.flatMap((r) => r.errors ?? []).filter(Boolean);
  const files = [
    ...new Set([
      ...passed.flatMap((t) => t.outputs ?? []),
      ...externalResults.flatMap((r) => r.files ?? []),
    ]),
  ];
  const summaries = [
    ...passed.map((t) => ({ task_id: t.id, summary: t.done_when ?? t.title, status: 'pass' })),
    ...externalResults.map((r) => ({
      task_id: r.task_id ?? 'external',
      summary: r.summary ?? '',
      status: r.errors?.length ? 'fail' : 'pass',
    })),
  ];
  const earlyExit = tasks.length === 0 || (passed.length === 0 && externalResults.length === 0);
  let verdict = 'PASS';
  if (earlyExit) verdict = 'FAIL';
  if (errors.length) verdict = 'CONCERNS';
  if (pending.length && options.require_all_pass !== false) verdict = 'FAIL';

  const identity = buildGraphIdentity({
    feature: fid,
    nodeId: `${fid}:wave-barrier:${subStep ?? 'x'}`,
    nodeKind: 'join',
    nodeType: 'wave_barrier',
  });
  const payload = {
    at: new Date().toISOString(),
    feature: fid,
    sub_step: subStep,
    scope: 'wave_barrier',
    ...identity,
    task_total: tasks.length,
    task_passed: passed.length,
    task_pending: pending.map((t) => t.id),
    files,
    summaries,
    errors,
    early_exit: earlyExit,
    verdict,
  };
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeJsonAtomic(join(root, `gothamFiles/.gate/${fid}-wave-barrier.json`), payload);
  writeGateArtifact('wave-barrier', fid, payload);
  recordGraphNodeTelemetry({
    node_id: identity.node_id,
    node_type: 'wave_barrier',
    node_kind: 'join',
    feature: fid,
    sub_step: subStep,
    run_id: identity.run_id,
    total_tokens: 0,
    duration_ms: 0,
    measured: false,
    verdict,
  });
  return payload;
}

/** Fan-in barrier after Robin diamond — merge + reviewer verdicts. */
export function runRobinBarrier(fid, robin, options = {}) {
  const identity = buildGraphIdentity({
    feature: fid,
    nodeId: `${fid}:robin-barrier:${robin ?? 'unknown'}`,
    nodeKind: 'join',
    nodeType: 'robin_barrier',
  });
  const payload = {
    at: new Date().toISOString(),
    feature: fid,
    robin: robin ?? 'unknown',
    scope: 'robin_barrier',
    pattern: 'diamond',
    ...identity,
    task: options.task ?? null,
    deliverables: [...new Set((options.deliverables ?? []).filter(Boolean))],
    reviewers: options.reviewers ?? { spec: 'pending', quality: 'pending' },
    merged: options.merged ?? false,
    errors: (options.errors ?? []).filter(Boolean),
    early_exit: !options.merged && !(options.deliverables ?? []).length,
    verdict:
      options.verdict ??
      ((options.errors ?? []).length ? 'CONCERNS' : options.merged ? 'PASS' : 'FAIL'),
  };
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeJsonAtomic(join(root, `gothamFiles/.gate/${fid}-robin-barrier.json`), payload);
  writeGateArtifact('robin-barrier', fid, payload);
  recordGraphNodeTelemetry({
    node_id: identity.node_id,
    node_type: 'robin_barrier',
    node_kind: 'join',
    feature: fid,
    run_id: identity.run_id,
    total_tokens: 0,
    duration_ms: 0,
    measured: false,
    verdict: payload.verdict,
  });
  return payload;
}

/** Append missing keys from alfred.toml.stub — never overwrite existing values. */
export function mergeCustomTomlFromStub(stubPath, destPath) {
  if (!existsSync(stubPath)) return { merged: false, added: [] };
  const stubText = readFileSync(stubPath, 'utf8');
  const stubEntries = new Map();
  for (const line of stubText.split('\n')) {
    const m = line.match(/^\s*([a-z_][a-z0-9_]*)\s*=/i);
    if (m) stubEntries.set(m[1], line.trimEnd());
  }
  const destText = existsSync(destPath) ? readFileSync(destPath, 'utf8') : '';
  const destKeys = new Set();
  for (const line of destText.split('\n')) {
    const m = line.match(/^\s*([a-z_][a-z0-9_]*)\s*=/i);
    if (m) destKeys.add(m[1]);
  }
  const added = [...stubEntries.entries()].filter(([key]) => !destKeys.has(key)).map(([, line]) => line);
  if (!added.length) return { merged: false, added: [] };
  const prefix = destText.trimEnd();
  const block = `${prefix}${prefix ? '\n\n' : ''}# Merged from alfred.toml.stub on install\n${added.join('\n')}\n`;
  mkdirSync(dirname(destPath), { recursive: true });
  writeFileSync(destPath, block);
  return { merged: true, added: added.map((line) => line.split('=')[0].trim()) };
}

export function writeSessionDigest(status, orient) {
  return writePatrolState(status, orient);
}

const PATROL_STATE_PATH = () => join(root, 'gothamFiles/.gate/STATE.md');
const WORKTREE_ROOT = () => join(root, 'gothamFiles/.alfred/worktrees');

/** GSD-style lean patrol memory — Fox writes; Alfred/Wave/Robin read instead of chat history. */
export function computeContextFingerprint(orient) {
  const key = [
    orient?.mode ?? '',
    orient?.phase ?? '',
    orient?.feature ?? '',
    orient?.sub_step ?? '',
    orient?.next ?? '',
    orient?.gate_verdict ?? '',
    orient?.wave_payloads?.pending_count ?? 0,
    orient?.change_folder ?? '',
  ].join('|');
  return createHash('sha256').update(key).digest('hex').slice(0, 12);
}

function readLastVerifyLine() {
  const p = join(root, 'gothamFiles/.gate/verify-last.json');
  if (!existsSync(p)) return null;
  try {
    const data = JSON.parse(readFileSync(p, 'utf8'));
    const last = data.last ?? data.entries?.[data.entries.length - 1];
    if (!last) return null;
    return `${last.claim ?? 'verify'} · exit ${last.exit ?? '?'} · ${last.summary ?? '—'}`;
  } catch {
    return null;
  }
}

export function writePatrolState(status, orient) {
  if (!status || !orient) return null;
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  const fingerprint = computeContextFingerprint(orient);
  const lines = [
    '# Patrol state',
    '',
    '> Fox-maintained — Alfred reads this instead of chat history. Bruce never edits.',
    '',
    `- **When:** ${new Date().toISOString()}`,
    `- **Mode:** ${orient.mode ?? detectMode()}`,
    `- **Phase / feature / sub-step:** ${orient.phase ?? '—'} / ${orient.feature ?? '—'} / ${orient.sub_step ?? '—'}`,
    `- **Track:** ${orient.track ?? 'gotham'}`,
    `- **Next:** ${orient.next ?? '—'}`,
    `- **Gate:** ${orient.gate_verdict ?? '—'}`,
    `- **Context fingerprint:** \`${fingerprint}\``,
  ];
  if (orient.context_tokens != null) {
    lines.push(
      `- **Context load:** ${orient.context_tokens} tokens (${orient.context_bytes ?? 0} bytes) · signal **${orient.context_signal ?? 'OK'}**`
    );
  }
  if (orient.change_folder) {
    lines.push('', '## Active change', `- **Folder:** ${orient.change_folder}`);
    const tasks = readFeatureTasks(orient.feature);
    if (tasks?.tasks?.length) {
      const done = tasks.tasks.filter((t) => t.passes).length;
      lines.push(`- **Tasks:** ${done}/${tasks.tasks.length} complete`);
    }
  }
  if (orient.rework) {
    lines.push(
      '',
      '## Rework',
      `- ${orient.rework.feature} resumes sub-step ${orient.rework.sub_step} — ${orient.rework.reason}`
    );
  }
  if (orient.gate_issues?.length) {
    lines.push('', '## Blockers', ...orient.gate_issues.slice(0, 3).map((i) => `- ${i.message}`));
  }
  if (orient.graph_engineering) {
    const loops = orient.graph_health
      ? Object.entries(orient.graph_health)
          .map(([k, v]) => `${k}:${v}`)
          .join(' · ')
      : '—';
    const topo = orient.feature_topology
      ? `${orient.feature_topology}${orient.graph_engineering_effective ? ' · graph active' : ' · loop only'}`
      : '—';
    const demo = orient.graph_pre_demo
      ? `pre-demo ${orient.graph_pre_demo.verdict}${orient.graph_pre_demo.pre_demo_ready ? ' · ready' : ' · Alfred fixing'}`
      : 'mid-loop health';
    const telem = orient.graph_node_telemetry;
    const budgetNote =
      telem?.over_budget?.length > 0
        ? ` · budget warn ${telem.over_budget.length} node(s)`
        : '';
    lines.push(
      '',
      '## Graph',
      `- **Work edge:** ${orient.phase ?? '—'} / ${orient.feature ?? '—'} / sub ${orient.sub_step ?? '—'} → gate ${orient.gate_verdict ?? '—'}`,
      `- **Topology:** ${topo}`,
      `- **IDs:** graph_id=${orient.graph_id ?? orient.feature ?? 'project'} · run_id=${orient.graph_run_id ?? telem?.run_id ?? '—'}`,
      `- **Loops:** ${loops}`,
      `- **Demo:** ${demo}${budgetNote}`,
      `- **Org graph:** ${orient.org_graph_source ?? 'default'}`
    );
  }
  const verify = readLastVerifyLine();
  if (verify) {
    lines.push('', '## Last verify', `- ${verify}`);
  }
  const receipts = readPatrolReceipts();
  if (receipts.length) {
    lines.push('', '## Last receipts');
    for (const r of receipts.slice(-3)) {
      lines.push(`- ${r.feature ?? '—'} sub ${r.sub_step ?? '—'}: ${r.shipped ?? r.summary ?? 'done'} · Gate ${r.gate ?? '—'}`);
    }
  }
  lines.push('', '## Next patrol', `- ${orient.next ?? '—'}`);
  const alfred = [];
  if (orient.wave_opportunity && orient.wave_payloads?.pending_count) {
    alfred.push(`Wave: ${orient.wave_payloads.pending_count} fresh Task(s) sub-step ${orient.wave_payloads.sub_step}`);
  }
  if (orient.robin_auto_dispatch && orient.robin_payloads?.worktree?.path) {
    alfred.push(`Worktree: ${orient.robin_payloads.opportunity?.robin} @ ${orient.robin_payloads.worktree.path}`);
  } else if (orient.robin_auto_dispatch) {
    alfred.push(`Robin: ${orient.robin_payloads?.opportunity?.robin} dispatched`);
  }
  if (orient.new_chat_required || orient.recommend_fresh_chat) {
    alfred.push('Fresh patrol — open new Agent chat; paste prompt from orientation.json → fresh_chat_prompt');
    const prompt = orient.fresh_chat_prompt ?? buildFreshChatPrompt(orient);
    if (prompt) alfred.push(`Next chat: ${prompt}`);
  }
  if (orient.context_signal === 'WARN') {
    alfred.push(`Context WARN — ${orient.context_tokens ?? '?'} tokens loaded; wrap up current sub-step`);
  }
  if (orient.context_signal === 'ROTATE') {
    alfred.push(`Context ROTATE — ${orient.context_tokens ?? '?'} tokens; fresh chat required before next heavy sub-step`);
  }
  if (alfred.length) {
    lines.push('', '## Alfred', ...alfred.map((a) => `- ${a}`));
  }
  const body = `${lines.join('\n')}\n`;
  writeFileSync(PATROL_STATE_PATH(), body);
  writeFileSync(join(root, 'gothamFiles/.gate/session-digest.md'), body);
  return PATROL_STATE_PATH();
}

export function isBrownfieldPatrol(track, mode) {
  return mode === 'RETROFIT' || track === 'bat-signal' || track === 'gotham-lite';
}

export function changeFolderSlug(fid) {
  const prd = findPrdPath(fid);
  if (prd) {
    const base = basename(prd, '.md');
    const stripped = base.replace(new RegExp(`^${fid}-`, 'i'), '');
    return stripped || fid.toLowerCase();
  }
  return fid.toLowerCase();
}

export function changeFolderRoot(fid) {
  return join(root, 'gothamFiles/changes', `${fid}-${changeFolderSlug(fid)}`);
}

export function changeFolderRel(fid) {
  return relPath(changeFolderRoot(fid));
}

function changeFolderTasksPath(fid) {
  const p = join(changeFolderRoot(fid), 'tasks.md');
  return existsSync(p) ? p : null;
}

/** OpenSpec-style change folder — RETROFIT / bat-signal / gotham-lite only. Fox creates; Alfred uses. */
export function ensureChangeFolder(fid, statusText, orient) {
  const config = readAlfredConfig();
  if (!configFlag(config, 'change_folders', true)) return null;
  const track = orient.track ?? statusText.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  const mode = orient.mode ?? detectMode();
  if (!isBrownfieldPatrol(track, mode)) return null;
  if (!fid || orient.phase !== 'feature_loop') return null;

  const folder = changeFolderRoot(fid);
  mkdirSync(folder, { recursive: true });
  const proposal = join(folder, 'proposal.md');
  const delta = join(folder, 'delta.md');
  const tasks = join(folder, 'tasks.md');
  const prd = findPrdPath(fid);
  const prdExcerpt = prd && existsSync(prd) ? readFileSync(prd, 'utf8').split('\n').slice(0, 12).join('\n') : '';

  if (!existsSync(proposal)) {
    writeFileSync(
      proposal,
      `# Proposal — ${fid}\n\n> Fox-generated change folder. Alfred maintains; Bruce approves demo only.\n\n## Why\n${prdExcerpt ? 'See PRD excerpt below.\n\n```\n' + prdExcerpt + '\n```' : 'Feature in progress.'}\n`
    );
  }
  if (!existsSync(delta)) {
    writeFileSync(
      delta,
      `# Spec delta — ${fid}\n\n## ADDED Requirements\n- (Alfred fills when scope is agreed)\n\n## MODIFIED Requirements\n- (none yet)\n`
    );
  }
  if (!existsSync(tasks)) {
    syncFeatureTasksFromExecution(fid);
    const taskData = readFeatureTasks(fid);
    const bullets =
      taskData?.tasks?.map((t) => `- [ ] ${t.id}: ${t.title}`).join('\n') ??
      '- [ ] T1: (sync from execution packet via Fox --tasks)';
    writeFileSync(tasks, `# Tasks — ${fid}\n\n${bullets}\n`);
  }
  return changeFolderRel(fid);
}

export function patrolSpecAnchor(fid, track = 'gotham', mode = detectMode()) {
  if (isBrownfieldPatrol(track, mode)) {
    const tasks = changeFolderTasksPath(fid);
    if (tasks) return tasks;
  }
  return featureSpecAnchor(fid);
}

/** Infer domain folder for living specs (OpenSpec-style). */
export function inferSpecDomain(fid) {
  const slug = changeFolderSlug(fid);
  const hay = `${fid} ${slug}`;
  const rules = [
    ['auth', /auth|login|signup|session|oauth|password|jwt/i],
    ['billing', /billing|payment|invoice|subscription|stripe|checkout/i],
    ['users', /user|profile|account|member/i],
    ['admin', /admin|dashboard|settings|console/i],
    ['notifications', /notif|email|sms|push/i],
    ['api', /api|webhook|integration|graphql/i],
  ];
  for (const [domain, re] of rules) {
    if (re.test(hay)) return domain;
  }
  return 'core';
}

/** Merge shipped change delta into domain spec library; archive folder. */
export function archiveChangeFolderIfShipped(fid, statusText) {
  if (!yamlBoolInFeature(statusText, fid, 'demo_approved')) return null;
  const folder = changeFolderRoot(fid);
  if (!existsSync(folder) || existsSync(join(folder, 'ARCHIVED'))) return null;

  const deltaPath = join(folder, 'delta.md');
  const domain = inferSpecDomain(fid);
  const domainDir = join(root, 'gothamFiles/specs', domain);
  mkdirSync(domainDir, { recursive: true });
  const specOut = join(domainDir, 'spec.md');
  const delta = existsSync(deltaPath) ? readFileSync(deltaPath, 'utf8') : '';
  const header = `# ${domain} — living spec\n\n> Source of truth for ${domain} behavior. Merged from shipped changes.\n\n`;
  const stamp = `\n\n---\n\n## ${fid} — ${changeFolderSlug(fid)} (${new Date().toISOString().slice(0, 10)})\n\n`;
  if (delta.trim()) {
    const body = existsSync(specOut) ? readFileSync(specOut, 'utf8') : header;
    writeFileSync(specOut, `${body.trimEnd()}${stamp}${delta}\n`);
  }
  writeFileSync(join(folder, 'ARCHIVED'), `${new Date().toISOString()}\n`);
  return { archived: changeFolderRel(fid), spec: relPath(specOut), domain };
}

/** Next free CR-NNN under gothamFiles/changes/ (+ archive/). */
export function nextCrId() {
  let max = 0;
  const dirs = [
    join(root, 'gothamFiles/changes'),
    join(root, 'gothamFiles/changes/archive'),
  ];
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    for (const name of readdirSync(dir)) {
      const m = name.match(/^CR-(\d+)/i);
      if (m) max = Math.max(max, Number(m[1]));
    }
  }
  return `CR-${String(max + 1).padStart(3, '0')}`;
}

export function findCrFolder(crId) {
  if (!crId) return null;
  const prefix = `${String(crId).toUpperCase()}-`;
  const dirs = [
    join(root, 'gothamFiles/changes'),
    join(root, 'gothamFiles/changes/archive'),
  ];
  for (const dir of dirs) {
    if (!existsSync(dir)) continue;
    const hit = readdirSync(dir).find((n) => n.toUpperCase().startsWith(prefix));
    if (hit) return join(dir, hit);
  }
  return null;
}

export function crApprovalPath(crId) {
  return join(root, 'gothamFiles/.approvals', `${String(crId).toUpperCase()}.cr`);
}

export function hasCrApproval(crId) {
  return Boolean(crId) && existsSync(crApprovalPath(crId));
}

function sanitizeCrSlug(slug) {
  return (
    String(slug || 'change')
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'change'
  );
}

/** Create CR-NNN-slug packet (proposal/impact/estimate/delta/tasks). */
export function ensureCrFolder(opts = {}) {
  const crId = String(opts.crId || nextCrId()).toUpperCase();
  let folder = findCrFolder(crId);
  if (folder && folder.includes(`${sep}archive${sep}`)) {
    return { ok: false, error: 'CR already archived', crId, folder: relPath(folder) };
  }
  if (!folder) {
    folder = join(root, 'gothamFiles/changes', `${crId}-${sanitizeCrSlug(opts.slug)}`);
    mkdirSync(folder, { recursive: true });
  }
  const summary = opts.summary || '(Alfred fills from Bruce brief)';
  const stubs = {
    'proposal.md': `# Proposal — ${crId}\n\n## Why\n${summary}\n\n## Requester\n- Bruce\n`,
    'impact.md': `# Impact — ${crId}\n\n- Features:\n- Contracts:\n- Data: (tables/columns/indexes/backfill/downtime — required when schema changes)\n- Risk:\n`,
    'estimate.md': `# Estimate — ${crId}\n\n- Size: S|M|L\n- Ceremony hint:\n`,
    'delta.md': `# Delta — ${crId}\n\n## ADDED\n- \n\n## MODIFIED\n- \n\n## DROPPED\n- \n`,
    'tasks.md': `# Tasks — ${crId}\n\n- [ ] (after Bruce *proceed* on CR)\n`,
  };
  for (const [name, body] of Object.entries(stubs)) {
    const p = join(folder, name);
    if (!existsSync(p)) writeFileSync(p, body);
  }
  return { ok: true, crId, folder: relPath(folder) };
}

export function approveCr(crId) {
  const id = String(crId || '').toUpperCase();
  if (!/^CR-\d+$/.test(id)) return { ok: false, error: 'pass CR-NNN' };
  const folder = findCrFolder(id);
  if (!folder || folder.includes(`${sep}archive${sep}`)) {
    return { ok: false, error: 'CR folder missing — Fox --cr-init first' };
  }
  mkdirSync(join(root, 'gothamFiles/.approvals'), { recursive: true });
  const path = crApprovalPath(id);
  const stamp = writeFoxApprovalStamp(path, {
    kind: 'cr',
    feature: id,
    source: 'fox',
    notes: '',
    approver: detectDeveloperIdentity(),
  });
  return { ok: true, crId: id, approval: relPath(path), folder: relPath(folder), stamp };
}

/** Append CR ship note to ROADMAP + CHANGELOG when present (scope-change parity). */
export function syncCrLedgerDocs(crId, delta = '') {
  const id = String(crId || '').toUpperCase();
  const date = new Date().toISOString().slice(0, 10);
  const summary = delta
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('#') && !l.startsWith('>')) || 'Approved change request archived';
  const roadmapPath = join(root, 'ROADMAP.md');
  if (existsSync(roadmapPath)) {
    const body = readFileSync(roadmapPath, 'utf8');
    if (!body.includes(`## ${id}`)) {
      const note = `\n## ${id} (${date})\n\n- ${summary.slice(0, 200)}\n`;
      writeFileSync(roadmapPath, `${body.trimEnd()}\n${note}`);
    }
  }
  const changelogPath = join(root, 'CHANGELOG.md');
  if (existsSync(changelogPath)) {
    const body = readFileSync(changelogPath, 'utf8');
    if (!body.includes(id)) {
      const entry = `\n## ${date}\n\n### Changed\n\n- ${id}: ${summary.slice(0, 200)}\n`;
      writeFileSync(changelogPath, `${body.trimEnd()}\n${entry}`);
    }
  }
  // FEATURE_LIST hint — Alfred still owns structural edits; stamp a CR footer when file exists
  const fl = join(root, 'gothamFiles/docs/FEATURE_LIST.md');
  if (existsSync(fl)) {
    const body = readFileSync(fl, 'utf8');
    if (!body.includes(`<!-- CR:${id} -->`)) {
      writeFileSync(fl, `${body.trimEnd()}\n\n<!-- CR:${id} archived ${date} — reconcile F-ids with CR delta -->\n`);
    }
  }
  return { roadmap: existsSync(roadmapPath), changelog: existsSync(changelogPath) };
}

/** Merge CR delta into living specs; sync ROADMAP/CHANGELOG; move folder to changes/archive/. */
export function archiveCrFolder(crId) {
  const id = String(crId || '').toUpperCase();
  if (!hasCrApproval(id)) return { ok: false, error: 'CR not approved — need .approvals/CR-NNN.cr' };
  const folder = findCrFolder(id);
  if (!folder) return { ok: false, error: 'CR folder missing' };
  if (folder.includes(`${sep}archive${sep}`)) return { ok: false, error: 'already archived' };

  const deltaPath = join(folder, 'delta.md');
  const delta = existsSync(deltaPath) ? readFileSync(deltaPath, 'utf8') : '';
  const domainDir = join(root, 'gothamFiles/specs', 'changes');
  mkdirSync(domainDir, { recursive: true });
  const specOut = join(domainDir, 'spec.md');
  const header = `# changes — living spec\n\n> Merged from approved CR packets.\n\n`;
  const stamp = `\n\n---\n\n## ${id} (${new Date().toISOString().slice(0, 10)})\n\n`;
  if (delta.trim()) {
    const body = existsSync(specOut) ? readFileSync(specOut, 'utf8') : header;
    writeFileSync(specOut, `${body.trimEnd()}${stamp}${delta}\n`);
  }
  const ledger = syncCrLedgerDocs(id, delta);
  const archDir = join(root, 'gothamFiles/changes/archive');
  mkdirSync(archDir, { recursive: true });
  const dest = join(archDir, basename(folder));
  if (existsSync(dest)) return { ok: false, error: 'archive destination exists' };
  renameSync(folder, dest);
  writeFileSync(join(dest, 'ARCHIVED'), `${new Date().toISOString()}\n`);
  return { ok: true, crId: id, archived: relPath(dest), spec: relPath(specOut), ledger };
}

/**
 * Under milestone freeze, new F-ids (not on frozen MS, not on unfrozen MS) need CR approval.
 * In-flight features listed on a frozen milestone may finish without a new CR.
 * Dual-track after first ship: F-ids in features[] but on no milestone = silent expand → CR.
 */
export function featureRequiresCrApproval(fid, statusText) {
  if (!fid) return false;
  const engagement = detectEngagementMode(statusText);
  if (engagement === 'incident') return false;
  const freeze = milestoneFreezeState(statusText);
  if (freeze.active) {
    if (freeze.allowed_features.includes(fid)) return false;
    const onUnfrozen = parseMilestones(statusText).some(
      (m) => !m.frozen && m.features.includes(fid)
    );
    if (onUnfrozen) return false;
    if (engagement === 'cr') {
      const current = yamlNestedVal(statusText, 'project', 'current_cr');
      return !hasCrApproval(current);
    }
    return true;
  }

  if (engagement === 'dual-track' && anyDemoApproved(statusText)) {
    const milestones = parseMilestones(statusText);
    if (!milestones.length) return false;
    const listed = milestones.some((m) => m.features.includes(fid));
    const known = parseFeatures(statusText).some((f) => f.id === fid);
    if (known && !listed) return true;
  }
  return false;
}

export function ensureBauQueue() {
  const p = join(root, 'gothamFiles/docs/BAU-QUEUE.md');
  if (!existsSync(p)) {
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(
      p,
      `# BAU queue\n\n| ID | Opened | Summary | Priority | Track | Status |\n|----|--------|---------|----------|-------|--------|\n`
    );
  }
  return relPath(p);
}

export function bauQueueDepth() {
  const p = join(root, 'gothamFiles/docs/BAU-QUEUE.md');
  if (!existsSync(p)) return 0;
  return readFileSync(p, 'utf8')
    .split('\n')
    .filter((l) => /^\|\s*BAU-\d+/i.test(l) && !/\b(done|closed|resolved)\b/i.test(l)).length;
}

function hoursSinceIso(iso) {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return (Date.now() - t) / (60 * 60 * 1000);
}

function legacyBoundaryPresent() {
  const dedicated = join(root, 'gothamFiles/docs/LEGACY-BOUNDARY.md');
  if (existsSync(dedicated) && readFileSync(dedicated, 'utf8').trim().length >= 40) return true;
  const ctx = readGothamDoc('PROJECT-CONTEXT.md') || '';
  return /^#{1,3}\s+Legacy boundary\b/im.test(ctx) && ctx.length >= 80;
}

function migratePlanDocsPresent() {
  const migDir = join(root, 'gothamFiles/docs/migrations');
  if (!existsSync(migDir)) return false;
  try {
    const names = readdirSync(migDir);
    const hasInventory = names.some((n) => /inventory/i.test(n));
    const hasPlan = names.some((n) => /plan/i.test(n));
    return hasInventory && hasPlan;
  } catch {
    return false;
  }
}

function featureHasParityEvidence(fid, statusText) {
  const gate = join(root, `gothamFiles/.gate/${fid}-parity.json`);
  if (existsSync(gate)) {
    try {
      const j = JSON.parse(readFileSync(gate, 'utf8'));
      if (j?.fixture || j?.compare || j?.pass === true) return true;
    } catch {
      /* fall through */
    }
  }
  const prd = readFeaturePrdText(fid, statusText);
  if (!prd) return false;
  return /\b(fixture\s+corpus|compare\s+command|parity\s+ac)\b/i.test(prd);
}

function readFeaturePrdText(fid, statusText) {
  const fromYaml = statusText.match(
    new RegExp(`^\\s+-\\s+id:\\s*${fid}\\b[\\s\\S]*?^\\s+prd_doc:\\s*["']?([^"'\\n]+)`, 'm')
  );
  const rel = fromYaml?.[1]?.trim();
  const candidates = [
    rel,
    `gothamFiles/docs/features/${fid}.md`,
    `docs/features/${fid}.md`,
  ].filter(Boolean);
  for (const c of candidates) {
    const p = c.startsWith('gothamFiles/') || c.startsWith('docs/') ? join(root, c) : join(root, c);
    if (existsSync(p)) return readFileSync(p, 'utf8');
  }
  const featDir = join(root, 'gothamFiles/docs/features');
  if (!existsSync(featDir)) return '';
  try {
    const hit = readdirSync(featDir).find((n) => n.startsWith(`${fid}-`) || n === `${fid}.md`);
    if (hit) return readFileSync(join(featDir, hit), 'utf8');
  } catch {
    /* empty */
  }
  return '';
}

function anyDemoApproved(statusText) {
  return parseFeatures(statusText).some((f) => yamlBoolInFeature(statusText, f.id, 'demo_approved'));
}

function incidentPostmortemPresent() {
  const dir = join(root, 'gothamFiles/docs/incidents');
  if (!existsSync(dir)) return false;
  try {
    return readdirSync(dir).some((n) => /postmortem/i.test(n) && n.endsWith('.md'));
  } catch {
    return false;
  }
}

/** Evidence gates for high-risk engagements (migrate / rewrite / hybrid / dual-track / incident / freeze→CR). */
export function pushEngagementEvidenceGates(phase, statusText, items, feature) {
  const engagement = detectEngagementMode(statusText);

  if (engagement === 'migrate') {
    if (['architecture', 'feature_loop'].includes(phase) && !migratePlanDocsPresent()) {
      push(
        items,
        phase === 'architecture' ? 'fail' : 'concern',
        'migrate: need gothamFiles/docs/migrations/*-inventory.md and *-plan.md'
      );
    }
    if (phase === 'feature_loop' && feature && yamlBoolInFeature(statusText, feature, 'code_review')) {
      const dry = join(root, 'gothamFiles/.gate/MN-dry-run.json');
      const rollback = join(root, 'gothamFiles/.gate/MN-rollback-drill.json');
      if (!existsSync(dry)) {
        push(items, 'fail', 'migrate: missing gothamFiles/.gate/MN-dry-run.json (staging dry-run) before demo');
      }
      if (!existsSync(rollback)) {
        push(
          items,
          'fail',
          'migrate: missing gothamFiles/.gate/MN-rollback-drill.json (rollback drill PASS) before demo'
        );
      }
      const cutover = join(root, 'gothamFiles/.gate/MN-cutover.json');
      if (yamlBoolInFeature(statusText, feature, 'demo_approved') && !existsSync(cutover)) {
        push(
          items,
          'concern',
          'migrate: demo approved without MN-cutover.json — record freeze window + cutover checklist before prod'
        );
      }
    }
  }

  if (engagement === 'rewrite' && ['architecture', 'feature_loop'].includes(phase)) {
    const path = join(root, 'gothamFiles/docs/REPLATFORM.md');
    if (!existsSync(path) || readFileSync(path, 'utf8').trim().length < 40) {
      push(items, phase === 'architecture' ? 'fail' : 'concern', 'rewrite: REPLATFORM.md seam map missing or thin');
    } else {
      const body = readFileSync(path, 'utf8');
      if (!/\b(fixture|parity|compare)\b/i.test(body)) {
        push(items, 'concern', 'rewrite: REPLATFORM.md should name fixture corpus / parity compare approach');
      }
    }
    if (
      phase === 'feature_loop' &&
      feature &&
      yamlBoolInFeature(statusText, feature, 'code_review') &&
      !featureHasParityEvidence(feature, statusText)
    ) {
      push(
        items,
        'fail',
        `rewrite: ${feature} needs parity evidence (.gate/${feature}-parity.json or PRD Fixture corpus + Compare command)`
      );
    }
  }

  if (engagement === 'hybrid' && ['architecture', 'feature_loop', 'discovery'].includes(phase)) {
    if (!legacyBoundaryPresent()) {
      push(
        items,
        phase === 'discovery' ? 'concern' : 'fail',
        'hybrid: LEGACY-BOUNDARY.md or PROJECT-CONTEXT.md § Legacy boundary required before build'
      );
    }
  }

  if (engagement === 'dual-track' && phase === 'feature_loop') {
    const freeze = milestoneFreezeState(statusText);
    const ships = demoApprovedCount(statusText);
    if (ships >= 1 && !freeze.active) {
      push(
        items,
        ships >= 2 ? 'fail' : 'concern',
        ships >= 2
          ? 'dual-track: 2+ features demo_approved without milestone freeze — set milestones[].frozen: true (*Freeze M[n] scope?*) before more ships'
          : 'dual-track: first shippable feature approved — offer *Freeze M[n] scope?* (new unlisted F-ids need CR; 2nd ship without freeze FAILS)'
      );
    }
    const backlog = discoveryBacklogCount(statusText);
    if (backlog > 8) {
      push(
        items,
        'concern',
        `dual-track: ${backlog} [discovery-backlog] items — freeze M[n] or resolve backlog (budget 8)`
      );
    }
  }

  if (
    phase === 'feature_loop' &&
    feature &&
    yamlBoolInFeature(statusText, feature, 'demo_approved') &&
    clientAcceptanceRequired(statusText)
  ) {
    if (!hasClientAcceptance(feature)) {
      push(
        items,
        'concern',
        `${feature}: client acceptance pending — Bruce *client accepted* (Fox --client-accept) → .approvals/${feature}.client`
      );
    }
  }

  if (engagement === 'incident') {
    const sev = (yamlNestedVal(statusText, 'incident', 'sev') || '').toUpperCase();
    const resolved = yamlNestedVal(statusText, 'incident', 'resolved_at');
    const prior = yamlNestedVal(statusText, 'incident', 'prior_engagement');
    if (!prior) {
      push(
        items,
        'concern',
        'incident: set incident.prior_engagement so Alfred can restore engagement_mode after resolve'
      );
    }
    const sevHard = /^SEV?\s*[12]$/.test(sev) || sev === '1' || sev === '2';
    if (resolved && sevHard && !incidentPostmortemPresent()) {
      const hrs = hoursSinceIso(resolved);
      if (hrs != null && hrs >= 48) {
        push(
          items,
          'fail',
          'incident: SEV1–2 postmortem overdue (>48h since resolved_at) — write gothamFiles/docs/incidents/INC-*-postmortem.md'
        );
      } else {
        push(
          items,
          'concern',
          'incident: SEV1–2 resolved — postmortem due within 48h of resolved_at'
        );
      }
    }
  }

  if (phase === 'feature_loop' && feature && featureRequiresCrApproval(feature, statusText)) {
    push(
      items,
      'fail',
      `${feature}: milestone freeze — say *change request* (Fox CR packet + Bruce *proceed*) before new scope`
    );
  }
}

export function gitAvailable() {
  return spawnSync('git', ['rev-parse', '--git-dir'], { cwd: root, encoding: 'utf8' }).status === 0;
}

/** Superpowers-style isolated worktree — Fox prepares when Robin auto-dispatches. */
export function prepareRobinWorktree(robin, fid, config) {
  if (!configFlag(config, 'robin_worktrees', true)) return null;
  if (!gitAvailable() || !robin || !fid) return null;
  if (!/^[a-z][a-z0-9_-]*$/i.test(String(robin))) {
    return { ok: false, reason: 'invalid Robin id — use letters, digits, "_" or "-"' };
  }
  if (!isValidFeatureId(fid)) return { ok: false, reason: 'invalid feature id — expected F followed by a positive integer' };

  const branch = `alfred/${String(robin).toLowerCase()}-${fid}`;
  const wtPath = join(WORKTREE_ROOT(), `${robin}-${fid}`);
  mkdirSync(WORKTREE_ROOT(), { recursive: true });

  if (existsSync(wtPath)) {
    return { path: relPath(wtPath), branch, existing: true };
  }

  const collision = spawnSync('git', ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`], {
    cwd: root,
    encoding: 'utf8',
  });
  if (collision.status === 0) {
    return { ok: false, branch, reason: `branch ${branch} already exists — choose another Robin/feature or remove it explicitly` };
  }
  const r = spawnSync('git', ['worktree', 'add', '-b', branch, wtPath, 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
  });
  if (r.status !== 0) {
    return {
      ok: false,
      branch,
      reason: `git worktree add failed; no branch was deleted: ${(r.stderr || r.stdout || 'unknown git error').trim()}`,
    };
  }
  return { ok: true, path: relPath(wtPath), branch, existing: false };
}

export function mergeRobinWorktree(robin, fid, deliverableRel) {
  if (!/^[a-z][a-z0-9_-]*$/i.test(String(robin ?? ''))) return { ok: false, reason: 'invalid Robin id' };
  if (!isValidFeatureId(fid)) return { ok: false, reason: 'invalid feature id — expected F followed by a positive integer' };
  const wtPath = join(WORKTREE_ROOT(), `${robin}-${fid}`);
  if (!existsSync(wtPath) || !deliverableRel) return { ok: false, reason: 'no worktree or deliverable' };

  const from = resolveContainedRelativePath(wtPath, deliverableRel);
  const to = resolveContainedRelativePath(root, deliverableRel);
  if (!from || !to) return { ok: false, reason: 'deliverable must be a contained relative path without symlink escape' };
  if (!existsSync(from)) return { ok: false, reason: 'deliverable missing in worktree' };
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, readFileSync(from, 'utf8'));
  spawnSync('git', ['worktree', 'remove', '--force', wtPath], { cwd: root, encoding: 'utf8' });
  return { ok: true, merged: deliverableRel };
}

/** Feature-level worktree for parallel feature lanes (second feature in parallel opportunity). */
export function prepareFeatureWorktree(fid, config) {
  if (!configFlag(config, 'feature_worktrees', true)) return null;
  if (!gitAvailable() || !fid) return null;
  if (!isValidFeatureId(fid)) return { ok: false, reason: 'invalid feature id — expected F followed by a positive integer' };
  const branch = `alfred/feature-${fid}`;
  const wtPath = join(WORKTREE_ROOT(), `feature-${fid}`);
  mkdirSync(WORKTREE_ROOT(), { recursive: true });
  if (existsSync(wtPath)) return { path: relPath(wtPath), branch, existing: true };
  const collision = spawnSync('git', ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`], {
    cwd: root,
    encoding: 'utf8',
  });
  if (collision.status === 0) {
    return { ok: false, branch, reason: `branch ${branch} already exists — remove it explicitly or choose another feature` };
  }
  const r = spawnSync('git', ['worktree', 'add', '-b', branch, wtPath, 'HEAD'], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) {
    return {
      ok: false,
      branch,
      reason: `git worktree add failed; no branch was deleted: ${(r.stderr || r.stdout || 'unknown git error').trim()}`,
    };
  }
  return { ok: true, path: relPath(wtPath), branch, existing: false };
}

export function storyShardPath(fid, taskId) {
  return join(root, `gothamFiles/.gate/${fid}-${taskId}-story.md`);
}

/** BMAD-style self-contained story shard — one task, minimal context. */
export function compileStoryShard(fid, taskId) {
  syncFeatureTasksFromExecution(fid);
  const data = readFeatureTasks(fid);
  const task = data?.tasks?.find((t) => t.id === taskId);
  if (!task) return null;
  const prd = findPrdPath(fid);
  const prdLines = prd && existsSync(prd) ? readFileSync(prd, 'utf8').split('\n').slice(0, 40).join('\n') : '';
  const deliverables = parseExecutionDeliverables(fid);
  const lines = [
    `# Story — ${fid} ${taskId}`,
    '',
    '> Fox-compiled — wave/Robin read this only, not full PRD.',
    '',
    `## Mission`,
    task.title,
    '',
    `## Acceptance`,
    task.ac ? `- AC ${task.ac}` : `- ${task.title}`,
    '',
    `## Deliverables`,
    ...Object.entries(deliverables).map(([k, v]) => `- ${k}: \`${v}\``),
    '',
    `## PRD excerpt`,
    '```',
    prdLines,
    '```',
    '',
    '## STOP WHEN',
    'Task scope done, lint-clean, no yaml edits.',
    '',
    '## DO NOT',
    'Extra scope, abstractions, project-status.yml flags.',
  ];
  const out = storyShardPath(fid, taskId);
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeFileSync(out, `${lines.join('\n')}\n`);
  return relPath(out);
}

function walkSuperpowersSkillDir(dir, skillName, depth = 0) {
  if (depth > 8 || !existsSync(dir)) return null;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    const p = join(dir, ent.name);
    if (ent.name === skillName && existsSync(join(p, 'SKILL.md'))) {
      return join(p, 'SKILL.md');
    }
    if (ent.name === 'skills' && existsSync(join(p, skillName, 'SKILL.md'))) {
      return join(p, skillName, 'SKILL.md');
    }
    const nested = walkSuperpowersSkillDir(p, skillName, depth + 1);
    if (nested) return nested;
  }
  return null;
}

/** Resolve Superpowers plugin skill to an absolute SKILL.md path (null when plugin not installed). */
export function resolveSuperpowersSkillPath(skillName) {
  if (!skillName) return null;
  const candidates = [
    join(root, `.cursor/skills/${skillName}/SKILL.md`),
    join(root, `.agents/skills/${skillName}/SKILL.md`),
    join(homedir(), `.cursor/skills/${skillName}/SKILL.md`),
    join(homedir(), `.agents/skills/${skillName}/SKILL.md`),
    join(homedir(), `.cursor/skills-cursor/${skillName}/SKILL.md`),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  const cacheRoot = join(homedir(), '.cursor/plugins/cache');
  return walkSuperpowersSkillDir(cacheRoot, skillName);
}

export function superpowersSkillsForOrient(phase, subStep, config) {
  const bundle = configFlag(config, 'superpowers_bundle', false);
  const strict = configFlag(config, 'superpowers_strict', true);
  if (!bundle && !strict) return [];
  if (phase !== 'feature_loop') return [];
  const step = String(subStep ?? '');
  const names = ['verification-before-completion', 'test-driven-development'];
  if (['3', '4', '4.5'].includes(step)) names.push('systematic-debugging');
  if (step === '4' || step === '5') names.push('finishing-a-development-branch');
  const resolved = [];
  for (const name of [...new Set(names)]) {
    const path = resolveSuperpowersSkillPath(name);
    if (path) resolved.push(path);
  }
  return resolved;
}

export function computeContextBudget(orient, config) {
  const maxFiles = maxContextFiles(config);
  const pending = orient?.wave_payloads?.pending_count ?? 0;
  const waveRequired =
    pending >= 2 && waveExecutorEnabled(config) && configFlag(config, 'wave_auto_dispatch', true);
  return {
    max_files: maxFiles,
    wave_pending: pending,
    wave_required: waveRequired,
    recommend_fresh_chat: !!(orient?.recommend_fresh_chat || orient?.new_chat_required),
    session_sub_steps: orient?.session_sub_step_count ?? 0,
    utilization: waveRequired ? 'delegate_wave' : pending > 0 ? 'lean' : 'ok',
  };
}

/** GSD-style parallel brownfield map — Fox writes MAP-REPORT.md. */
export function mapCodebase(force = false) {
  const out = join(root, 'gothamFiles/docs/MAP-REPORT.md');
  if (existsSync(out) && !force) return { action: 'skip', path: relPath(out) };
  generateProjectContext();
  discoverStandards(force);
  const ctx = existsSync(join(root, 'gothamFiles/docs/PROJECT-CONTEXT.md'))
    ? readFileSync(join(root, 'gothamFiles/docs/PROJECT-CONTEXT.md'), 'utf8')
    : '';
  const std = existsSync(join(root, 'gothamFiles/docs/STANDARDS.md'))
    ? readFileSync(join(root, 'gothamFiles/docs/STANDARDS.md'), 'utf8')
    : '';
  const sources = collectSourceFiles();
  const domains = {};
  const languages = {};
  const tests = [];
  const routeFiles = [];
  const debt = [];
  const largeFiles = [];
  for (const f of sources.slice(0, 500)) {
    const rel = relPath(f);
    const top = rel.split('/')[0];
    domains[top] = (domains[top] ?? 0) + 1;
    const ext = rel.match(/(\.[a-z0-9]+)$/i)?.[1]?.toLowerCase() ?? '(none)';
    languages[ext] = (languages[ext] ?? 0) + 1;
    let body = '';
    try {
      body = readFileSync(f, 'utf8');
    } catch {
      continue;
    }
    const lineCount = body.split('\n').length;
    if (lineCount > 300) largeFiles.push({ file: rel, lines: lineCount });
    if (/(^|[/\\])(__tests__|tests?|spec)([/\\]|$)|\.(test|spec)\./i.test(rel)) tests.push(rel);
    if (/\b(app|router)\.(get|post|put|patch|delete)\s*\(|@(Get|Post|Put|Patch|Delete)\b|route\s*:\s*['"`]/.test(body)) {
      routeFiles.push(rel);
    }
    const todoCount = (body.match(/\b(TODO|FIXME|HACK)\b/g) ?? []).length;
    if (todoCount) debt.push({ file: rel, markers: todoCount });
  }
  const topLarge = largeFiles.sort((a, b) => b.lines - a.lines).slice(0, 10);
  const topDebt = debt.sort((a, b) => b.markers - a.markers).slice(0, 10);
  const lines = [
    '# Codebase map',
    '',
    `> Fox-generated ${new Date().toISOString().slice(0, 10)} — Alfred uses on explore/retrofit.`,
    '',
    '## Layout density',
    ...Object.entries(domains).map(([k, v]) => `- \`${k}/\` — ${v} source files sampled`),
    '',
    '## Languages',
    ...Object.entries(languages).sort((a, b) => b[1] - a[1]).map(([ext, count]) => `- \`${ext}\` — ${count}`),
    '',
    '## Tests',
    `- ${tests.length} test/spec files detected`,
    ...tests.slice(0, 20).map((file) => `- \`${file}\``),
    '',
    '## Route and endpoint signals',
    `- ${routeFiles.length} files contain route declarations`,
    ...routeFiles.slice(0, 20).map((file) => `- \`${file}\``),
    '',
    '## Maintainability signals',
    ...(topLarge.length ? topLarge.map((item) => `- Large: \`${item.file}\` — ${item.lines} lines`) : ['- No files over 300 lines in sample']),
    ...(topDebt.length ? topDebt.map((item) => `- Debt markers: \`${item.file}\` — ${item.markers}`) : ['- No TODO/FIXME/HACK markers in sample']),
    '',
    '## Project context',
    ctx.trim() || '(run Fox --context)',
    '',
    '## Standards',
    std.trim() || '(run Fox --discover-standards)',
  ];
  mkdirSync(join(root, 'gothamFiles/docs'), { recursive: true });
  writeFileSync(out, `${lines.join('\n')}\n`);
  return {
    action: 'written',
    path: relPath(out),
    sampled_files: Math.min(sources.length, 500),
    domains,
    languages,
    tests: tests.length,
    route_files: routeFiles.length,
    debt_files: debt.length,
  };
}

/** Spec Kit converge + OpenSpec drift — auto-patch TRACEABILITY hints. */
export function runSpecReconcile(fid, statusText) {
  const converge = runFeatureConverge(fid, statusText);
  const drift = detectSpecDrift(fid);
  const patches = [];
  if (!drift.ok) {
    for (const f of drift.drift) {
      patches.push({ file: f, action: 'update TRACEABILITY or PRD for impl change' });
    }
    const tracePath = join(root, 'gothamFiles/docs/TRACEABILITY.md');
    if (existsSync(tracePath) && drift.drift.length) {
      const note = `\n| ${fid} | drift | ${drift.drift[0]} | pending reconcile ${new Date().toISOString().slice(0, 10)} |\n`;
      if (!readFileSync(tracePath, 'utf8').includes('drift')) {
        writeFileSync(tracePath, `${readFileSync(tracePath, 'utf8').trimEnd()}${note}`);
        patches.push({ file: 'gothamFiles/docs/TRACEABILITY.md', action: 'drift row appended' });
      }
    }
  }
  const result = {
    verdict: converge.verdict === 'FAIL' || !drift.ok ? 'FAIL' : converge.verdict,
    converge: converge.verdict,
    drift: drift.ok ? 'none' : drift.drift,
    patches,
  };
  const p = join(root, `gothamFiles/.gate/${fid}-reconcile.json`);
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeJsonAtomic(p, { ...result, at: new Date().toISOString() });
  return result;
}

/** Export tasks as issue markdown (GitLab/GitHub — Alfred runs when Bruce asks). */
/**
 * Export pending feature tasks as tracker issues.
 *
 * When ALFRED_GITLAB_TOKEN + ALFRED_GITLAB_PROJECT_ID are set, issues are
 * created via the GitLab REST API.  When ALFRED_GITHUB_TOKEN +
 * ALFRED_GITHUB_REPO (format: owner/repo) are set, GitHub is used instead.
 * Falls back to writing markdown files under gothamFiles/.gate/{fid}-issues/
 * when no token is present (original behaviour).
 *
 * The manifest.json in that directory records which issues were created (with
 * their remote URLs and IDs when the API path was taken).
 */
export function exportTasksToIssues(fid, provider = 'auto') {
  syncFeatureTasksFromExecution(fid);
  const data = readFeatureTasks(fid);
  if (!data?.tasks?.length) return { ok: false, reason: 'no tasks' };

  const dir = join(root, `gothamFiles/.gate/${fid}-issues`);
  mkdirSync(dir, { recursive: true });

  const pending = data.tasks.filter((t) => !t.passes);

  // Detect active provider from environment.
  const gitlabToken = process.env.ALFRED_GITLAB_TOKEN;
  const gitlabProject = process.env.ALFRED_GITLAB_PROJECT_ID;
  const githubToken = process.env.ALFRED_GITHUB_TOKEN;
  const githubRepo = process.env.ALFRED_GITHUB_REPO; // owner/repo

  const resolvedProvider =
    provider !== 'auto'
      ? provider
      : gitlabToken && gitlabProject
      ? 'gitlab'
      : githubToken && githubRepo
      ? 'github'
      : 'file';

  const issues = pending.map((t) => {
    const title = `[${fid}] ${t.id}: ${t.title}`;
    const body = `## ${fid} ${t.id}\n\n${t.title}\n\n---\n_Alfred task export · ${resolvedProvider}_`;
    const slug = `${t.id}-${t.title.slice(0, 40).replace(/[^a-z0-9]+/gi, '-')}`.toLowerCase();
    const localPath = join(dir, `${slug}.md`);
    writeFileSync(localPath, `# ${title}\n\n${body}\n`);
    return { id: t.id, title, body, path: relPath(localPath), provider: resolvedProvider };
  });

  // API creation (synchronous via spawnSync + node -e to avoid async top-level).
  if (resolvedProvider === 'gitlab' && gitlabToken && gitlabProject) {
    for (const issue of issues) {
      const result = _postIssueGitLab(gitlabProject, gitlabToken, issue.title, issue.body);
      if (result.ok) {
        issue.remote_id = result.id;
        issue.remote_url = result.web_url;
      } else {
        issue.remote_error = result.error;
      }
    }
  } else if (resolvedProvider === 'github' && githubToken && githubRepo) {
    for (const issue of issues) {
      const result = _postIssueGitHub(githubRepo, githubToken, issue.title, issue.body);
      if (result.ok) {
        issue.remote_id = result.number;
        issue.remote_url = result.html_url;
      } else {
        issue.remote_error = result.error;
      }
    }
  }

  const manifest = { feature: fid, provider: resolvedProvider, at: new Date().toISOString(), issues };
  writeJsonAtomic(join(dir, 'manifest.json'), manifest);
  return { ok: true, count: issues.length, dir: relPath(dir), manifest };
}

function _httpsPost(hostname, path, headers, body) {
  // Synchronous HTTPS POST via a child Node process so alfred-lib stays sync.
  const { spawnSync } = await_require_spawn();
  const script = `
const https = require('https');
const body = ${JSON.stringify(JSON.stringify(body))};
const req = https.request(
  { hostname: ${JSON.stringify(hostname)}, path: ${JSON.stringify(path)}, method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), ...${JSON.stringify(headers)} } },
  (res) => {
    let data = '';
    res.on('data', (chunk) => { data += chunk; });
    res.on('end', () => {
      try { process.stdout.write(JSON.stringify({ status: res.statusCode, body: JSON.parse(data) })); }
      catch { process.stdout.write(JSON.stringify({ status: res.statusCode, body: data })); }
    });
  }
);
req.on('error', (err) => { process.stdout.write(JSON.stringify({ error: err.message })); });
req.write(body);
req.end();
`;
  const result = spawnSync(process.execPath, ['-e', script], { encoding: 'utf8', timeout: 30000, shell: false });
  if (result.status !== 0 || !result.stdout) return { ok: false, error: result.stderr?.trim() ?? 'no response' };
  try {
    const parsed = JSON.parse(result.stdout);
    if (parsed.error) return { ok: false, error: parsed.error };
    if (parsed.status >= 400) return { ok: false, error: `HTTP ${parsed.status}`, body: parsed.body };
    return { ok: true, ...parsed.body };
  } catch {
    return { ok: false, error: 'invalid response JSON' };
  }
}

function _postIssueGitLab(projectId, token, title, description) {
  return _httpsPost(
    'gitlab.com',
    `/api/v4/projects/${encodeURIComponent(projectId)}/issues`,
    { 'PRIVATE-TOKEN': token },
    { title, description }
  );
}

function _postIssueGitHub(ownerRepo, token, title, body) {
  const [owner, repo] = ownerRepo.split('/');
  return _httpsPost(
    'api.github.com',
    `/repos/${owner}/${repo}/issues`,
    { Authorization: `token ${token}`, 'User-Agent': 'alfred-bat-computer/1.0', Accept: 'application/vnd.github+json' },
    { title, body }
  );
}

const HEADLESS_PATH = () => join(root, 'gothamFiles/.gate/headless-patrol.json');

/** Ralph-style headless patrol — one iteration; stops before demo gate. */
export function runHeadlessPatrolOnce(fid, config) {
  if (!configFlag(config, 'headless_patrol', false)) {
    return { ok: false, reason: 'headless_patrol disabled — Bruce standing order required' };
  }
  let state = { feature: fid, iterations: 0, max_iterations: 20, status: 'idle' };
  if (existsSync(HEADLESS_PATH())) {
    try {
      state = { ...state, ...JSON.parse(readFileSync(HEADLESS_PATH(), 'utf8')) };
    } catch {
      /* fresh */
    }
  }
  if (state.iterations >= state.max_iterations) {
    return { ok: false, reason: 'max iterations reached', state };
  }
  const status = readStatus();
  if (!status) return { ok: false, reason: 'no project-status.yml' };
  const sub = nextFeatureSubStep(status.text, fid);
  if (sub.step === '5' || sub.step === 'done') {
    state.status = 'awaiting_demo';
    writeJsonAtomic(HEADLESS_PATH(), state);
    return { ok: false, reason: 'demo gate — Bruce must say I approve', state };
  }
  syncFeatureTasksFromExecution(fid);
  const tasks = readFeatureTasks(fid);
  const nextTask = tasks?.tasks?.find((t) => !t.passes);
  state.iterations += 1;
  state.status = 'running';
  state.current_sub_step = sub.step;
  state.next_task = nextTask?.id ?? null;
  state.at = new Date().toISOString();
  if (nextTask) compileStoryShard(fid, nextTask.id);
  writeJsonAtomic(HEADLESS_PATH(), state);
  // Laptop sequential — never hand executors a Task spawn brief.
  if (sequentialDispatchRequired(config)) {
    return {
      ok: true,
      state,
      dispatch: null,
      sequential_dispatch: true,
      story: nextTask ? relPath(storyShardPath(fid, nextTask.id)) : null,
      alfred_role:
        'SEQUENTIAL — complete next_task in the main executor; do not spawn Task/Robin subagents',
    };
  }
  const wave = buildWavePayloads({ text: status.text, phase: status.phase, feature: fid }, sub.step, {
    auto_dispatch: true,
  });
  return {
    ok: true,
    state,
    dispatch: wave?.waves?.[0]?.dispatch ?? null,
    sequential_dispatch: false,
    story: nextTask ? relPath(storyShardPath(fid, nextTask.id)) : null,
  };
}

export function writeIdeRules() {
  return relPath(writeAlfredProjectRule(root));
}

export function applyStackPreset(constraintsText = '') {
  const presetDir = join(root, '.cursor/skills/alfred/templates/presets');
  if (!existsSync(presetDir)) return null;
  const hay = constraintsText.toLowerCase();
  for (const name of readdirSync(presetDir).filter((f) => f.endsWith('.toml'))) {
    const filePath = join(presetDir, name);
    const text = readFileSync(filePath, 'utf8');
    const match = text.match(/^match\s*=\s*"(.+)"$/m)?.[1];
    if (!match) continue;
    const re = new RegExp(match, 'i');
    if (re.test(hay)) {
      const presetName = name.replace(/\.toml$/, '');
      const stack = {};
      for (const m of text.matchAll(/^(\w+)\s*=\s*"([^"]*)"\s*$/gm)) {
        if (['name', 'match'].includes(m[1])) continue;
        const section = text.slice(0, m.index).match(/\[(\w+)\][^\[]*$/m)?.[1];
        if (section === 'stack') stack[m[1]] = m[2];
      }
      const layersMatch = text.match(/^\[manifest_hints\][\s\S]*?^layers\s*=\s*\[([^\]]*)\]/m);
      const hintLayers = layersMatch
        ? layersMatch[1]
            .split(',')
            .map((s) => s.trim().replace(/"/g, ''))
            .filter(Boolean)
        : [];
      const projectType = text.match(/^\[project\][\s\S]*?^type\s*=\s*"([^"]*)"/m)?.[1] ?? null;
      return {
        preset: presetName,
        path: `.cursor/skills/alfred/templates/presets/${name}`,
        stack,
        manifest_hints: { layers: hintLayers },
        project_type: projectType,
      };
    }
  }
  return null;
}

/** Delivery tiers — Fox infers; Bruce overrides via yaml or alfred.toml. Gates scale with tier; demo approval stays sacred. */
const DELIVERY_TIER_ORDER = ['nano', 'micro', 'lite', 'standard', 'enterprise'];

const DELIVERY_CONFIG_PRESETS = {
  nano: {
    graph_engineering: 'false',
    graph_node_token_budget: '0',
    superpowers_strict: 'false',
    superpowers_bundle: 'false',
    post_ship_requires_solstice: 'false',
    skip_observability_lite: 'true',
    kickoff_research: 'false',
  },
  micro: {
    ceremony_tier: 'lite',
    graph_engineering: 'false',
    graph_node_token_budget: '0',
    e2e_required: 'false',
    rendered_quality_required: 'false',
    ui_demo_evidence_required: 'false',
    impeccable_required: 'true',
    superpowers_strict: 'false',
    superpowers_bundle: 'false',
    post_ship_requires_solstice: 'false',
    skip_observability_lite: 'true',
    sast_required: 'false',
    kickoff_research: 'false',
    skill_procurement_express: 'true',
    max_context_files: '3',
    lean_compact: 'true',
    playbook_substep_compile: 'true',
    plan_check_required: 'false',
    migration_review_required: 'false',
    query_review_required: 'false',
    external_api_resilience_required: 'false',
  },
  lite: {
    graph_engineering: 'false',
    graph_node_token_budget: '0',
    skip_observability_lite: 'true',
    skill_procurement_express: 'true',
    kickoff_research: 'false',
    superpowers_bundle: 'false',
    migration_review_required: 'false',
    query_review_required: 'false',
    external_api_resilience_required: 'false',
  },
  standard: {
    graph_engineering: 'false',
    rendered_quality_required: 'true',
    superpowers_strict: 'true',
    post_ship_requires_solstice: 'true',
    sast_required: 'false',
    migration_review_required: 'true',
    query_review_required: 'true',
    external_api_resilience_required: 'true',
  },
  enterprise: {
    graph_engineering: 'false',
    rendered_quality_required: 'true',
    superpowers_strict: 'true',
    post_ship_requires_solstice: 'true',
    sast_required: 'true',
    client_acceptance_required: 'false',
    migration_review_required: 'true',
    query_review_required: 'true',
    external_api_resilience_required: 'true',
  },
};

export function readExplicitAlfredTomlKeys() {
  const p = join(root, 'alfred.toml');
  if (!existsSync(p)) return new Set();
  const keys = new Set();
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const m = line.match(/^\s*([a-z_][a-z0-9_]*)\s*=/);
    if (m) keys.add(m[1]);
  }
  return keys;
}

export function deliveryModeAuto(config = {}) {
  const mode = String(config.delivery_mode ?? 'auto').trim();
  return !mode || mode === 'auto';
}

function buildDeliverySignalCorpus(statusText = '') {
  return [
    statusText,
    yamlNestedVal(statusText, 'project', 'description') ?? '',
    readGothamDoc('CONSTRAINTS.md'),
    readGothamDoc('NFR.md'),
    readGothamDoc('FEATURE_LIST.md'),
  ].join('\n');
}

/** Infer delivery tier from track, scope, and brief signals — orthogonal to workflow_profile. */
export function inferDeliveryTier(opts = {}) {
  const statusText = opts.statusText ?? readStatus()?.text ?? '';
  const track = opts.track ?? yamlNestedVal(statusText, 'project', 'track') ?? 'gotham';
  const featureCount = opts.featureCount ?? parseFeatures(statusText).length;

  if (track === 'nano' || track === 'bat-signal') return 'nano';

  const explicit = yamlNestedVal(statusText, 'project', 'delivery_tier');
  if (explicit && DELIVERY_TIER_ORDER.includes(explicit)) return explicit;

  const trackYaml = yamlNestedVal(statusText, 'project', 'track') ?? track;
  if (trackYaml === 'oracle') return 'enterprise';

  const corpus = buildDeliverySignalCorpus(statusText);
  const projectType = yamlNestedVal(statusText, 'project', 'type') ?? '';
  const hasDb = /\b(database|postgres|mysql|sqlite|mongodb|drizzle|prisma|supabase|d1|orm)\b/i.test(corpus);
  const authExplicitlyNone =
    /\b(no login|no auth|without login|no signup|no user account|authentication:\s*none|auth:\s*none)\b/i.test(
      corpus
    );
  const hasAuth =
    !authExplicitlyNone &&
    /\b(login|signup|sign up|auth|user account|dashboard|admin|rbac|oauth|session)\b/i.test(corpus);
  const hasCompliance = /\b(GDPR|HIPAA|SOC2|PCI|regulated|PII)\b/i.test(corpus);
  const microSignals =
    /\b(landing page|brochure|marketing site|portfolio site|small website|static site|single page|one.?page site|promo site|brochureware|coming soon|frontend only|pages only|no backend)\b/i.test(
      corpus
    );
  const isMicroSite =
    !hasDb &&
    !hasAuth &&
    !hasCompliance &&
    featureCount <= 3 &&
    (microSignals || (projectType === 'web-app' && featureCount <= 2 && microSignals));

  if (isMicroSite) return 'micro';

  const teamState = readTeamState(statusText);
  if (teamState.ceremony_tier === 'enterprise' || featureCount > 20 || hasCompliance) return 'enterprise';
  if (teamState.ceremony_tier === 'lite' || featureCount <= 5) return 'lite';
  return 'standard';
}

function buildDeliveryPhases(tier, profile, statusText) {
  const projectType = yamlNestedVal(statusText, 'project', 'type') ?? '';
  const devops = inferDevOpsRequired({
    statusText,
    constraints: readGothamDoc('CONSTRAINTS.md'),
    nfr: readGothamDoc('NFR.md'),
  }).required;

  const phase = (id, required, depth = 'full', skipReason = null) => ({
    id,
    required,
    depth,
    ...(skipReason ? { skip_reason: skipReason } : {}),
  });

  if (tier === 'nano') {
    return {
      discovery: phase('discovery', false, 'skip', 'nano/bat-signal — no planning phase'),
      prd: phase('prd', false, 'skip'),
      architecture: phase('architecture', false, 'skip'),
      design_system: phase('design_system', false, 'skip'),
      feature_loop: phase('feature_loop', true, 'fix-only'),
      production_readiness: phase('production_readiness', false, 'skip'),
      platform_ops: phase('platform_ops', false, 'skip'),
      post_ship: phase('post_ship', false, 'skip'),
    };
  }

  if (tier === 'micro') {
    return {
      discovery: phase('discovery', true, 'minimal'),
      prd: phase('prd', true, 'thin', 'one-page PRDs; batch in single turn'),
      architecture: phase('architecture', true, 'merged', 'ARCHITECTURE.md + DX_SETUP only'),
      design_system: phase(
        'design_system',
        false,
        'skip',
        'tokens + DESIGN.md in F1 foundation — no standalone phase'
      ),
      feature_loop: phase('feature_loop', true, 'full'),
      production_readiness: phase('production_readiness', false, 'optional', 'Bruce may request Solstice'),
      platform_ops: phase('platform_ops', false, 'skip', 'no hosted infra'),
      post_ship: phase('post_ship', true, 'minimal'),
    };
  }

  if (tier === 'lite') {
    return {
      discovery: phase('discovery', true, 'standard'),
      prd: phase('prd', true, 'standard'),
      architecture: phase('architecture', true, 'lite', 'merged docs where tier allows'),
      design_system: phase(
        'design_system',
        profile.requires_design_system === true && projectHasUiSurface(statusText),
        profile.requires_design_system ? 'standard' : 'skip'
      ),
      feature_loop: phase('feature_loop', true, 'full'),
      production_readiness: phase('production_readiness', true, 'recommended'),
      platform_ops: phase('platform_ops', devops, devops ? 'lite' : 'skip'),
      post_ship: phase('post_ship', true, 'standard'),
    };
  }

  if (tier === 'enterprise') {
    return {
      discovery: phase('discovery', true, 'full'),
      prd: phase('prd', true, 'full'),
      architecture: phase('architecture', true, 'full'),
      design_system: phase(
        'design_system',
        profile.requires_design_system === true && projectHasUiSurface(statusText),
        'full'
      ),
      feature_loop: phase('feature_loop', true, 'full'),
      production_readiness: phase('production_readiness', true, 'mandatory'),
      platform_ops: phase('platform_ops', devops, 'full'),
      post_ship: phase('post_ship', true, 'full'),
    };
  }

  // standard
  return {
    discovery: phase('discovery', true, 'full'),
    prd: phase('prd', true, 'full'),
    architecture: phase('architecture', true, 'full'),
    design_system: phase(
      'design_system',
      profile.requires_design_system === true && projectHasUiSurface(statusText),
      'full'
    ),
    feature_loop: phase('feature_loop', true, 'full'),
    production_readiness: phase('production_readiness', true, 'recommended'),
    platform_ops: phase('platform_ops', devops, devops ? 'standard' : 'skip'),
    post_ship: phase('post_ship', true, 'standard'),
  };
}

function buildDeliveryGates(tier) {
  const on = (id, level = 'required') => ({ id, level });
  const off = (id, level = 'skip') => ({ id, level });

  const common = [
    on('demo_approval', 'required'),
    on('fox_verify', 'required'),
    on('openapi_ac_mapping', tier === 'micro' ? 'required' : 'required'),
    on('traceability', tier === 'nano' ? 'skip' : 'required'),
  ];

  const byTier = {
    nano: [
      off('converge'),
      off('design_gate'),
      off('rendered_quality'),
      off('sast'),
      off('solstice'),
      off('platform_ops'),
      off('graph_check'),
    ],
    micro: [
      on('converge'),
      on('design_gate', 'concerns'),
      off('rendered_quality'),
      off('e2e'),
      off('observability_3_5'),
      off('sast'),
      off('solstice'),
      off('platform_ops'),
      off('graph_check'),
    ],
    lite: [
      on('converge'),
      on('design_gate', 'concerns'),
      on('rendered_quality', 'concerns'),
      off('e2e'),
      off('graph_check'),
      on('solstice', 'optional'),
    ],
    standard: [
      on('converge'),
      on('design_gate'),
      on('rendered_quality'),
      on('sast', 'concerns'),
      on('solstice', 'recommended'),
      on('graph_check', 'optional'),
    ],
    enterprise: [
      on('converge'),
      on('design_gate'),
      on('rendered_quality'),
      on('sast'),
      on('solstice', 'required'),
      on('graph_check', 'optional'),
      on('legal_review'),
    ],
  };

  return [...common, ...(byTier[tier] ?? byTier.standard)];
}

function buildDeliveryQualityTier(tier) {
  return {
    code: tier === 'enterprise' ? 'strict' : tier === 'standard' ? 'full' : tier === 'micro' ? 'lean' : 'balanced',
    db_review: tier !== 'nano' && tier !== 'micro' ? 'full' : tier === 'micro' ? 'minimal' : 'skip',
    design: tier === 'micro' ? 'tokens-in-f1' : tier === 'lite' ? 'design-system-optional' : 'full',
    tests: tier === 'nano' ? 'smoke-only' : 'ac-mapped',
  };
}

function buildDeliveryTokenBudget(tier) {
  const budgets = {
    nano: { max_context_files: 2, secondary_budget_bytes: 12000, lean: true },
    micro: { max_context_files: 3, secondary_budget_bytes: 20000, lean: true },
    lite: { max_context_files: 3, secondary_budget_bytes: 32000, lean: true },
    standard: { max_context_files: 5, secondary_budget_bytes: 48000, lean: true },
    enterprise: { max_context_files: 5, secondary_budget_bytes: 64000, lean: false },
  };
  return budgets[tier] ?? budgets.standard;
}

function buildDeliveryReasons(tier, statusText, featureCount, track) {
  const reasons = [];
  if (track === 'bat-signal' || track === 'nano') reasons.push(`track:${track}`);
  if (tier === 'micro') {
    reasons.push('brochure/landing signals', 'no auth/db/compliance', `features:${featureCount}`);
  }
  if (tier === 'lite') reasons.push(`≤5 features or lite ceremony`, `features:${featureCount}`);
  if (tier === 'enterprise') {
    const corpus = buildDeliverySignalCorpus(statusText);
    if (/\b(GDPR|HIPAA|SOC2)\b/i.test(corpus)) reasons.push('compliance signal');
    if (featureCount > 20) reasons.push(`features:${featureCount}`);
    if ((yamlNestedVal(statusText, 'project', 'track') ?? '') === 'oracle') reasons.push('oracle track');
  }
  if (tier === 'standard') reasons.push('default product delivery depth');
  return reasons;
}

function formatDeliverySummary(tier, phases, reasons) {
  const skipped = Object.entries(phases)
    .filter(([, v]) => !v.required)
    .map(([k]) => k)
    .slice(0, 4);
  const skipNote = skipped.length ? ` · skip: ${skipped.join(', ')}` : '';
  return `${tier} delivery (${reasons.slice(0, 3).join(', ') || 'inferred'})${skipNote}`;
}

/** Full adaptive delivery profile — exposed in orientation.json for Alfred routing. */
export function resolveDeliveryProfile(opts = {}) {
  const statusText = opts.statusText ?? readStatus()?.text ?? '';
  const track = opts.track ?? yamlNestedVal(statusText, 'project', 'track') ?? 'gotham';
  const featureCount = opts.featureCount ?? parseFeatures(statusText).length;
  const rawConfig = opts.config ?? readAlfredConfig();
  const tier = inferDeliveryTier({ statusText, track, featureCount, config: rawConfig });
  const profile = inferWorkflowProfile({
    statusText,
    description: yamlNestedVal(statusText, 'project', 'description') ?? '',
    constraints: readGothamDoc('CONSTRAINTS.md'),
    nfr: readGothamDoc('NFR.md'),
    featureList: readGothamDoc('FEATURE_LIST.md'),
  });
  const phases = buildDeliveryPhases(tier, profile, statusText);
  const gates = buildDeliveryGates(tier);
  const quality = buildDeliveryQualityTier(tier);
  const token = buildDeliveryTokenBudget(tier);
  const reasons = buildDeliveryReasons(tier, statusText, featureCount, track);

  return {
    tier,
    mode: deliveryModeAuto(rawConfig) ? 'auto' : 'manual',
    reasons,
    phases,
    gates,
    quality,
    token,
    config_preset: DELIVERY_CONFIG_PRESETS[tier] ?? {},
    summary: formatDeliverySummary(tier, phases, reasons),
    escalate_triggers: [
      'auth or user accounts added',
      'database or API introduced',
      'compliance signal (GDPR/HIPAA/SOC2)',
      'feature count exceeds tier cap',
      'Bruce says *full ceremony* or *upgrade delivery*',
    ],
  };
}

/** Merge tier presets into config — never overrides explicit alfred.toml keys when delivery_mode=auto. */
export function applyDeliveryConfigOverrides(rawConfig, deliveryProfile, explicitKeys = null) {
  if (!deliveryModeAuto(rawConfig)) return { ...rawConfig };
  const explicit = explicitKeys ?? readExplicitAlfredTomlKeys();
  const preset = deliveryProfile?.config_preset ?? {};
  const merged = { ...rawConfig };
  for (const [key, value] of Object.entries(preset)) {
    if (explicit.has(key)) continue;
    if (merged[key] !== undefined && merged[key] !== '') continue;
    merged[key] = value;
  }
  const tier = deliveryProfile?.tier ?? 'standard';
  const statusText = readStatus()?.text ?? '';
  const projectType = yamlNestedVal(statusText, 'project', 'type') ?? '';
  if (
    ['standard', 'enterprise'].includes(tier) &&
    projectType === 'web-app' &&
    !explicit.has('rendered_quality_required') &&
    (merged.rendered_quality_required === undefined || merged.rendered_quality_required === '')
  ) {
    merged.rendered_quality_required = 'true';
  }
  if (
    yamlNestedVal(statusText, 'project', 'client_facing') === 'true' &&
    !explicit.has('client_acceptance_required')
  ) {
    merged.client_acceptance_required = 'true';
  }
  return merged;
}

const SKILL_BLOCKED_PACKAGES = new Set(['caveman', 'caveman-lite']);

const SKILL_DEFAULT_PACKAGES = {
  design: 'nextlevelbuilder/ui-ux-pro-max-skill@ui-ux-pro-max',
  design_craft: 'pbakaus/impeccable@impeccable',
  motion_craft: 'emilkowalski/skills@review-animations',
  accessibility: 'wshobson/agents@wcag-audit-patterns',
  react: 'vercel-labs/agent-skills@vercel-react-best-practices',
  nextjs: 'vercel-labs/agent-skills@vercel-react-best-practices',
};

const HINT_TO_SKILL_LAYER = {
  react: 'frontend',
  'react-native': 'frontend',
  expo: 'frontend',
  nextjs: 'frontend',
  vue: 'frontend',
  svelte: 'frontend',
  tailwind: 'frontend',
  express: 'backend',
  'express-typescript': 'backend',
  hono: 'backend',
  fastapi: 'backend',
  django: 'backend',
  drizzle: 'database',
  prisma: 'database',
  postgres: 'database',
  sqlite: 'database',
  data: 'data',
  sqlalchemy: 'database',
  vitest: 'testing',
  jest: 'testing',
  playwright: 'testing',
  pytest: 'testing',
  openapi: 'backend',
  'ui-ux-pro-max': 'design',
  impeccable: 'design_craft',
  'review-animations': 'motion_craft',
  'improve-animations': 'motion_craft',
  'find-animation-opportunities': 'motion_craft',
  wcag: 'accessibility',
  tdd: 'process',
  'react-native-performance': 'performance',
  'react-native-accessibility': 'accessibility',
};

/** Stack + profile → layers Alfred must `npx skills find` before feature_loop */
export function inferSkillProcurementPlan(statusText = '') {
  const constraints = readGothamDoc('CONSTRAINTS.md');
  const nfr = readGothamDoc('NFR.md');
  const featureList = readGothamDoc('FEATURE_LIST.md');
  const desc = statusText.match(/^\s+description:\s*"?([^"\n]+)/m)?.[1] ?? '';
  const packageJsonPath = join(root, 'package.json');
  const packageJson = existsSync(packageJsonPath) ? readFileSync(packageJsonPath, 'utf8') : '';
  const corpus = `${constraints}\n${statusText}\n${packageJson}`.toLowerCase();
  const preset = applyStackPreset(corpus);
  const profile = inferWorkflowProfile({ statusText, description: desc, constraints, nfr, featureList });
  const layerMap = new Map();
  let stackDetected = !!preset;

  const addLayer = (layer, query, defaultPackage, source) => {
    if (!layer || layerMap.has(layer)) return;
    layerMap.set(layer, {
      layer,
      query,
      find_command: `npx skills find ${query}`,
      default_package: defaultPackage ?? null,
      source,
    });
  };

  for (const hint of preset?.manifest_hints?.layers ?? []) {
    const layer = HINT_TO_SKILL_LAYER[hint.toLowerCase()];
    addLayer(layer, hint, SKILL_DEFAULT_PACKAGES[hint.toLowerCase()] ?? SKILL_DEFAULT_PACKAGES[layer], 'preset');
  }

  const addDataLayerIfDatabase = () => {
    if (!layerMap.has('database') || layerMap.has('data')) return;
    const dbQuery = layerMap.get('database')?.query ?? 'postgres';
    addLayer('data', `${dbQuery} performance`, null, 'database-companion');
  };

  const constraintRules = [
    [/\b(react native|react-native|expo|expo-router)\b/i, 'frontend', 'react native'],
    [/\b(next\.?js|app router)\b/i, 'frontend', 'nextjs'],
    [/\breact\b/i, 'frontend', 'react'],
    [/\bhono\b/i, 'backend', 'hono'],
    [/\b(express|fastify|nestjs)\b/i, 'backend', 'express'],
    [/\b(fastapi|django|flask|rails)\b/i, 'backend', 'fastapi'],
    [/\bdrizzle(?:-orm)?\b/i, 'database', 'drizzle'],
    [/\bprisma\b/i, 'database', 'prisma'],
    [/\btypeorm\b/i, 'database', 'typeorm'],
    [/\b(postgres|postgresql|pg|neon|supabase)\b/i, 'database', 'postgres'],
    [/\b(sqlite|expo-sqlite|turso|libsql)\b/i, 'database', 'sqlite'],
    [/\b(mongodb|mongoose)\b/i, 'database', 'mongodb'],
    [/\b(mysql|mariadb|planetscale)\b/i, 'database', 'mysql'],
    [/\b(firebase|firestore)\b/i, 'database', 'firebase'],
    [/\b(watermelondb|realm)\b/i, 'database', 'react native database'],
    [/\b(vitest)\b/i, 'testing', 'vitest'],
    [/\b(jest)\b/i, 'testing', 'jest'],
    [/\b(detox|maestro)\b/i, 'testing', 'react native testing'],
    [/\b(playwright|cypress)\b/i, 'testing', 'playwright'],
    [/\b(pytest)\b/i, 'testing', 'pytest'],
  ];
  for (const [re, layer, query] of constraintRules) {
    if (re.test(corpus)) {
      stackDetected = true;
      addLayer(layer, query, SKILL_DEFAULT_PACKAGES[query], packageJson && re.test(packageJson) ? 'package.json' : 'constraints');
    }
  }

  const declaredDatabase = statusText.match(/^\s+database:\s*"?([^"\n#]*)/m)?.[1]?.trim();
  if (declaredDatabase && declaredDatabase !== '""') {
    stackDetected = true;
    addLayer('database', declaredDatabase, null, 'project.stack.database');
  }

  if (profile.profile === 'mobile' && !layerMap.has('frontend')) {
    stackDetected = true;
    addLayer('frontend', 'react native mobile development', null, 'mobile profile');
  }

  const uiProfile =
    profile.requires_design_system === true || profile.requires_design_system === 'optional';
  if (uiProfile) {
    if (impeccableSkillPath()) {
      addLayer('design_craft', 'impeccable', SKILL_DEFAULT_PACKAGES.design_craft, 'profile+bundled');
    } else {
      addLayer('design', 'ui-ux-pro-max', SKILL_DEFAULT_PACKAGES.design, 'profile');
      addLayer('design_craft', 'impeccable', SKILL_DEFAULT_PACKAGES.design_craft, 'profile');
    }
    addLayer(
      'accessibility',
      profile.profile === 'mobile' ? 'react native accessibility' : 'wcag',
      profile.profile === 'mobile' ? null : SKILL_DEFAULT_PACKAGES.accessibility,
      'profile'
    );
    addLayer('performance', profile.profile === 'mobile' ? 'react native performance' : 'web vitals', null, 'profile');
    const statusYaml = statusText || readStatus()?.text || '';
    const motionNone =
      /motion depth:\s*none/i.test(corpus) ||
      yamlNestedVal(statusYaml, 'design_system', 'motion_depth') === 'none' ||
      /\bno motion\b|\bdisable animations\b|\bmotion:\s*none/i.test(corpus);
    if (!motionNone) {
      const motionQuery = detectMode() === 'RETROFIT' ? 'improve animations' : 'review animations';
      const motionPkg =
        detectMode() === 'RETROFIT'
          ? 'emilkowalski/skills@improve-animations'
          : SKILL_DEFAULT_PACKAGES.motion_craft;
      addLayer('motion_craft', motionQuery, motionPkg, 'profile+optional');
    }
  }
  addLayer('process', 'tdd', null, 'default');
  addDataLayerIfDatabase();

  return {
    preset: preset?.preset ?? null,
    stack_known: stackDetected || constraints.trim().length >= 40,
    layers: [...layerMap.values()],
  };
}

/** Gotham-lite / bat-signal: use stack preset defaults without mandatory find ceremony. */
export function skillProcurementExpressEligible(statusText, config = readAlfredConfig()) {
  const track = statusText.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  if (track === 'bat-signal') return true;
  if (track === 'gotham-lite') return configFlag(config, 'skill_procurement_express', true);
  return configFlag(config, 'skill_procurement_express', false);
}

export function scanSkillProcurementGaps(statusText) {
  const gaps = [];
  const phase = statusText.match(/^current_phase:\s*(\S+)/m)?.[1] ?? 'discovery';
  const plan = inferSkillProcurementPlan(statusText);
  const manifest = parseSkillManifest();
  const manifestStatus = yamlNestedVal(statusText, 'skill_manifest', 'status') ?? 'pending';
  const planPath = join(root, 'gothamFiles/.gate/skill-procurement-plan.md');
  const express = skillProcurementExpressEligible(statusText);
  const allDefaults = plan.layers.length > 0 && plan.layers.every((l) => l.default_package);

  if (plan.stack_known && plan.layers.length > 0 && !existsSync(planPath) && !express) {
    gaps.push(
      'Skill procurement plan not written — run Fox orient or architecture skill procurement; Alfred must `npx skills find` per layer (read find-skills SKILL.md)'
    );
  }

  if (['architecture', 'design_system', 'feature_loop'].includes(phase)) {
    if (!manifest) {
      if (express && allDefaults) {
        /* ponytail: express uses preset defaults — Alfred may auto-write stub manifest */
      } else {
        gaps.push(
          'SKILL-MANIFEST.yml missing — mandatory skill procurement at architecture (one primary skill per layer via find-skills)'
        );
      }
    } else if (!manifest.approved || manifestStatus !== 'approved') {
      if (['design_system', 'feature_loop'].includes(phase) && !(express && allDefaults)) {
        gaps.push('Skill manifest not approved — present manifest to Bruce, install skills, set approved_by_bruce: true');
      }
    } else {
      for (const { layer, query } of plan.layers) {
        const entry = manifest.layers[layer];
        if (!entry?.package) {
          gaps.push(`Skill layer "${layer}" empty — run \`npx skills find ${query}\` and fill SKILL-MANIFEST.yml`);
          continue;
        }
        const skillPath = entry.path ? join(root, entry.path) : null;
        const skillText = skillPath && existsSync(skillPath) ? readFileSync(skillPath, 'utf8') : '';
        const selected = `${entry.package}\n${entry.path ?? ''}\n${skillText}`.toLowerCase();
        if (layer === 'frontend' && query.includes('react native') && !/\b(react native|react-native|expo)\b/.test(selected)) {
          gaps.push(
            'Frontend skill is web React, but this is React Native/Expo — run `npx skills find react native` and replace the frontend primary'
          );
        }
        if (layer === 'backend' && query === 'hono' && !/\bhono\b/.test(selected)) {
          gaps.push('Backend skill does not cover Hono — run `npx skills find hono` and replace the backend primary');
        }
        if ([...SKILL_BLOCKED_PACKAGES].some((blocked) => selected.includes(blocked))) {
          gaps.push(
            `Skill layer "${layer}" uses blocked package (caveman conflicts with Alfred butler voice) — remove from SKILL-MANIFEST.yml`
          );
        }
        if (layer === 'design' && manifest.layers.design_craft?.package && impeccableSkillPath()) {
          gaps.push(
            'Impeccable is bundled — drop ui-ux-pro-max design layer; use design_craft (Impeccable) only to avoid conflicting UI doctrine'
          );
        }
      }
    }
  }

  return { gaps: gaps.slice(0, 5), plan, express };
}

export function writeSkillProcurementPlanArtifact(statusText) {
  const plan = inferSkillProcurementPlan(statusText);
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  const out = join(dir, 'skill-procurement-plan.md');
  if (!plan.stack_known || plan.layers.length === 0) {
    return { path: null, ...plan, written: false };
  }
  const lines = [
    `# Skill procurement plan — ${new Date().toISOString().slice(0, 10)}`,
    '',
    `**Preset:** ${plan.preset ?? 'none (inferred from CONSTRAINTS)'}`,
    '',
    'Alfred **must** read `find-skills` SKILL.md and run **every** find command below before presenting SKILL-MANIFEST.yml to Bruce.',
    '',
    '| Layer | Find command | Default package (if search ties) |',
    '|-------|--------------|----------------------------------|',
    ...plan.layers.map(
      (l) => `| ${l.layer} | \`${l.find_command}\` | ${l.default_package ?? '— pick best from search'} |`
    ),
    '',
    '## After Bruce approves',
    '',
    '1. `npx skills add <package> -y` for each layer → `.agents/skills/`',
    '2. Write `gothamFiles/docs/SKILL-MANIFEST.yml`',
    '3. Distil `.agents/skills/[project]/SKILL.md`',
    '4. Set `skill_manifest.status: approved` in project-status.yml',
    '',
    'See `skill-procurement.md` + `playbook-architecture.md`.',
    '',
  ];
  writeFileSync(out, `${lines.join('\n')}\n`);
  return { path: 'gothamFiles/.gate/skill-procurement-plan.md', written: true, ...plan };
}

const ENVIRONMENT_MANIFEST_PATH = () => join(root, 'gothamFiles/docs/ENVIRONMENT-MANIFEST.yml');

/** MCP server ids from project `.cursor/mcp.json` (committed launcher config). */
export function detectMcpJsonServers(projectRoot = root) {
  const mcpPath = join(projectRoot, '.cursor/mcp.json');
  if (!existsSync(mcpPath)) return [];
  try {
    const cfg = JSON.parse(readFileSync(mcpPath, 'utf8'));
    return Object.keys(cfg.mcpServers ?? {}).sort();
  } catch {
    return [];
  }
}

/** Scan workspace MCP tool descriptors when Cursor exposes mcps/ in project root. */
export function detectWorkspaceMcps(projectRoot = root) {
  const names = new Set();
  const mcpsDir = join(projectRoot, 'mcps');
  if (existsSync(mcpsDir)) {
    for (const d of readdirSync(mcpsDir, { withFileTypes: true })) {
      if (d.isDirectory()) names.add(d.name);
    }
  }
  for (const id of detectMcpJsonServers(projectRoot)) names.add(id);
  return [...names].sort();
}

function mcpDetected(servers, patterns) {
  const hay = servers.join(' ').toLowerCase();
  return patterns.some((p) => hay.includes(p.toLowerCase()));
}

function pluginDetected(installed, patterns) {
  const hay = installed.join(' ').toLowerCase();
  return patterns.some((p) => hay.includes(p.toLowerCase()));
}

/** Known Cursor marketplace / local plugin ids from ~/.cursor/plugins/* and project plugins. */
export function detectInstalledCursorPlugins(projectRoot = root) {
  const found = new Set();
  const roots = [
    join(homedir(), '.cursor/plugins/cache'),
    join(homedir(), '.cursor/plugins/local'),
    join(projectRoot, '.cursor/plugins'),
  ];

  const readManifestName = (dir) => {
    for (const rel of ['.cursor-plugin/plugin.json', 'plugin.json']) {
      const mp = join(dir, ...rel.split('/'));
      if (!existsSync(mp)) continue;
      try {
        const name = JSON.parse(readFileSync(mp, 'utf8')).name;
        if (name && typeof name === 'string') found.add(name);
      } catch {
        /* ignore */
      }
    }
  };

  const walk = (dir, depth) => {
    if (depth > 5) return;
    readManifestName(dir);
    let entries = [];
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      if (ent.name.startsWith('.')) continue;
      found.add(ent.name);
      walk(join(dir, ent.name), depth + 1);
    }
  };

  for (const base of roots) {
    if (!existsSync(base)) continue;
    walk(base, 0);
  }

  // Drop noisy cache bucket names when a child plugin name was found
  const list = [...found].sort();
  const hasChild = list.some((n) => !['cursor-public', 'cache', 'local'].includes(n));
  return hasChild ? list.filter((n) => n !== 'cursor-public') : list;
}

/** Alfred-shipped Cursor agent defs installed in the project. */
export function detectCursorAgents(projectRoot = root) {
  const dir = join(projectRoot, '.cursor/agents');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => n.endsWith('.md'))
    .map((n) => n.replace(/\.md$/, ''))
    .sort();
}

/** Alfred-shipped slash commands installed in the project. */
export function detectCursorCommands(projectRoot = root) {
  const dir = join(projectRoot, '.cursor/commands');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => /\.(md|txt|mdc|markdown)$/i.test(n))
    .map((n) => n.replace(/\.(md|txt|mdc|markdown)$/i, ''))
    .sort();
}

/** @param {string} robin — dick | jason | tim | damian | stephanie */
export function cursorAgentPathForRobin(robin, projectRoot = root) {
  const map = {
    dick: 'robin-dick',
    jason: 'robin-jason',
    tim: 'robin-tim',
    damian: 'robin-damian',
    stephanie: 'robin-stephanie',
  };
  const name = map[robin];
  if (!name) return null;
  const rel = `.cursor/agents/${name}.md`;
  return existsSync(join(projectRoot, rel)) ? rel : null;
}

/** Wave sub-step → Robin agent def when installed. */
export function waveCursorAgentForSubStep(subStep, projectRoot = root) {
  const step = String(subStep ?? '');
  if (step === '3') return cursorAgentPathForRobin('dick', projectRoot);
  if (step === '4') return cursorAgentPathForRobin('damian', projectRoot);
  if (step === '2') return cursorAgentPathForRobin('tim', projectRoot);
  return null;
}

const REVIEWER_SPEC_AGENT = '.cursor/agents/reviewer-spec.md';
const REVIEWER_QUALITY_AGENT = '.cursor/agents/reviewer-quality.md';

/** Fox-built readonly reviewer Task payloads for Robin two-stage review. */
export function buildRobinReviewerTasks({ pf = [], deliverable = null, fid = null } = {}) {
  const specAgent = existsSync(join(root, REVIEWER_SPEC_AGENT)) ? REVIEWER_SPEC_AGENT : null;
  const qualityAgent = existsSync(join(root, REVIEWER_QUALITY_AGENT)) ? REVIEWER_QUALITY_AGENT : null;
  const deliverablePath = deliverable ?? 'see MISSION';
  const prdRel = fid ? findPrdPath(fid) : null;
  const prdTag = prdRel ? `@${relPath(prdRel)}` : null;
  const fileTags = [...new Set([deliverablePath, ...pf, ...(prdRel ? [relPath(prdRel)] : [])].filter(Boolean))]
    .map((f) => `@${f}`)
    .join(' ');
  const specPrompt = [
    specAgent ? `@${specAgent}` : 'You are a spec reviewer.',
    'Readonly review — do not edit files.',
    `FILES: ${fileTags}`,
    ...(prdTag ? [prdTag] : []),
    'Check ONLY:',
    '1. Every AC in the PRD has a matching implementation or test',
    '2. Deliverable path matches what was requested',
    '3. STOP WHEN and DO NOT constraints from the brief were respected',
    '4. No scope added beyond the mission',
    'Output format (mandatory):',
    'VERDICT: PASS | FAIL',
    'FIXES (only on FAIL): numbered list, file + line, one line each',
  ]
    .filter(Boolean)
    .join('\n');
  const qualityPrompt = [
    qualityAgent ? `@${qualityAgent}` : 'You are a quality reviewer.',
    'Readonly review — do not edit files.',
    `FILES: ${fileTags}`,
    '@.agents/skills/*/SKILL.md (project skill when present)',
    'Check ONLY:',
    '1. Ponytail: shortest working diff, no abstractions not in mission',
    '2. Tests present and would fail before the fix (not trivially passing)',
    '3. Security: no secrets hardcoded, auth per PRD',
    '4. No TODO/FIXME without tech_debt note',
    '5. Obvious lint issues only — do not run tools',
    'Output format (mandatory):',
    'VERDICT: PASS | FAIL',
    'FIXES (only on FAIL): numbered list, file + line, one line each',
  ].join('\n');
  return {
    spec: {
      subagent_type: 'generalPurpose',
      readonly: true,
      ...(specAgent ? { cursor_agent: specAgent } : {}),
      description: 'Robin spec reviewer',
      prompt: specPrompt,
    },
    quality: {
      subagent_type: 'generalPurpose',
      readonly: true,
      ...(qualityAgent ? { cursor_agent: qualityAgent } : {}),
      description: 'Robin quality reviewer',
      prompt: qualityPrompt,
    },
  };
}

/** Map environment manifest item id → live detected (inferEnvironmentProcurementPlan result). */
const ENV_RULE_FILE_BY_ID = {
  'rules.ponytail': '.cursor/rules/ponytail.mdc',
  'rules.alfred_voice': '.cursor/rules/alfred-voice.mdc',
  'rules.code_structure': '.cursor/rules/code-structure.mdc',
  'rules.secrets_safety': '.cursor/rules/secrets-safety.mdc',
  'rules.gate_honesty': '.cursor/rules/gate-honesty.mdc',
  'rules.tailwind': '.cursor/rules/tailwind-design.mdc',
  'rules.react_patterns': '.cursor/rules/react-patterns.mdc',
  'rules.api_contracts': '.cursor/rules/api-contracts.mdc',
  'rules.codebase_memory': '.cursor/rules/codebase-memory.mdc',
};

function environmentItemLiveDetected(itemId, plan, projectRoot = root) {
  const ruleRel = ENV_RULE_FILE_BY_ID[itemId];
  if (ruleRel) return existsSync(join(projectRoot, ruleRel));

  const d = plan.mcp_detected ?? {};
  const p = plan.plugins_detected ?? {};
  const plugins = plan.installed_cursor_plugins ?? [];
  const agents = plan.cursor_agents ?? detectCursorAgents(projectRoot);
  const commands = plan.cursor_commands ?? detectCursorCommands(projectRoot);
  switch (itemId) {
    case 'mcp.context7':
      return d.context7;
    case 'mcp.browser':
      return d.browser;
    case 'mcp.gitlab':
      return d.gitlab;
    case 'mcp.shadcn':
      return d.shadcn;
    case 'mcp.figma':
      return d.figma;
    case 'mcp.cloudflare':
      return d.cloudflare;
    case 'mcp.aws':
      return d.aws;
    case 'mcp.codebase-memory':
      return d.codebase_memory;
    case 'plugin.context7':
      return p.context7 || d.context7;
    case 'plugin.superpowers':
      return p.superpowers || d.superpowers;
    case 'plugin.stripe':
      return d.stripe;
    case 'plugin.observability':
      return d.datadog || d.sentry;
    case 'plugin.prisma':
      return pluginDetected(plugins, ['prisma']);
    case 'plugin.compound-engineering':
      return pluginDetected(plugins, ['compound-engineering']);
    case 'plugin.create-plugin':
      return pluginDetected(plugins, ['create-plugin']);
    case 'commands.cursor_alfred':
      return commands.includes('alfred-status') && commands.includes('alfred-proceed');
    case 'agents.robins':
      return agents.includes('robin-dick') && agents.includes('reviewer-spec');
    case 'alfred.core':
      return (
        existsSync(join(projectRoot, '.cursor/skills/alfred/SKILL.md')) &&
        existsSync(join(projectRoot, 'scripts/alfred-fox.mjs'))
      );
    case 'hooks.tier1':
      return existsSync(join(projectRoot, '.cursor/hooks.json'));
    case 'hooks.tier3_git':
      return existsSync(join(projectRoot, '.githooks/pre-commit'));
    case 'commands.bat_computer':
      return existsSync(join(projectRoot, 'scripts/alfred-next.mjs'));
    default:
      return false;
  }
}

function environmentItemSyncStatus(item, plan, projectRoot = root) {
  if (!environmentItemLiveDetected(item.id, plan, projectRoot)) return null;
  if (item.install === 'alfred') return 'installed';
  if (item.install === 'detect_only') return 'detected';
  return 'detected';
}

function manifestHasItemId(manifestText, itemId) {
  const re = new RegExp(`^  - id: ${itemId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'm');
  return re.test(manifestText);
}

function yamlQuote(value) {
  const s = String(value ?? '').replace(/"/g, '\\"');
  return `"${s}"`;
}

function formatManifestItemYaml(item, status) {
  const lines = [
    `  - id: ${item.id}`,
    `    category: ${item.category}`,
    `    name: ${yamlQuote(item.name)}`,
    `    required: ${item.required !== false}`,
    `    install: ${item.install}`,
    `    status: ${status}`,
  ];
  if (item.bruce_steps) lines.push(`    bruce_steps: ${yamlQuote(item.bruce_steps)}`);
  if (item.notes) lines.push(`    notes: ${yamlQuote(item.notes)}`);
  return `${lines.join('\n')}\n`;
}

function appendManifestItem(manifestText, item, status) {
  const block = formatManifestItemYaml(item, status);
  if (/^skipped:/m.test(manifestText)) {
    return manifestText.replace(/^skipped:/m, `${block}skipped:`);
  }
  if (/^bruce_manual_pending:/m.test(manifestText)) {
    return manifestText.replace(/^bruce_manual_pending:/m, `${block}bruce_manual_pending:`);
  }
  return `${manifestText.trimEnd()}\n${block}`;
}

function patchManifestItemStatus(manifestText, itemId, nextStatus) {
  const re = new RegExp(
    `(^  - id: ${itemId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n[\\s\\S]*?^    status:)\\s*\\S+`,
    'm'
  );
  if (!re.test(manifestText)) return manifestText;
  return manifestText.replace(re, `$1 ${nextStatus}`);
}

/** Sync ENVIRONMENT-MANIFEST.yml item statuses from live MCP/plugin/agent detection. */
export function syncEnvironmentManifestDetection(plan, options = {}) {
  const manifestPath = ENVIRONMENT_MANIFEST_PATH();
  if (!existsSync(manifestPath)) {
    return { path: null, updated: 0, written: false };
  }
  let text = readFileSync(manifestPath, 'utf8');
  let updated = 0;
  const terminal = new Set(['skipped', 'bruce_manual_done']);

  let appended = 0;
  for (const item of plan.items ?? []) {
    const next = environmentItemSyncStatus(item, plan);
    if (!next) continue;

    if (!manifestHasItemId(text, item.id)) {
      text = appendManifestItem(text, item, next);
      appended += 1;
      updated += 1;
      continue;
    }

    const blockRe = new RegExp(
      `^  - id: ${item.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n([\\s\\S]*?)(?=^  - id:|^skipped:|^bruce_manual_pending:|$)`,
      'm'
    );
    const block = text.match(blockRe)?.[1] ?? '';
    const current = block.match(/^\s+status:\s*(\S+)/m)?.[1] ?? 'pending';
    if (terminal.has(current)) continue;
    if (current === next) continue;
    const patched = patchManifestItemStatus(text, item.id, next);
    if (patched !== text) {
      text = patched;
      updated += 1;
    }
  }

  const mcpList = (plan.mcp_servers ?? []).join(', ');
  if (mcpList && /workspace_mcp_detected:/m.test(text)) {
    text = text.replace(/^workspace_mcp_detected:.*$/m, `workspace_mcp_detected: [${mcpList}]`);
  } else if (mcpList && !/workspace_mcp_detected:/m.test(text)) {
    text = text.replace(/^approved_by_bruce:.*$/m, (line) => `${line}\nworkspace_mcp_detected: [${mcpList}]`);
  }

  if (updated > 0 || appended > 0 || options.always_write) {
    writeFileSync(manifestPath, text);
  }
  return { path: relPath(manifestPath), updated, appended, written: updated > 0 || appended > 0 };
}

function prdCorpusMentionsFigma() {
  const dir = join(root, 'gothamFiles/docs/features');
  if (!existsSync(dir)) return false;
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.md') || name.endsWith('.execution.md')) continue;
    const text = readFileSync(join(dir, name), 'utf8').toLowerCase();
    if (/\bfigma\b/.test(text)) return true;
  }
  return false;
}

function environmentItem(id, fields) {
  return {
    id,
    category: fields.category,
    name: fields.name,
    required: fields.required !== false,
    install: fields.install ?? 'detect_only',
    bruce_steps: fields.bruce_steps ?? null,
    notes: fields.notes ?? '',
  };
}

/** Stack + profile + skill manifest → environment items (MCP, plugins, rules, hooks, commands). */
export function inferEnvironmentProcurementPlan(statusText = '') {
  const constraints = readGothamDoc('CONSTRAINTS.md');
  const nfr = readGothamDoc('NFR.md');
  const cicd = readGothamDoc('CICD.md');
  const featureList = readGothamDoc('FEATURE_LIST.md');
  const desc = statusText.match(/^\s+description:\s*"?([^"\n]+)/m)?.[1] ?? '';
  const corpus = `${constraints}\n${cicd}\n${statusText}`.toLowerCase();
  const preset = applyStackPreset(constraints);
  const profile = inferWorkflowProfile({ statusText, description: desc, constraints, nfr, featureList });
  const skillManifest = parseSkillManifest();
  const skillApproved =
    skillManifest?.approved && (yamlNestedVal(statusText, 'skill_manifest', 'status') ?? '') === 'approved';
  const stackKnown = constraints.trim().length >= 40;
  const mcpServers = detectWorkspaceMcps();
  const installedPlugins = detectInstalledCursorPlugins();
  const items = [];

  items.push(
    environmentItem('alfred.core', {
      category: 'alfred',
      name: 'Alfred skill, rule harness, hooks, Bat-computer scripts',
      install: 'alfred',
      notes: 'node .cursor/skills/alfred/install.mjs --install',
    }),
    environmentItem('hooks.tier1', {
      category: 'hooks',
      name: 'Cursor session hooks (tier 1)',
      install: 'alfred',
    }),
    environmentItem('commands.bat_computer', {
      category: 'commands',
      name: 'scripts/alfred-*.mjs Bat-computer',
      install: 'alfred',
    }),
    environmentItem('commands.cursor_alfred', {
      category: 'commands',
      name: 'Alfred slash commands (.cursor/commands/alfred-*)',
      required: false,
      install: 'alfred',
      notes: 'Optional shortcuts — natural language remains primary; same intents as /alfred-status etc.',
    }),
    environmentItem('agents.robins', {
      category: 'agents',
      name: 'Alfred Robin Cursor agents (.cursor/agents/robin-*)',
      required: false,
      install: 'alfred',
      notes: 'Task dispatch @-references agent defs when present — robins-auto.md',
    }),
    environmentItem('mcp.context7', {
      category: 'mcp',
      name: 'Context7 — current library docs',
      // CLI/library makers often ship offline gates — required only when UI/stack install work needs docs
      required: profile.requires_design_system === true || profile.requires_design_system === 'optional',
      install: 'bruce_manual',
      bruce_steps: 'Cursor Settings → MCP → enable Context7 plugin/server',
      notes: 'Mandatory for stack install/config on UI profiles — see context7.md',
    })
  );

  const ruleCtx = detectRuleContext(root);
  for (const rule of environmentRuleItems(ruleCtx)) {
    items.push(
      environmentItem(rule.id, {
        category: 'rules',
        name: rule.name,
        required: rule.required !== false,
        install: rule.install ?? 'alfred',
      })
    );
  }

  const uiProfile =
    profile.requires_design_system === true || profile.requires_design_system === 'optional';
  if (uiProfile || /\b(react|next\.?js|vue|svelte)\b/i.test(corpus)) {
    items.push(
      environmentItem('mcp.browser', {
        category: 'mcp',
        name: 'Cursor IDE Browser — demo smoke',
        install: 'bruce_manual',
        bruce_steps: 'Cursor Settings → MCP → enable cursor-ide-browser',
        notes: 'Demo smoke when smoke_required = true',
      })
    );
  }

  if (/\b(react|next\.?js|shadcn)\b/i.test(corpus)) {
    items.push(
      environmentItem('mcp.shadcn', {
        category: 'mcp',
        name: 'shadcn MCP — UI components',
        required: false,
        install: 'bruce_manual',
        bruce_steps: 'Cursor Settings → MCP → enable shadcn server',
      })
    );
  }

  if (/\bgitlab\b/i.test(corpus)) {
    items.push(
      environmentItem('mcp.gitlab', {
        category: 'mcp',
        name: 'GitLab MCP — issues/MR context',
        required: false,
        install: 'bruce_manual',
        bruce_steps: 'Cursor Settings → MCP → GitLab server + personal access token',
        notes: 'Or set ALFRED_GITLAB_TOKEN for Fox --tasks-export REST fallback',
      })
    );
  }

  if (/\bgithub\b/i.test(corpus)) {
    items.push(
      environmentItem('cli.gh', {
        category: 'cli',
        name: 'GitHub CLI (gh) — PR/issues from terminal',
        required: false,
        install: 'bruce_manual',
        bruce_steps: 'Install gh CLI + gh auth login; optional GitHub MCP in Cursor Settings',
      })
    );
  }

  if (/\b(stripe|paypal|braintree|payment\s*gateway)\b/i.test(corpus)) {
    items.push(
      environmentItem('plugin.stripe', {
        category: 'plugin',
        name: 'Stripe MCP / plugin — payment integration',
        required: false,
        install: 'bruce_manual',
        bruce_steps: 'Cursor marketplace → Stripe plugin if available; else Stripe CLI + API keys in .env',
        notes: 'Use when PRD mentions payments/checkout',
      })
    );
  }

  if (/\b(datadog|sentry|new\s*relic|honeycomb|grafana)\b/i.test(corpus) || /observability/i.test(nfr)) {
    items.push(
      environmentItem('plugin.observability', {
        category: 'plugin',
        name: 'Observability MCP (Datadog / Sentry) — alerts and dashboards',
        required: false,
        install: 'bruce_manual',
        bruce_steps: 'Cursor marketplace → Datadog or Sentry plugin; configure API token in Plugins → Configure',
        notes: 'Optional at platform_ops when NFR observability targets exist',
      })
    );
  }

  if (/\bprisma\b/i.test(corpus)) {
    items.push(
      environmentItem('plugin.prisma', {
        category: 'plugin',
        name: 'Prisma Cursor plugin — schema and migrate assistance',
        required: false,
        install: 'bruce_manual',
        bruce_steps: 'Cursor marketplace → Prisma plugin if available',
      })
    );
  }

  const devops = inferDevOpsRequired({ statusText, constraints, nfr });
  if (devops.required) {
    if (/\b(cloudflare|workers|wrangler|pages|d1|r2|kv)\b/i.test(corpus)) {
      items.push(
        environmentItem('mcp.cloudflare', {
          category: 'mcp',
          name: 'Cloudflare MCP — Workers/Pages/D1/R2 deploy',
          required: false,
          install: 'bruce_manual',
          bruce_steps: 'Cursor Settings → MCP → enable Cloudflare plugin',
          notes: 'Mandatory at platform_ops when available — see cloud-mcp.md',
        })
      );
    }
    if (/\b(aws|amazon|rds|ecs|lambda|fargate|cloudwatch|elasticache|s3)\b/i.test(corpus)) {
      items.push(
        environmentItem('mcp.aws', {
          category: 'mcp',
          name: 'AWS MCP — RDS/ECS/Lambda/CloudWatch',
          required: false,
          install: 'bruce_manual',
          bruce_steps: 'Cursor Settings → MCP → enable AWS server + credentials',
          notes: 'Mandatory at platform_ops when available — see cloud-mcp.md',
        })
      );
    }
    if (/\b(fly\.io|fly io)\b/i.test(corpus)) {
      items.push(
        environmentItem('cli.fly', {
          category: 'cli',
          name: 'Fly.io CLI — deploy + scale',
          required: false,
          install: 'bruce_manual',
          bruce_steps: 'Install flyctl + fly auth login',
          notes: 'Platform ops manual tier when no AWS/Cloudflare MCP',
        })
      );
    }
    if (/\b(railway|render\.com|vercel)\b/i.test(corpus)) {
      items.push(
        environmentItem('cli.paas', {
          category: 'cli',
          name: 'PaaS CLI (Railway/Render/Vercel) — deploy',
          required: false,
          install: 'bruce_manual',
          bruce_steps: 'Install provider CLI; record deploy command in PLATFORM-OPS.md',
          notes: 'Manual platform ops when cloud MCP absent',
        })
      );
    }
  }

  if (prdCorpusMentionsFigma()) {
    items.push(
      environmentItem('mcp.figma', {
        category: 'mcp',
        name: 'Figma MCP — design refs from PRD',
        required: false,
        install: 'bruce_manual',
        bruce_steps: 'Cursor Settings → MCP → Figma server + access token',
      })
    );
  }

  items.push(
    environmentItem('hooks.tier3_git', {
      category: 'hooks',
      name: 'Git pre-commit Gatekeeper (tier 3)',
      required: false,
      install: 'alfred_on_approval',
      bruce_steps: 'After Alfred runs alfred-hooks.mjs install: git config core.hooksPath .githooks',
      notes: 'Only when Bruce wants commit blocking',
    }),
    environmentItem('plugin.alfred', {
      category: 'plugin',
      name: 'Alfred Cursor plugin (optional zero-copy path)',
      required: false,
      install: 'bruce_manual',
      bruce_steps: 'Cursor marketplace → install Alfred plugin → say Alfred ready in any project',
      notes: 'Alternative to copying alfred/ bundle',
    }),
    environmentItem('plugin.context7', {
      category: 'plugin',
      name: 'Context7 Cursor plugin',
      required: false,
      install: 'bruce_manual',
      bruce_steps: 'Cursor marketplace → Context7 plugin (enables MCP server)',
    }),
    environmentItem('plugin.superpowers', {
      category: 'plugin',
      name: 'Superpowers plugin — TDD + verification skills',
      required: false,
      install: 'bruce_manual',
      bruce_steps: 'Cursor marketplace → Superpowers plugin',
      notes: 'Recommended when superpowers_strict = true (default gotham/oracle)',
    })
  );

  if (/\bplaywright\b/i.test(corpus)) {
    items.push(
      environmentItem('cli.playwright', {
        category: 'cli',
        name: 'Playwright browsers installed',
        required: false,
        install: 'alfred_on_approval',
        bruce_steps: 'npx playwright install (after Bruce approves)',
      })
    );
  }

  items.push(
    environmentItem('mcp.codebase-memory', {
      category: 'mcp',
      name: 'Codebase Memory MCP — structural code intelligence',
      required: false,
      install: 'alfred_on_approval',
      bruce_steps:
        'Say *proceed* — Alfred runs Fox --cbm-install; reload Cursor; say *index this project* once.',
      notes: `Token-efficient trace_path/search_graph before broad grep. Docs: ${CBM_DOCS_URL}. Skip: *skip mcp.codebase-memory*`,
    })
  );

  const knownDetectedPlugins = [
    ['plugin.compound-engineering', 'compound-engineering', 'Compound Engineering plugin — review/TDD skills'],
    ['plugin.create-plugin', 'create-plugin', 'Create Plugin scaffold skills'],
  ];
  for (const [id, pattern, label] of knownDetectedPlugins) {
    if (items.some((i) => i.id === id)) continue;
    if (pluginDetected(installedPlugins, [pattern])) {
      items.push(
        environmentItem(id, {
          category: 'plugin',
          name: label,
          required: false,
          install: 'detect_only',
          notes: 'Detected in Cursor — use bundled plugin skills when task matches',
        })
      );
    }
  }

  const cbmState = detectCbmState(root);
  const detected = {
    context7: mcpDetected(mcpServers, ['context7']) || pluginDetected(installedPlugins, ['context7']),
    browser: mcpDetected(mcpServers, ['browser', 'cursor-ide-browser']),
    gitlab: mcpDetected(mcpServers, ['gitlab']) || pluginDetected(installedPlugins, ['gitlab']),
    shadcn: mcpDetected(mcpServers, ['shadcn']) || pluginDetected(installedPlugins, ['shadcn']),
    figma: mcpDetected(mcpServers, ['figma']) || pluginDetected(installedPlugins, ['figma']),
    cloudflare:
      mcpDetected(mcpServers, ['cloudflare']) || pluginDetected(installedPlugins, ['cloudflare']),
    aws: mcpDetected(mcpServers, ['aws', 'amazon']) || pluginDetected(installedPlugins, ['aws']),
    superpowers: pluginDetected(installedPlugins, ['superpowers']),
    datadog: mcpDetected(mcpServers, ['datadog']) || pluginDetected(installedPlugins, ['datadog']),
    sentry: mcpDetected(mcpServers, ['sentry']) || pluginDetected(installedPlugins, ['sentry']),
    stripe: mcpDetected(mcpServers, ['stripe']) || pluginDetected(installedPlugins, ['stripe']),
    codebase_memory:
      mcpDetected(mcpServers, ['codebase-memory', 'cbm']) || cbmState.configured || cbmState.ready,
  };

  return {
    preset: preset?.preset ?? null,
    profile: profile.profile,
    stack_known: stackKnown,
    skill_approved: skillApproved,
    ready: stackKnown && skillApproved,
    mcp_servers: mcpServers,
    installed_cursor_plugins: installedPlugins,
    cursor_agents: detectCursorAgents(),
    cursor_commands: detectCursorCommands(),
    mcp_detected: detected,
    plugins_detected: {
      context7: detected.context7,
      superpowers: detected.superpowers,
      cloudflare: detected.cloudflare,
      figma: detected.figma,
      gitlab: detected.gitlab,
    },
    items,
  };
}

export function parseEnvironmentManifest() {
  const manifestPath = ENVIRONMENT_MANIFEST_PATH();
  if (!existsSync(manifestPath)) return null;
  const text = readFileSync(manifestPath, 'utf8');
  const approved = /approved_by_bruce:\s*true/m.test(text);
  const items = [];
  for (const m of text.matchAll(
    /^  - id: ([^\n]+)\n([\s\S]*?)(?=^  - id:|^skipped:|^bruce_manual_pending:|$)/gm
  )) {
    const block = m[2];
    const status = block.match(/^\s+status:\s*(\S+)/m)?.[1] ?? 'pending';
    const required = !/required:\s*false/m.test(block);
    items.push({ id: m[1].trim(), status, required });
  }
  const pendingManual = (text.match(/^bruce_manual_pending:\s*\n((?:  - .+\n)*)/m)?.[1] ?? '')
    .split('\n')
    .map((l) => l.replace(/^\s*-\s*/, '').trim())
    .filter(Boolean);
  return { approved, items, pendingManual, path: manifestPath };
}

export function scanEnvironmentProcurementGaps(statusText) {
  const gaps = [];
  const phase = statusText.match(/^current_phase:\s*(\S+)/m)?.[1] ?? 'discovery';
  const plan = inferEnvironmentProcurementPlan(statusText);
  const manifest = parseEnvironmentManifest();
  const manifestStatus = yamlNestedVal(statusText, 'environment_manifest', 'status') ?? 'pending';
  const planPath = join(root, 'gothamFiles/.gate/environment-procurement-plan.md');

  if (plan.ready && !existsSync(planPath)) {
    gaps.push(
      'Environment procurement plan not written — run Fox orient after skill manifest approved; read environment-procurement.md'
    );
  }

  if (['architecture', 'design_system', 'feature_loop'].includes(phase) && plan.ready) {
    if (!manifest) {
      gaps.push(
        'ENVIRONMENT-MANIFEST.yml missing — run environment procurement after skill manifest (MCP, plugins, rules, hooks)'
      );
    } else if (!manifest.approved || manifestStatus !== 'approved') {
      if (['design_system', 'feature_loop'].includes(phase)) {
        gaps.push(
          'Environment manifest not approved — present MCP/plugin/rule checklist to Bruce; set approved_by_bruce: true'
        );
      }
    } else {
      for (const req of plan.items.filter((i) => i.required)) {
        const row = manifest.items.find((r) => r.id === req.id);
        const ok = row && ['installed', 'detected', 'bruce_manual_done'].includes(row.status);
        if (!ok) {
          gaps.push(`Environment item "${req.id}" (${req.name}) not satisfied — check ENVIRONMENT-MANIFEST.yml`);
        }
      }
    }
  }

  return { gaps: gaps.slice(0, 5), plan, manifest };
}

export function writeEnvironmentProcurementPlanArtifact(statusText) {
  const plan = inferEnvironmentProcurementPlan(statusText);
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  const out = join(dir, 'environment-procurement-plan.md');
  if (!plan.ready || plan.items.length === 0) {
    return { path: null, ...plan, written: false };
  }
  const lines = [
    `# Environment procurement plan — ${new Date().toISOString().slice(0, 10)}`,
    '',
    `**Profile:** ${plan.profile}`,
    `**Preset:** ${plan.preset ?? 'none'}`,
    `**Skill manifest:** approved`,
    `**MCP detected in workspace:** ${plan.mcp_servers.length ? plan.mcp_servers.join(', ') : 'none — check .cursor/mcp.json and Cursor Settings'}`,
    `**Cursor plugins detected:** ${plan.installed_cursor_plugins?.length ? plan.installed_cursor_plugins.join(', ') : 'none in cache/local'}`,
    `**Alfred agents/commands:** ${(plan.cursor_agents ?? []).length ? plan.cursor_agents.join(', ') : 'not installed — run install.mjs --install'}`,
    '',
    'Alfred **must** read `environment-procurement.md` and present this table to Bruce before cave / feature_loop.',
    '',
    '| ID | Category | Item | Required | Install | Bruce steps |',
    '|----|----------|------|----------|---------|-------------|',
    ...plan.items.map((i) => {
      const steps = (i.bruce_steps ?? i.notes ?? '—').replace(/\|/g, '/');
      return `| ${i.id} | ${i.category} | ${i.name} | ${i.required ? 'yes' : 'no'} | ${i.install} | ${steps} |`;
    }),
    '',
    '## After Bruce *proceed*',
    '',
    '1. Run Alfred-owned installs (`install: alfred`) — `install.mjs --install` covers core/hooks/scripts/rules',
    '2. Document Bruce manual steps for each MCP/plugin (`install: bruce_manual`)',
    '3. Write `gothamFiles/docs/ENVIRONMENT-MANIFEST.yml`',
    '4. Set `environment_manifest.status: approved` in project-status.yml',
    '',
    'See `environment-procurement.md` + `playbook-architecture.md`.',
    '',
  ];
  writeFileSync(out, `${lines.join('\n')}\n`);
  return { path: 'gothamFiles/.gate/environment-procurement-plan.md', written: true, ...plan };
}

export function patrolStateRel() {
  return existsSync(PATROL_STATE_PATH()) ? 'gothamFiles/.gate/STATE.md' : 'gothamFiles/.gate/session-digest.md';
}

/**
 * Kickoff research bundle (GSD-shaped, Fox-owned) — one artifact for parallel research.
 * Alfred may dispatch Robins for stack / product / architecture / pitfalls when enabled.
 */
export function writeKickoffResearchBundle(statusText = '') {
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  const out = join(dir, 'kickoff-research.md');
  const mode = detectMode();
  const mapPath = join(root, 'gothamFiles/docs/MAP-REPORT.md');
  const clarifyPath = join(dir, 'clarify-gaps.md');
  const constraints = existsSync(join(root, 'gothamFiles/docs/CONSTRAINTS.md'));
  const lines = [
    `# Kickoff research — ${new Date().toISOString().slice(0, 10)}`,
    '',
    '> Fox bundle — Alfred runs clarify + optional parallel research; Bruce answers only residual gaps.',
    '',
    `**Mode:** ${mode}`,
    `**CONSTRAINTS:** ${constraints ? 'present' : 'missing — research stack first'}`,
    `**MAP-REPORT:** ${existsSync(mapPath) ? 'gothamFiles/docs/MAP-REPORT.md' : 'not yet — RETROFIT should Fox --map'}`,
    `**Clarify:** ${existsSync(clarifyPath) ? 'gothamFiles/.gate/clarify-gaps.md' : 'run Fox --clarify'}`,
    '',
    '## Research lanes (parallel OK)',
    '',
    '| Lane | Question | Output |',
    '|------|----------|--------|',
    '| stack | Best practices + pitfalls for declared stack | notes under ## Stack |',
    '| product | Similar products / UX patterns for v1 scope | notes under ## Product |',
    '| architecture | Data flow + integration shape | notes under ## Architecture |',
    '| pitfalls | Common AI-agent mistakes for this archetype | notes under ## Pitfalls |',
    '',
    '## Stack',
    '',
    '_Pending research_',
    '',
    '## Product',
    '',
    '_Pending research_',
    '',
    '## Architecture',
    '',
    '_Pending research_',
    '',
    '## Pitfalls',
    '',
    '_Pending research_',
    '',
    '## Alfred next',
    '',
    statusText && getAllOpenQuestions(statusText).length === 0
      ? 'Open questions empty — write FEATURE_LIST / PRDs same turn after *proceed*.'
      : 'Resolve OPEN_QUESTIONS, then discovery artifacts.',
    '',
  ];
  writeFileSync(out, `${lines.join('\n')}\n`);
  const payloads = ['stack', 'product', 'architecture', 'pitfalls'].map((lane) => ({
    lane,
    ...(graphModelTieringEnabled(readAlfredConfig()) ? { model_tier: 'fast' } : {}),
    description: `Kickoff research — ${lane}`,
    prompt: [
      'Alfred research Robin — Batman ops. Fresh context.',
      ...(graphModelTieringEnabled(readAlfredConfig()) ? [modelTierPromptLine('fast')] : []),
      `@gothamFiles/.gate/kickoff-research.md`,
      constraints ? '@gothamFiles/docs/CONSTRAINTS.md' : '',
      existsSync(mapPath) ? '@gothamFiles/docs/MAP-REPORT.md' : '',
      `MISSION: Fill ## ${lane.charAt(0).toUpperCase() + lane.slice(1)} in kickoff-research.md (≤40 lines). Ponytail. No yaml edits.`,
      'STOP WHEN: section filled with concrete notes, not placeholders.',
    ]
      .filter(Boolean)
      .join('\n'),
  }));
  return {
    path: 'gothamFiles/.gate/kickoff-research.md',
    payloads,
    open_questions: statusText ? getAllOpenQuestions(statusText).length : 0,
  };
}

export function featureTasksPath(fid) {
  return join(root, `gothamFiles/.gate/${fid}-tasks.json`);
}

export function syncFeatureTasksFromExecution(fid) {
  const exec = executionPath(fid);
  if (!exec) return { ok: false, reason: 'no execution packet' };
  const text = readFileSync(exec, 'utf8');
  const section = text.split(/##\s*Done when/i)[1]?.split(/^##\s/m)[0] ?? '';
  const tasks = [];
  let n = 0;
  for (const m of section.matchAll(/^\s*[-*]\s+(.+)/gm)) {
    n += 1;
    const title = m[1].trim();
    const ac = parseAcFromTaskTitle(title);
    tasks.push({ id: `T${n}`, title, passes: false, ...(ac ? { ac } : {}) });
  }
  if (tasks.length === 0) {
    const prd = findPrdPath(fid);
    if (prd) {
      for (const ac of parsePrdAcIds(prd)) {
        n += 1;
        tasks.push({ id: `T${n}`, title: `AC ${ac.num}: ${ac.text}`, passes: false, ac: ac.num });
      }
    }
  }
  const deliverables = parseExecutionDeliverables(fid);
  const defaultOutput = Object.values(deliverables).find(Boolean) ?? null;
  const execRel = executionPath(fid) ? relPath(executionPath(fid)) : null;
  const oaRel = openapiPath(fid) ? relPath(openapiPath(fid)) : null;
  const extraInputs = [execRel, oaRel, 'gothamFiles/docs/TRACEABILITY.md'].filter(Boolean);
  for (let i = 0; i < tasks.length; i += 1) {
    tasks[i] = enrichTaskContract(tasks[i], fid, null, defaultOutput, extraInputs);
  }
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  const p = featureTasksPath(fid);
  withFileLock(p, () => {
    const existing = readFeatureTasks(fid);
    if (existing?.tasks?.length) {
      for (const t of tasks) {
        const prev = existing.tasks.find((x) => x.id === t.id || x.title === t.title);
        if (prev?.passes) t.passes = true;
      }
    }
    writeJsonAtomic(p, { feature: fid, at: new Date().toISOString(), tasks });
  });
  return { ok: true, count: tasks.length, path: relPath(featureTasksPath(fid)) };
}

export function readFeatureTasks(fid) {
  const p = featureTasksPath(fid);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

export function runFeatureTasksGate(fid) {
  const data = readFeatureTasks(fid);
  if (!data?.tasks?.length) {
    return { ok: false, pending: ['sync tasks — run Fox --tasks'], total: 0, done: 0 };
  }
  const pending = data.tasks.filter((t) => !t.passes).map((t) => t.id);
  return {
    ok: pending.length === 0,
    pending,
    total: data.tasks.length,
    done: data.tasks.length - pending.length,
  };
}

export function markFeatureTaskPass(fid, taskId, options = {}) {
  const p = featureTasksPath(fid);
  return withFileLock(p, () => {
    const data = readFeatureTasks(fid);
    if (!data) return { ok: false, error: 'tasks missing' };
    const t = data.tasks.find((x) => x.id === taskId);
    if (!t) return { ok: false, error: `task ${taskId} not found` };
    if (options.require_verify && options.feature) {
      const receipt = validateReceiptEvidence({ feature: options.feature });
      if (!receipt.ok) return { ok: false, error: receipt.message };
    }
    t.passes = true;
    data.at = new Date().toISOString();
    writeJsonAtomic(p, data);
    return { ok: true };
  });
}

/** Conventional Commits 1.0.0 — https://www.conventionalcommits.org/en/v1.0.0/ */
export const CONVENTIONAL_COMMIT_TYPES = new Set([
  'feat',
  'fix',
  'docs',
  'style',
  'refactor',
  'perf',
  'test',
  'build',
  'ci',
  'chore',
  'revert',
]);

const AUTO_COMMIT_SKIP_PREFIXES = [
  'gothamFiles/.gate/',
  'gothamFiles/.alfred/',
  '.cursor/',
];

const AUTO_COMMIT_SKIP_BASENAMES = new Set([
  '.env',
  '.env.local',
  '.env.production',
  'credentials.json',
  'secrets.json',
]);

export function sanitizeCommitDescription(text, maxLen = 72) {
  const raw = String(text ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const cleaned = raw.replace(/[^\w\s\-]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 3)}...`;
}

/** Alfred commit convention — imperative mood, all lowercase (Conventional Commits 1.0.0). */
export function imperativeDescription(text, maxLen = 72) {
  const base = sanitizeCommitDescription(text, maxLen);
  if (!base) return 'complete feature work';
  const words = base.split(' ');
  const first = words[0];
  const pastToImperative = {
    added: 'add',
    fixed: 'fix',
    built: 'build',
    scaffolded: 'scaffold',
    implemented: 'implement',
    updated: 'update',
    created: 'create',
    wired: 'wire',
    shipped: 'ship',
    removed: 'remove',
    refactored: 'refactor',
    completed: 'complete',
    introduced: 'introduce',
    enabled: 'enable',
  };
  if (pastToImperative[first]) {
    words[0] = pastToImperative[first];
    const joined = words.join(' ');
    return joined.length <= maxLen ? joined : `${joined.slice(0, maxLen - 3)}...`;
  }
  return base;
}

/** @deprecated use imperativeDescription — Conventional Commits use imperative, not past tense */
export const pastTenseDescription = imperativeDescription;

export function buildConventionalCommitMessage({ type, scope, description, body, footers = [], breaking = false }) {
  const safeType = CONVENTIONAL_COMMIT_TYPES.has(type) ? type : 'chore';
  const scopePart = scope ? `(${scope})` : '';
  const bang = breaking ? '!' : '';
  const header = `${safeType}${scopePart}${bang}: ${imperativeDescription(description)}`;
  const parts = [header];
  if (body?.trim()) parts.push('', body.trim());
  for (const footer of footers) {
    if (footer?.trim()) parts.push('', footer.trim());
  }
  return parts.join('\n');
}

/** Lint Conventional Commit messages before Fox commits. */
export function validateConventionalCommitMessage(message) {
  const issues = [];
  const lines = String(message ?? '').split('\n');
  const header = lines[0]?.trim() ?? '';
  const match = header.match(/^([a-z]+)(?:\(([a-z0-9_-]+)\))?(!)?:\s+(.+)$/);
  if (!match) {
    issues.push('header must match type(scope): description');
    return { ok: false, issues, header };
  }
  const [, type, , bang, description] = match;
  if (!CONVENTIONAL_COMMIT_TYPES.has(type)) issues.push(`invalid type: ${type}`);
  if (!description) issues.push('description missing');
  else {
    if (description !== description.toLowerCase()) issues.push('description must be all lowercase');
    if (description.length > 72) issues.push('description exceeds 72 characters');
    const first = description.split(/\s+/)[0];
    const pastTense = new Set(['added', 'fixed', 'updated', 'removed', 'changed', 'created', 'deleted']);
    if (pastTense.has(first)) issues.push(`description must be imperative mood, not past tense (${first})`);
    if (description.includes(',')) {
      issues.push('description must be one logical change — no comma-separated list');
    }
  }
  if (bang && !lines.some((line) => /^BREAKING CHANGE:/i.test(line.trim()))) {
    issues.push('breaking header requires BREAKING CHANGE footer');
  }
  return { ok: issues.length === 0, issues, header };
}

export function inferCommitType(subStep, track = 'gotham') {
  if (track === 'bat-signal' || track === 'nano') return 'fix';
  if (String(subStep) === '2') return 'test';
  if (['3', '4'].includes(String(subStep))) return 'feat';
  return 'chore';
}

export function isGitRepo() {
  const r = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 5000,
  });
  return r.status === 0 && r.stdout?.trim() === 'true';
}

export function gitStatusPorcelain() {
  const r = spawnSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8', timeout: 15000 });
  if (r.status !== 0) return [];
  return r.stdout
    .split('\n')
    .map((l) => l.trimEnd())
    .filter(Boolean)
    .map((line) => {
      const status = line.slice(0, 2).trim();
      const file = line.slice(3).trim().replace(/^"(.+)"$/, '$1');
      return { status, file };
    });
}

function autoCommitPathAllowed(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  const base = basename(norm);
  if (AUTO_COMMIT_SKIP_BASENAMES.has(base)) return false;
  if (norm.includes('.env')) return false;
  for (const prefix of AUTO_COMMIT_SKIP_PREFIXES) {
    if (norm.startsWith(prefix)) return false;
  }
  return true;
}

function stagedContentHasSecrets(paths) {
  for (const rel of paths) {
    const p = join(root, rel);
    if (!existsSync(p)) continue;
    let content;
    try {
      content = readFileSync(p, 'utf8');
    } catch {
      continue;
    }
    for (const re of SECRET_PATTERNS) {
      if (re.test(content)) return true;
    }
  }
  return false;
}

/** GSD/Ralph-style atomic commit after Fox --tasks --pass (Conventional Commits 1.0.0). */
export function runAutoCommitForTask({
  feature,
  taskId,
  subStep = null,
  track = 'gotham',
  taskTitle = '',
  config = {},
}) {
  if (!configFlag(config, 'auto_commit', true)) {
    return { ok: false, reason: 'auto_commit disabled' };
  }
  if (!isGitRepo()) return { ok: false, reason: 'not a git repository' };

  const porcelain = gitStatusPorcelain().filter((e) => autoCommitPathAllowed(e.file));
  if (!porcelain.length) return { ok: false, reason: 'nothing to commit' };

  const files = porcelain.map((e) => e.file);
  if (stagedContentHasSecrets(files)) {
    return { ok: false, reason: 'secret pattern detected — commit blocked' };
  }

  const add = spawnSync('git', ['add', '--', ...files], { cwd: root, encoding: 'utf8', timeout: 30000 });
  if (add.status !== 0) {
    return { ok: false, reason: add.stderr?.trim() || 'git add failed' };
  }

  const scope = String(feature ?? 'task').toLowerCase();
  const type = inferCommitType(subStep, track);
  const rawDesc = taskTitle ? taskTitle.replace(/^AC \d+:\s*/i, '').trim() : `${taskId} complete`;
  const description = imperativeDescription(rawDesc);
  const body = [`Task: ${taskId}`, `Feature: ${feature}`, 'Alfred: auto-commit per task'].join('\n');
  const footers = [`Refs: ${feature}/${taskId}`];
  const message = buildConventionalCommitMessage({ type, scope, description, body, footers });
  const lint = validateConventionalCommitMessage(message);
  if (!lint.ok) {
    return { ok: false, reason: `commit message invalid: ${lint.issues.join('; ')}` };
  }

  const commit = spawnSync('git', ['commit', '-m', message], { cwd: root, encoding: 'utf8', timeout: 30000 });
  if (commit.status !== 0) {
    const err = commit.stderr?.trim() || commit.stdout?.trim() || 'git commit failed';
    if (/nothing to commit/i.test(err)) return { ok: false, reason: 'nothing to commit' };
    return { ok: false, reason: err };
  }

  const sha = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8', timeout: 5000 });
  const shortSha = sha.status === 0 ? sha.stdout?.trim() : null;
  const header = message.split('\n')[0];
  const payload = {
    at: new Date().toISOString(),
    feature,
    task_id: taskId,
    sha: shortSha,
    header,
    files,
  };
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeJsonAtomic(join(root, 'gothamFiles/.gate/last-commit.json'), payload);
  return { ok: true, ...payload };
}

export function inferFeatureCommitType(fid, statusText = '') {
  const featureType = yamlFeatureScalar(statusText, fid, 'type');
  if (featureType === 'foundation') return 'build';
  return 'feat';
}

export function buildFeatureCommitDescription(fid, statusText = '') {
  const title = yamlFeatureScalar(statusText, fid, 'title') || fid;
  const featureType = yamlFeatureScalar(statusText, fid, 'type');
  if (featureType === 'foundation') return imperativeDescription(`scaffold ${title}`);
  return imperativeDescription(`add ${title}`);
}

export function validateFeatureCommitDocs(fid, statusText = '') {
  const issues = [];
  const title = yamlFeatureScalar(statusText, fid, 'title') || fid;
  const roadmapPath = join(root, 'ROADMAP.md');
  if (existsSync(roadmapPath)) {
    const roadmap = readFileSync(roadmapPath, 'utf8');
    const completed =
      (roadmap.includes('✅') && (roadmap.includes(fid) || roadmap.toLowerCase().includes(title.toLowerCase()))) ||
      new RegExp(`${fid}[^\\n]*completed`, 'i').test(roadmap);
    if (!completed) {
      issues.push(`ROADMAP.md — move ${fid} to ✅ Completed before commit`);
    }
  } else {
    issues.push('ROADMAP.md missing — regenerate from project-status.yml before commit');
  }
  const changelogPath = join(root, 'CHANGELOG.md');
  if (existsSync(changelogPath)) {
    const changelog = readFileSync(changelogPath, 'utf8');
    if (!changelog.includes('## [Unreleased]')) {
      issues.push('CHANGELOG.md missing ## [Unreleased] section');
    } else if (!changelog.includes(fid) && !changelog.toLowerCase().includes(title.toLowerCase())) {
      issues.push(`CHANGELOG.md — add ${fid} entry under ## [Unreleased] before commit`);
    }
  } else {
    issues.push('CHANGELOG.md missing — create Keep a Changelog entry before commit');
  }
  return { ok: issues.length === 0, issues };
}

/** Feature-ship commit after Bruce approves demo — Conventional Commits 1.0.0, imperative mood. */
export function runFeatureCommit({ feature, statusText = '', config = {}, descriptionOverride = '' }) {
  const fid = feature;
  if (!fid) return { ok: false, reason: 'feature id required' };
  if (!yamlBoolInFeature(statusText, fid, 'demo_approved')) {
    return { ok: false, reason: `${fid} not demo_approved — Bruce must approve demo first` };
  }
  if (yamlBoolInFeature(statusText, fid, 'git_committed')) {
    return { ok: false, reason: `${fid} already git_committed` };
  }
  if (!isGitRepo()) return { ok: false, reason: 'not a git repository' };

  const docs = validateFeatureCommitDocs(fid, statusText);
  if (!docs.ok) {
    return { ok: false, reason: docs.issues.join('; ') };
  }

  const porcelain = gitStatusPorcelain().filter((e) => autoCommitPathAllowed(e.file));
  if (!porcelain.length) return { ok: false, reason: 'nothing to commit' };

  const files = porcelain.map((e) => e.file);
  if (stagedContentHasSecrets(files)) {
    return { ok: false, reason: 'secret pattern detected — commit blocked' };
  }

  const add = spawnSync('git', ['add', '--', ...files], { cwd: root, encoding: 'utf8', timeout: 30000 });
  if (add.status !== 0) {
    return { ok: false, reason: add.stderr?.trim() || 'git add failed' };
  }

  const scope = String(fid).toLowerCase();
  const type = inferFeatureCommitType(fid, statusText);
  const description = descriptionOverride
    ? imperativeDescription(descriptionOverride)
    : buildFeatureCommitDescription(fid, statusText);
  const title = yamlFeatureScalar(statusText, fid, 'title') || fid;
  const body = [`Feature: ${fid}`, `Title: ${title}`, 'Alfred: feature commit gate'].join('\n');
  const footers = [`Refs: ${fid}`];
  const message = buildConventionalCommitMessage({ type, scope, description, body, footers });
  const lint = validateConventionalCommitMessage(message);
  if (!lint.ok) {
    return { ok: false, reason: `commit message invalid: ${lint.issues.join('; ')}` };
  }

  const commit = spawnSync('git', ['commit', '-m', message], { cwd: root, encoding: 'utf8', timeout: 30000 });
  if (commit.status !== 0) {
    const err = commit.stderr?.trim() || commit.stdout?.trim() || 'git commit failed';
    if (/nothing to commit/i.test(err)) return { ok: false, reason: 'nothing to commit' };
    return { ok: false, reason: err };
  }

  const sha = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8', timeout: 5000 });
  const shortSha = sha.status === 0 ? sha.stdout?.trim() : null;
  const header = message.split('\n')[0];
  const payload = {
    at: new Date().toISOString(),
    feature: fid,
    sha: shortSha,
    header,
    message,
    files,
    docs_validated: true,
  };
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeJsonAtomic(join(root, 'gothamFiles/.gate/last-commit.json'), payload);
  writeJsonAtomic(join(root, `gothamFiles/.gate/${fid}-commit.json`), payload);
  return { ok: true, ...payload };
}

const FIX_PENDING_PATH = () => join(root, 'gothamFiles/.gate/fix-pending.json');

/** Lowercase slug for bat-signal / nano fix stamps (BS-{slug}). */
export function sanitizeFixSlug(text) {
  return (
    String(text ?? 'fix')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'fix'
  );
}

export function fixApprovalPath(slug) {
  return join(root, 'gothamFiles/.approvals', `BS-${sanitizeFixSlug(slug)}.fix`);
}

export function fixCommitStampPath(slug) {
  return join(root, 'gothamFiles/.gate', `BS-${sanitizeFixSlug(slug)}-commit.json`);
}

export function hasFixApproval(slug) {
  return Boolean(slug) && existsSync(fixApprovalPath(slug));
}

export function hasFixCommitted(slug) {
  return Boolean(slug) && existsSync(fixCommitStampPath(slug));
}

export function readFixPending() {
  const p = FIX_PENDING_PATH();
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

/** Alfred writes when bat-signal fix is ready for Bruce verification. */
export function writeFixPending(data) {
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  const slug = sanitizeFixSlug(data.slug);
  const payload = {
    ...data,
    slug,
    fix_ready: data.fix_ready !== false,
    updated_at: new Date().toISOString(),
  };
  writeJsonAtomic(FIX_PENDING_PATH(), payload);
  return payload;
}

export function clearFixPending() {
  const p = FIX_PENDING_PATH();
  if (existsSync(p)) {
    try {
      unlinkSync(p);
    } catch {
      /* optional */
    }
  }
}

/** Stamp after Bruce says *bug fixed* / *I approve* at verify gate. */
export function recordFixApproval(slug, opts = {}) {
  const s = sanitizeFixSlug(slug);
  if (!s) return { ok: false, reason: 'slug required' };
  mkdirSync(join(root, 'gothamFiles/.approvals'), { recursive: true });
  const path = fixApprovalPath(s);
  const identity = detectDeveloperIdentity();
  const payload = {
    schema: 1,
    verdict: 'approved',
    source: 'fox',
    kind: 'fix',
    slug: s,
    at: new Date().toISOString(),
    track: opts.track ?? 'bat-signal',
    summary: String(opts.summary ?? '').trim(),
    repro_steps: String(opts.repro_steps ?? opts.repro ?? '').trim(),
    verified_by: identity.name,
    approver: identity,
  };
  writeFileSync(path, `${JSON.stringify(payload, null, 2)}\n`);
  appendApprovalAudit({ kind: 'fix', feature: `BS-${s}`, source: 'fox', approver: identity, at: payload.at });
  writeGateArtifact('fix-approve', `BS-${s}`, { verdict: 'PASS', ...payload });
  return { ok: true, slug: s, approval: relPath(path), ...payload };
}

function appendChangelogFixEntry(summary, slug) {
  const changelogPath = join(root, 'CHANGELOG.md');
  if (!existsSync(changelogPath)) return { ok: false, skipped: true, reason: 'CHANGELOG.md missing' };
  let content = readFileSync(changelogPath, 'utf8');
  if (!content.includes('## [Unreleased]')) {
    return { ok: false, skipped: true, reason: 'no Unreleased section' };
  }
  const label = String(summary || slug).trim() || slug;
  const line = `- Fix: ${label} (BS-${sanitizeFixSlug(slug)})`;
  if (content.includes(`BS-${sanitizeFixSlug(slug)}`)) {
    return { ok: true, skipped: true, reason: 'already present' };
  }
  const idx = content.indexOf('## [Unreleased]');
  const after = content.indexOf('\n', idx) + 1;
  content = `${content.slice(0, after)}${line}\n${content.slice(after)}`;
  writeTextAtomic(changelogPath, content);
  return { ok: true, line };
}

export function buildFixCommitDescription(slug, summary = '') {
  const base = String(summary || slug.replace(/-/g, ' ')).trim();
  const normalized = base.replace(/^fix\s+/i, '');
  return imperativeDescription(`fix ${normalized}`);
}

/** Bat-signal / nano commit after Bruce verifies the bug is fixed. */
export function runFixCommit({
  slug,
  descriptionOverride = '',
  scope = '',
  track = 'bat-signal',
  summary = '',
  reproSteps = '',
  config = {},
}) {
  void config;
  const s = sanitizeFixSlug(slug);
  if (!s) return { ok: false, reason: 'slug required' };
  if (!hasFixApproval(s)) {
    return {
      ok: false,
      reason: `BS-${s} not verified — Bruce must say bug fixed first (Fox --fix-approve)`,
    };
  }
  if (hasFixCommitted(s)) {
    return { ok: false, reason: `BS-${s} already committed` };
  }
  if (!isGitRepo()) return { ok: false, reason: 'not a git repository' };

  const porcelain = gitStatusPorcelain().filter((e) => autoCommitPathAllowed(e.file));
  if (!porcelain.length) return { ok: false, reason: 'nothing to commit' };

  const files = porcelain.map((e) => e.file);
  if (stagedContentHasSecrets(files)) {
    return { ok: false, reason: 'secret pattern detected — commit blocked' };
  }

  const add = spawnSync('git', ['add', '--', ...files], { cwd: root, encoding: 'utf8', timeout: 30000 });
  if (add.status !== 0) {
    return { ok: false, reason: add.stderr?.trim() || 'git add failed' };
  }

  let approval = {};
  try {
    approval = JSON.parse(readFileSync(fixApprovalPath(s), 'utf8'));
  } catch {
    approval = {};
  }

  const scopePart = sanitizeFixSlug(scope || s.split('-')[0] || s);
  const description = descriptionOverride
    ? imperativeDescription(descriptionOverride)
    : buildFixCommitDescription(s, summary || approval.summary);
  const bodyLines = [
    `Bug: ${approval.summary || summary || s}`,
    `Track: ${track}`,
    'Alfred: bat-signal fix commit',
  ];
  const repro = approval.repro_steps || reproSteps;
  if (repro) {
    bodyLines.push('', 'Repro:', repro);
  }
  const body = bodyLines.join('\n');
  const footers = [`Refs: BS-${s}`];
  const message = buildConventionalCommitMessage({
    type: 'fix',
    scope: scopePart,
    description,
    body,
    footers,
  });
  const lint = validateConventionalCommitMessage(message);
  if (!lint.ok) {
    return { ok: false, reason: `commit message invalid: ${lint.issues.join('; ')}` };
  }

  const commit = spawnSync('git', ['commit', '-m', message], { cwd: root, encoding: 'utf8', timeout: 30000 });
  if (commit.status !== 0) {
    const err = commit.stderr?.trim() || commit.stdout?.trim() || 'git commit failed';
    if (/nothing to commit/i.test(err)) return { ok: false, reason: 'nothing to commit' };
    return { ok: false, reason: err };
  }

  const sha = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8', timeout: 5000 });
  const shortSha = sha.status === 0 ? sha.stdout?.trim() : null;
  const header = message.split('\n')[0];
  const payload = {
    at: new Date().toISOString(),
    slug: s,
    track,
    sha: shortSha,
    header,
    message,
    files,
  };
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeJsonAtomic(join(root, 'gothamFiles/.gate/last-commit.json'), payload);
  writeJsonAtomic(fixCommitStampPath(s), payload);
  appendChangelogFixEntry(approval.summary || summary || description, s);
  clearFixPending();
  return { ok: true, ...payload };
}

const WAVE_SUB_STEPS = new Set(['2', '3', '4']);

const WAVE_MISSION = {
  2: 'TDD red — write failing tests for this task only. No implementation.',
  3: 'Backend implementation for this task only — make tests green.',
  4: 'Frontend implementation for this task only — match DESIGN_SYSTEM + OpenAPI contracts.',
};

/** GSD-style fresh Task per execution task — Alfred main thread merges receipts only. */
export function waveExecutorEnabled(config) {
  return configFlag(config, 'wave_executor', false);
}

export function shouldAutoWave(config, waveOpportunity, complexity = 'standard', teamState) {
  if (!waveOpportunity) return false;
  return parallelDispatchEnabled(config, complexity, teamState).wave;
}

export function wavePath(fid) {
  return join(root, `gothamFiles/.gate/${fid}-wave.json`);
}

export function parseExecutionDeliverables(fid) {
  const exec = executionPath(fid);
  if (!exec) return {};
  const text = readFileSync(exec, 'utf8');
  const section = text.split(/##\s*Deliverables/i)[1]?.split(/^##\s/m)[0] ?? '';
  const map = {};
  for (const m of section.matchAll(/\|\s*([^|]+?)\s*\|\s*`([^`]+)`\s*\|/g)) {
    const key = m[1].trim().toLowerCase();
    if (key !== 'layer' && !key.startsWith('---')) map[key] = m[2].trim();
  }
  return map;
}

function deliverableForSubStep(deliverables, subStep) {
  const key = subStep === '2' ? 'tests' : subStep === '3' ? 'backend' : subStep === '4' ? 'frontend' : null;
  if (key && deliverables[key]) return deliverables[key];
  return Object.values(deliverables).find(Boolean) ?? 'see execution packet Deliverables table';
}

export function shouldUseWave(phase, subStep, fid, config, track = 'gotham') {
  if (!waveExecutorEnabled(config)) return false;
  // laptop / max_parallel_tasks=1 → main-thread sequential (no Task fan-out)
  if (sequentialDispatchRequired(config)) return false;
  if (phase !== 'feature_loop' || !fid || subStep == null) return false;
  if (!WAVE_SUB_STEPS.has(String(subStep))) return false;
  if (track === 'nano') return false;
  syncFeatureTasksFromExecution(fid);
  const gate = runFeatureTasksGate(fid);
  return gate.total > 0 && gate.pending.length > 0;
}

export function buildWavePayloads(status, subStep, options = {}) {
  if (!status?.feature) return null;
  const fid = status.feature;
  const step = String(subStep ?? '');
  if (!WAVE_SUB_STEPS.has(step)) return null;
  syncFeatureTasksFromExecution(fid);
  const data = readFeatureTasks(fid);
  if (!data?.tasks?.length) return null;
  const pending = data.tasks.filter((t) => !t.passes);
  if (!pending.length) return null;

  for (const t of pending) compileStoryShard(fid, t.id);

  const track = status.text?.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  const pf = buildPreflight(status.phase, fid, findProjectSkill(status.text), step, track);
  const patrol = patrolStateRel();
  const deliverables = parseExecutionDeliverables(fid);
  const layerPath = deliverableForSubStep(deliverables, step);
  const exec = executionPath(fid);
  const execRel = exec ? relPath(exec) : null;
  const oa = openapiPath(fid);
  const oaRel = oa ? relPath(oa) : null;
  const mission = WAVE_MISSION[step] ?? 'Complete this task only';
  const autoDispatch = options.auto_dispatch === true;
  const config = readAlfredConfig();
  const maxParallel = maxParallelTasks(config);
  const sequentialOnly = sequentialDispatchRequired(config) || maxParallel === 1;
  const tiering = graphModelTieringEnabled(config);
  const modelTier = tiering ? modelTierForWave(step) : null;
  const contractInputs = [execRel, oaRel, ...pf].filter(Boolean);

  const ownershipFor = (task) => {
    const explicit = [...String(task.title ?? '').matchAll(/`([^`]+)`/g)]
      .map((match) => match[1].trim().replace(/\\/g, '/'))
      .filter((file) => resolveContainedRelativePath(root, file));
    return [...new Set(explicit.length ? explicit : [layerPath])];
  };
  const enrichedPending = pending.map((task) => {
    const ownership = ownershipFor(task);
    return enrichTaskContract(task, fid, step, ownership[0] ?? layerPath, contractInputs);
  });

  const grouped = [];
  for (const task of enrichedPending) {
    const ownership = ownershipFor(task);
    let target = grouped.find((wave) =>
      ownership.every((file) => !wave.claimed.has(file))
    );
    if (!target) {
      target = { tasks: [], claimed: new Set() };
      grouped.push(target);
    }
    target.tasks.push({ task, ownership });
    for (const file of ownership) target.claimed.add(file);
  }

  const runId = ensureGraphRunId(fid);
  const tokenBudget = graphNodeTokenBudget(config);
  const spawn = graphSpawnPolicy('agent');
  const dispatchFor = (task, ownership) => {
    const storyRel = compileStoryShard(fid, task.id);
    const waveAgentRel = waveCursorAgentForSubStep(step);
    const identity = buildGraphIdentity({
      feature: fid,
      nodeId: task.id,
      nodeKind: 'agent',
      nodeType: 'wave_task',
      runId,
    });
    return {
      subagent_type: 'generalPurpose',
      readonly: false,
      ...(waveAgentRel ? { cursor_agent: waveAgentRel } : {}),
      ...(modelTier ? { model_tier: modelTier } : {}),
      ...identity,
      spawn_policy: spawn,
      token_budget: tokenBudget,
      description: `${fid} ${task.id} wave sub-${step}`,
      contract: {
        inputs: task.inputs ?? [],
        outputs: task.outputs ?? ownership,
        done_when: task.done_when ?? task.title,
      },
      prompt: [
        'Robin wave patrol — fresh context. Alfred main thread merges receipt only. Do not rely on chat history.',
        ...(waveAgentRel ? [`@${waveAgentRel}`, 'Follow the Cursor agent role above for specialty and constraints.'] : []),
        `GRAPH: graph_id=${identity.graph_id} run_id=${identity.run_id} node_id=${identity.node_id} node_kind=agent`,
        `SPAWN POLICY: may_spawn_agents=${spawn.may_spawn_agents} nest_depth_max=${spawn.nest_depth_max} on_timeout=${spawn.on_timeout}`,
        tokenBudget > 0 ? `TOKEN BUDGET: soft cap ${tokenBudget} tokens for this node` : '',
        ...(modelTier ? [modelTierPromptLine(modelTier)] : []),
        `@${patrol}`,
        storyRel ? `@${storyRel}` : '',
        `FILES: ${pf.map((f) => `@${f}`).join(' ')}`,
        execRel ? `@${execRel}` : '',
        oaRel ? `@${oaRel}` : '',
        `MISSION: ${mission}`,
        `TASK: ${task.id} — ${task.title}`,
        `INPUTS: ${(task.inputs ?? []).join(', ') || 'see FILES'}`,
        `OUTPUTS: ${(task.outputs ?? ownership).join(', ')}`,
        `DONE WHEN: ${task.done_when ?? task.title}`,
        `DELIVERABLE: ${layerPath}`,
        `FILE OWNERSHIP: ${ownership.join(', ')}`,
        'STOP WHEN: task scope done + lint-clean',
        'DO NOT: edit outside FILE OWNERSHIP; do not edit project-status.yml; no yaml flags; ponytail diff only; do not dispatch nested Robins/Tasks',
        'RETURN: Done: [one line] · Files: [comma paths]',
      ]
        .filter(Boolean)
        .join('\n'),
    };
  };

  // sequentialOnly: one task per wave so Alfred never fans out concurrent Tasks
  const waveGroups = sequentialOnly
    ? enrichedPending.map((task) => ({
        tasks: [{ task, ownership: ownershipFor(task) }],
        claimed: new Set(ownershipFor(task)),
      }))
    : grouped;

  const waves = waveGroups.map((group, idx) => {
    const dispatches = group.tasks.map(({ task, ownership }) => dispatchFor(task, ownership));
    const fileOwnership = Object.fromEntries(
      group.tasks.map(({ task, ownership }) => [task.id, ownership])
    );
    return {
      id: `W${idx + 1}`,
      depends_on: idx === 0 ? [] : [`W${idx}`],
      tasks: group.tasks.map(({ task }) => task.id),
      task_id: group.tasks.length === 1 ? group.tasks[0].task.id : null,
      sequential: sequentialOnly || group.tasks.length === 1,
      story_shard: group.tasks.length === 1 ? compileStoryShard(fid, group.tasks[0].task.id) : null,
      file_ownership: fileOwnership,
      dispatches,
      dispatch: dispatches[0],
    };
  });

  const payload = {
    at: new Date().toISOString(),
    feature: fid,
    sub_step: step,
    pending_count: pending.length,
    auto_dispatch: autoDispatch && !sequentialOnly,
    max_parallel_tasks: maxParallel === 0 ? null : maxParallel,
    sequential_dispatch: sequentialOnly,
    graph_id: fid,
    run_id: runId,
    node_kind: 'router',
    spawn_policy: graphSpawnPolicy('deterministic'),
    token_budget: tokenBudget,
    ...(modelTier ? { model_tier: modelTier } : {}),
    barrier: {
      required: true,
      command: `node scripts/alfred-fox.mjs --wave-barrier --feature ${fid} --sub-step ${step}`,
      early_exit_when: 'all tasks pass — dedupe outputs before next sub-step',
      node_kind: 'join',
    },
    alfred_role: sequentialOnly
      ? 'SEQUENTIAL LAPTOP MODE — do not dispatch Task subagents. Complete each pending task in the main thread one at a time; after each task run Fox --tasks --pass TASK_ID [--tokens N]; when all pass run Fox --wave-barrier; Receipt ≤4 lines. Propagate graph_id/run_id/node_id.'
      : 'Dispatch every dispatches[] entry within a wave in parallel; await the wave before its dependent wave; after each task run Fox --tasks --pass TASK_ID [--tokens N]; when wave complete run Fox --wave-barrier; main thread Receipt ≤4 lines only. Propagate graph_id/run_id/node_id.',
    alfred_line: sequentialOnly
      ? `Sequential patrol — ${pending.length} task(s) in main thread for sub-step ${step} (${pending.map((t) => t.id).join(', ')})`
      : autoDispatch
        ? `Wave patrol — ${pending.length} fresh Task(s) for sub-step ${step} (${pending.map((t) => t.id).join(', ')})`
        : `Wave ready — ${pending.length} task(s) in fresh Task context. Proceed with wave patrol?`,
    waves,
    path: relPath(wavePath(fid)),
  };

  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeJsonAtomic(wavePath(fid), payload);
  withFileLock(featureTasksPath(fid), () => {
    const current = readFeatureTasks(fid);
    if (current?.tasks?.length) {
      const byId = Object.fromEntries(enrichedPending.map((t) => [t.id, t]));
      for (const t of current.tasks) {
        if (byId[t.id]) Object.assign(t, byId[t.id]);
      }
      writeJsonAtomic(featureTasksPath(fid), { ...current, at: new Date().toISOString() });
    }
  });
  return payload;
}

/** Spec Kit-style drift: impl changed without spec artifacts. */
export function detectSpecDrift(fid) {
  const r = spawnSync('git', ['diff', '--name-only', 'HEAD'], { cwd: root, encoding: 'utf8' });
  const r2 = spawnSync('git', ['diff', '--name-only'], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0 && r2.status !== 0) return { ok: true, drift: [] };
  const changed = new Set(
    `${r.stdout ?? ''}\n${r2.stdout ?? ''}`
      .split('\n')
      .map((s) => s.trim().replace(/\\/g, '/'))
      .filter(Boolean)
  );
  if (changed.size === 0) return { ok: true, drift: [] };
  const specFiles = new Set(
    [
      findPrdPath(fid),
      executionPath(fid),
      openapiPath(fid),
      join(root, 'gothamFiles/docs/TRACEABILITY.md'),
    ]
      .filter(Boolean)
      .map((p) => relPath(p))
  );
  const n = featureNum(fid);
  const lower = fid.toLowerCase();
  const impl = [...changed].filter((f) => {
    if (specFiles.has(f) || f.startsWith('gothamFiles/')) return false;
    if (!/\.(ts|tsx|js|jsx|py|go|rs)$/i.test(f)) return false;
    const fl = f.toLowerCase();
    return fl.includes(lower) || fl.includes(`f${n}`) || fl.includes(`feature-${n}`);
  });
  const specTouched = [...changed].some((f) => [...specFiles].some((s) => f === s || f.endsWith(s)));
  if (impl.length > 0 && !specTouched) return { ok: false, drift: impl.slice(0, 8) };
  return { ok: true, drift: [] };
}

/** Agent OS-style standards discovery for RETROFIT. */
function standardsNeedsDiscovery() {
  const out = join(root, 'gothamFiles/docs/STANDARDS.md');
  if (!existsSync(out)) return true;
  const text = readFileSync(out, 'utf8');
  if (text.includes('(run Fox --discover-standards)')) return true;
  if (/## Detected patterns\s*\n(?:\s*\n)?(?:##|$)/m.test(text)) return true;
  return text.trim().length < 120;
}

function inferCommitStyleFromGit() {
  if (!isGitRepo()) return null;
  const log = spawnSync('git', ['log', '-20', '--pretty=format:%s'], { cwd: root, encoding: 'utf8', timeout: 10000 });
  if (log.status !== 0 || !log.stdout?.trim()) return null;
  const lines = log.stdout.split('\n').filter(Boolean);
  const conventional = lines.filter((line) => /^[a-z]+(\([a-z0-9_-]+\))?!?:\s/.test(line)).length;
  return {
    sample: lines.length,
    conventional,
    style: conventional >= Math.max(3, Math.ceil(lines.length / 2)) ? 'conventional' : 'mixed',
  };
}

export function discoverStandards(force = false) {
  const out = join(root, 'gothamFiles/docs/STANDARDS.md');
  if (existsSync(out) && !force) return { action: 'skip', path: relPath(out) };
  const lines = [
    '# Standards (Fox-discovered)',
    '',
    '> Generated from codebase patterns. Regenerate: `node scripts/alfred-fox.mjs --discover-standards --force`',
    '',
  ];
  if (existsSync(join(root, 'package.json'))) {
    try {
      const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
      lines.push('## Tooling', `- Package: ${pkg.name ?? 'app'}`);
      if (pkg.scripts?.lint) lines.push('- Lint: `npm run lint`');
      if (pkg.scripts?.test) lines.push('- Test: `npm run test`');
      if (pkg.scripts?.typecheck) lines.push('- Typecheck: `npm run typecheck`');
    } catch {
      lines.push('## Tooling', '- package.json present');
    }
  }
  const roots = ['src', 'apps', 'lib', 'tests', 'test'].filter((d) => existsSync(join(root, d)));
  lines.push('', '## Layout', roots.map((d) => `- \`${d}/\``).join('\n') || '- root-level');
  const sources = collectSourceFiles().slice(0, 120);
  const patterns = { auth: 0, zod: 0, express: 0, test: 0 };
  for (const f of sources) {
    let c;
    try {
      c = readFileSync(f, 'utf8');
    } catch {
      continue;
    }
    if (/auth|jwt|session|middleware/i.test(c) && /middleware|guard|authenticate/i.test(c)) patterns.auth += 1;
    if (/from ['"]zod['"]|z\.object/i.test(c)) patterns.zod += 1;
    if (/express|fastify|hono/i.test(c)) patterns.express += 1;
  }
  lines.push('', '## Detected patterns');
  if (patterns.auth) lines.push('- Auth middleware in use — follow existing guard pattern');
  if (patterns.zod) lines.push('- Zod validation — reuse schema style from neighbors');
  if (patterns.express) lines.push('- HTTP framework detected — match route/handler layout');
  const testDirs = roots.filter((d) => d.includes('test'));
  if (testDirs.length) lines.push(`- Tests under: ${testDirs.join(', ')}`);
  const commitStyle = inferCommitStyleFromGit();
  if (commitStyle) {
    lines.push('', '## Version control');
    lines.push(`- Recent commits (${commitStyle.sample} sampled): ${commitStyle.style}`);
    if (commitStyle.style === 'conventional') lines.push('- Match Conventional Commits — see commit-convention.md');
  }
  lines.push('', '## Alfred rules', '- Ponytail — minimal diff', '- Fox gates before demo', '- Bruce approves demos only');
  mkdirSync(join(root, 'gothamFiles/docs'), { recursive: true });
  writeFileSync(out, `${lines.join('\n')}\n`);
  return { action: 'written', path: relPath(out) };
}

export function runConstitutionLint() {
  const items = [];
  const p = join(root, 'gothamFiles/docs/CONSTITUTION.md');
  if (!existsSync(p)) {
    items.push({ level: 'concern', message: 'CONSTITUTION.md missing — Alfred writes at kickoff' });
    return { items, verdict: 'CONCERNS' };
  }
  const text = readFileSync(p, 'utf8');
  if (text.trim().length < 80) {
    items.push({ level: 'concern', message: 'CONSTITUTION.md too short — add non-negotiables' });
  }
  if (!/must|never|always/i.test(text)) {
    items.push({ level: 'concern', message: 'CONSTITUTION.md needs explicit MUST/NEVER rules' });
  }
  const approvalGates = [
    ['intent freeze', /kickoff[\s\S]{0,160}\b(proceed|go)\b|\b(proceed|go)\b[\s\S]{0,160}kickoff/i],
    ['spec freeze', /(sub-step\s*0|intent lock|spec freeze)[\s\S]{0,160}\bproceed\b|\bproceed\b[\s\S]{0,160}(sub-step\s*0|intent lock|spec freeze)/i],
    ['verification', /(demo|verification)[\s\S]{0,160}\bI approve\b|\bI approve\b[\s\S]{0,160}(demo|verification)/i],
  ];
  for (const [gate, pattern] of approvalGates) {
    if (!pattern.test(text)) {
      items.push({ level: 'concern', message: `CONSTITUTION.md missing ${gate} approval gate` });
    }
  }
  const fails = items.filter((i) => i.level === 'fail').length;
  return { items, verdict: fails ? 'FAIL' : items.length ? 'CONCERNS' : 'PASS' };
}

const GUTTER_PATH = () => join(root, 'gothamFiles/.gate/gate-failures.json');
const GUARDRAILS_PATH = () => join(root, 'gothamFiles/.gate/guardrails.md');

export function recordGateFailure(message) {
  const key = hashText(message);
  const p = GUTTER_PATH();
  const result = withFileLock(p, () => {
    let data = { failures: {} };
    if (existsSync(p)) {
      try {
        data = JSON.parse(readFileSync(p, 'utf8'));
      } catch {
        data = { failures: {} };
      }
    }
    data.failures = data.failures ?? {};
    const prev = data.failures[key] ?? { count: 0, message };
    prev.count += 1;
    prev.last = new Date().toISOString();
    data.failures[key] = prev;
    writeJsonAtomic(p, data);
    return { gutter: prev.count >= 3, count: prev.count };
  });
  if (result.gutter) {
    appendGuardrail(`Repeated gate FAIL (×${result.count}): ${message} — Fox switched to sequential patrol`);
  }
  return result;
}

function appendGuardrail(line) {
  const p = GUARDRAILS_PATH();
  const header = '# Fox guardrails\n\n> Lessons from stuck patrols — Alfred reads before retry.\n\n';
  const body = existsSync(p) ? readFileSync(p, 'utf8') : header;
  if (body.includes(line)) return;
  writeFileSync(p, `${body.trimEnd()}\n\n- ${line}\n`);
}

export function shouldAutoRobin(config, parallel, complexity = 'standard', teamState) {
  if (!parallel) return false;
  return parallelDispatchEnabled(config, complexity, teamState).robin;
}

export function shouldAutoProceed(orient, config = {}, statusText = '') {
  if (!orient) return false;
  if (orient.stuck) return false;
  if (orient.bruce_action && orient.bruce_action !== 'none') return false;
  if (orient.gate_verdict === 'FAIL') return false;
  const heavySub = ['3', '4', '4.5'].includes(String(orient.sub_step ?? ''));
  if (orient.gate_verdict === 'CONCERNS' && isBatLoop(config)) {
    if (heavySub || orient.phase === 'architecture') return false;
    if (['discovery', 'prd', 'architecture'].includes(orient.phase)) return false;
  }
  if (orient.context_quality === 'POOR') return false;
  if (orient.graph_pre_demo?.pre_demo_ready === false) return false;
  const batLoop = isBatLoop(config);
  const openQs = statusText ? getAllOpenQuestions(statusText) : [];
  if (statusText && planningCeremonyRequired(statusText) && !isGreenfieldTeamConfirmed(statusText)) return false;
  if (statusText && planningCeremonyRequired(statusText) && !isDesignSourcesResolved(statusText)) return false;
  if (statusText && planningCeremonyRequired(statusText) && !isScheduleResolved(statusText)) return false;
  const preBuild =
    orient.phase === 'discovery' || orient.phase === 'prd' || orient.phase === 'architecture';
  if (preBuild) {
    if (!batLoop || !configFlag(config, 'loop_auto_discovery', true)) return false;
    if (statusText && planningCeremonyRequired(statusText) && !phaseIsDone(statusText, 'kickoff')) return false;
    if (openQs.length > 0) return false;
    if (orient.phase === 'feature_loop') return false;
    if (orient.phase === 'discovery' && statusText && !phaseIsDone(statusText, 'discovery')) {
      const featureListExists = existsSync(join(root, 'gothamFiles/docs/FEATURE_LIST.md'));
      if (featureListExists && !featureListApprovalDone(statusText)) return false;
      return true;
    }
    if (orient.phase === 'prd' && statusText && !phaseIsDone(statusText, 'prd')) {
      return phaseIsDone(statusText, 'discovery') && featureListApprovalDone(statusText);
    }
    if (orient.phase === 'architecture' && statusText) {
      return featureListApprovalDone(statusText) && phaseIsDone(statusText, 'discovery') && phaseIsDone(statusText, 'prd');
    }
    return true;
  }
  if (orient.phase === 'feature_loop' && statusText) {
    if (openQs.length > 0) return false;
    if (!phaseIsDone(statusText, 'architecture')) return false;
    if (phaseField(statusText, 'architecture', 'cave_inspection') !== 'pass') return false;
    if (
      orient.feature &&
      orient.sub_step != null &&
      String(orient.sub_step) !== '0' &&
      !requirementsClarityPass(statusText, orient.feature)
    ) {
      return false;
    }
  }
  return orient.phase === 'feature_loop' || orient.phase === 'design_system' || orient.track === 'bat-signal';
}

export function buildDemoPack(fid, statusText) {
  const converge = runFeatureConverge(fid, statusText);
  const graph = runGraphCheck(fid, statusText, { preDemo: true });
  writeGateArtifact('graph-check', fid, graph);
  const title = graph.pre_demo_ready
    ? `# Demo pack — ${fid}`
    : `# Demo pack — ${fid} — BLOCKED`;
  const blurb = graph.pre_demo_ready
    ? `> Fox patrol summary for Master Bruce — ${new Date().toISOString()}`
    : `> Graph pre-demo not ready — do not invite Master Bruce until Fox \`--graph-check\` PASS. ${new Date().toISOString()}`;
  const lines = [title, '', blurb, '', '## Gate'];
  lines.push(`- **Converge:** ${converge.verdict}`);
  lines.push(
    `- **Graph:** ${graph.verdict}${graph.pre_demo_ready ? ' · ready for Bruce' : ' · NOT ready — Alfred must fix first'}`
  );
  for (const i of graph.items.filter((x) => x.level === 'fail' || x.level === 'concern').slice(0, 5)) {
    lines.push(`  - ${i.message}`);
  }
  for (const i of converge.items.filter((x) => x.level === 'fail').slice(0, 5)) {
    lines.push(`  - ${i.message}`);
  }
  lines.push('', '## Traceability');
  const trace = join(root, 'gothamFiles/docs/TRACEABILITY.md');
  if (existsSync(trace)) {
    const rows = readFileSync(trace, 'utf8').split('\n').filter((l) => l.includes(`| ${fid} `) || l.includes(`|${fid}|`));
    lines.push(...rows.slice(0, 12));
  } else {
    lines.push('- TRACEABILITY.md missing');
  }
  const tasks = runFeatureTasksGate(fid);
  lines.push('', '## Tasks', `- ${tasks.done}/${tasks.total} complete`);
  const out = join(root, `gothamFiles/.gate/demo-pack-${fid}.md`);
  writeFileSync(out, `${lines.join('\n')}\n`);
  return { path: relPath(out), converge: converge.verdict, graph: graph.verdict, pre_demo_ready: graph.pre_demo_ready };
}

/** MR/PR body from gate artifacts — paste-ready for GitLab/GitHub. */
export function generateMrBody(fid, statusText = '', provider = 'gitlab') {
  if (!fid) return { ok: false, reason: 'feature id required' };
  const title = yamlFeatureScalar(statusText, fid, 'title') || fid;
  const prd = findPrdPath(fid);
  const acIds = prd ? parsePrdAcIds(prd) : [];
  const converge = readGateArtifact('converge', fid);
  const plan = readGateArtifact('plan-check', fid);
  const acTest = readGateArtifact('ac-test-check', fid);
  const contract = readGateArtifact('contract-check', fid);
  const review = readJsonFile(join(root, `gothamFiles/.gate/${fid}-review.json`), null);
  const verify = readJsonFile(join(root, 'gothamFiles/.gate/verify-last.json'), null);
  const lines = [
    provider === 'github' ? `# ${fid}: ${title}` : `## ${fid}: ${title}`,
    '',
    '### Summary',
    `Ships **${title}** (${fid}).`,
    '',
    '### Acceptance criteria',
    ...(acIds.length
      ? acIds.map((ac) => `- [ ] ${ac.num}. ${ac.text}`)
      : ['- [ ] PRD acceptance criteria missing']),
    '',
    '### Gates',
    `- Plan-check: ${plan?.verdict ?? 'pending'}`,
    `- AC→test: ${acTest?.verdict ?? 'pending'}`,
    `- Contract: ${contract?.verdict ?? (openapiPath(fid) ? 'pending' : 'n/a')}`,
    `- Converge: ${converge?.verdict ?? 'pending'}`,
  ];
  if (review) {
    lines.push(
      `- Review: bugbot ${review.bugbot_verdict ?? '?'} / security ${review.security_verdict ?? '?'} (${review.findings_count ?? 0} findings)`
    );
  }
  if (verify?.summary) lines.push(`- Verify: ${verify.summary}`);
  lines.push('', '### Traceability', '');
  const trace = join(root, 'gothamFiles/docs/TRACEABILITY.md');
  if (existsSync(trace)) {
    const rows = readFileSync(trace, 'utf8')
      .split('\n')
      .filter((line) => line.includes(`| ${fid} `) || line.includes(`|${fid}|`));
    lines.push(...(rows.length ? rows.slice(0, 15) : ['- No TRACEABILITY rows for this feature']));
  } else {
    lines.push('- TRACEABILITY.md missing');
  }
  lines.push('', '### Test plan', '- [ ] Run feature smoke / CI', '- [ ] Walk AC checklist above');
  const out = join(root, `gothamFiles/.gate/${fid}-mr-body.md`);
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeFileSync(out, `${lines.join('\n')}\n`);
  return { ok: true, path: relPath(out), provider, feature: fid };
}

function parseSemverTag(tag) {
  const m = String(tag ?? '')
    .replace(/^v/i, '')
    .match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), tag: String(tag) };
}

function listVersionTags() {
  if (!isGitRepo()) return [];
  const result = spawnSync('git', ['tag', '--list', 'v*', '--sort=-v:refname'], {
    cwd: root,
    encoding: 'utf8',
    timeout: 10000,
  });
  if (result.status !== 0) return [];
  return result.stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function commitsSinceRef(ref) {
  if (!isGitRepo()) return [];
  const args = ref ? ['log', `${ref}..HEAD`, '--pretty=format:%s'] : ['log', '--pretty=format:%s'];
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', timeout: 15000 });
  if (result.status !== 0) return [];
  return result.stdout.split('\n').map((line) => line.trim()).filter(Boolean);
}

function inferSemverBump(commits) {
  if (!commits.length) return null;
  let major = false;
  let minor = false;
  let patch = false;
  for (const line of commits) {
    if (/^[^!]*!:|BREAKING CHANGE:/i.test(line)) {
      major = true;
      break;
    }
    if (/^feat(\(|:|!)/.test(line)) minor = true;
    if (/^fix(\(|:|!)/.test(line)) patch = true;
  }
  if (major) return 'major';
  if (minor) return 'minor';
  if (patch) return 'patch';
  return 'patch';
}

function bumpSemver(current, bump) {
  if (!current) return bump === 'major' ? '1.0.0' : bump === 'minor' ? '0.1.0' : '0.0.1';
  const next = { ...current };
  if (bump === 'major') return `${next.major + 1}.0.0`;
  if (bump === 'minor') return `${next.major}.${next.minor + 1}.0`;
  return `${next.major}.${next.minor}.${next.patch + 1}`;
}

function promoteChangelogUnreleased(version) {
  const path = join(root, 'CHANGELOG.md');
  if (!existsSync(path)) return { ok: false, reason: 'CHANGELOG.md missing' };
  const text = readFileSync(path, 'utf8');
  if (!text.includes('## [Unreleased]')) return { ok: false, reason: 'CHANGELOG.md missing ## [Unreleased]' };
  const date = new Date().toISOString().slice(0, 10);
  const next = text.replace(
    '## [Unreleased]',
    `## [Unreleased]\n\n## [${version}] - ${date}`
  );
  writeFileSync(path, next);
  return { ok: true, path: relPath(path), version, date };
}

/** Milestone release tag — semver from conventional commits since last v* tag. */
export function runReleaseTag({ milestone = null, dryRun = true, tagOverride = null } = {}) {
  if (!isGitRepo()) return { ok: false, reason: 'not a git repository' };
  const tags = listVersionTags();
  const latestTag = tags[0] ?? null;
  const latestSemver = latestTag ? parseSemverTag(latestTag) : null;
  const commits = commitsSinceRef(latestTag);
  if (!commits.length) return { ok: false, reason: 'no commits since last tag' };
  const bump = inferSemverBump(commits);
  const version = tagOverride?.replace(/^v/i, '') ?? bumpSemver(latestSemver, bump);
  const tag = tagOverride ?? `v${version}`;
  const lintTag = validateConventionalCommitMessage(`chore(release): ${version}`);
  const header = `chore(release): tag ${tag}`;
  const payload = {
    ok: true,
    dry_run: dryRun,
    milestone,
    previous_tag: latestTag,
    proposed_tag: tag,
    version,
    bump,
    commits: commits.length,
    header,
    lint_ok: lintTag.ok,
  };
  if (dryRun) return payload;
  const annotated = spawnSync('git', ['tag', '-a', tag, '-m', header], { cwd: root, encoding: 'utf8', timeout: 15000 });
  if (annotated.status !== 0) {
    return { ok: false, reason: annotated.stderr?.trim() || 'git tag failed', ...payload, dry_run: true };
  }
  const changelog = promoteChangelogUnreleased(version);
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeJsonAtomic(join(root, 'gothamFiles/.gate/last-release-tag.json'), {
    at: new Date().toISOString(),
    tag,
    version,
    bump,
    milestone,
    changelog: changelog.ok ? changelog : { ok: false, reason: changelog.reason },
  });
  return { ...payload, dry_run: false, tagged: true, changelog };
}

export function writeOrientation(payload) {
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  const { agent, detail } = partitionOrientation(payload);
  writeTextAtomic(join(dir, 'orientation.json'), `${JSON.stringify(agent, null, 2)}\n`);
  if (detail) {
    writeTextAtomic(join(dir, 'orientation-detail.json'), `${JSON.stringify(detail, null, 2)}\n`);
  }
  if (payload?.robin_payloads) {
    writeJsonAtomic(join(dir, 'robin-payloads.json'), payload.robin_payloads);
  }
}

export function readAnalyzeCache(fid, text) {
  const p = join(root, `gothamFiles/.gate/${fid}-analyze-cache.json`);
  if (!existsSync(p)) return null;
  try {
    const data = JSON.parse(readFileSync(p, 'utf8'));
    if (data.fingerprint === featureStateFingerprint(text, fid)) return data.result;
  } catch {
    return null;
  }
  return null;
}

export function writeAnalyzeCache(fid, text, result) {
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  writeJsonAtomic(join(dir, `${fid}-analyze-cache.json`), {
    fingerprint: featureStateFingerprint(text, fid),
    result,
    at: new Date().toISOString(),
  });
}

export function runNpmAuditCheck() {
  return runDependencyAuditCheck();
}

export function runDependencyAuditCheck() {
  const items = [];
  let tool = null;
  let result = null;
  if (existsSync(join(root, 'package.json'))) {
    const pm = detectPackageManager(root);
    if (pm) {
      tool = `${pm} audit`;
      const args =
        pm === 'yarn'
          ? ['audit', '--level', 'high', '--json']
          : pm === 'pnpm'
            ? ['audit', '--audit-level', 'high']
            : ['audit', '--audit-level=high', '--json'];
      result = runPackageManagerCommand(root, args);
    }
  } else if (existsSync(join(root, 'pyproject.toml')) || existsSync(join(root, 'requirements.txt'))) {
    tool = 'pip-audit';
    result = spawnSync('pip-audit', ['--format', 'json'], { cwd: root, encoding: 'utf8', timeout: 120000 });
  } else if (existsSync(join(root, 'go.mod'))) {
    tool = 'govulncheck';
    result = spawnSync('govulncheck', ['./...'], { cwd: root, encoding: 'utf8', timeout: 120000 });
  } else if (existsSync(join(root, 'Gemfile'))) {
    tool = 'bundle audit';
    result = spawnSync('bundle', ['audit', 'check'], { cwd: root, encoding: 'utf8', timeout: 120000 });
  } else if (existsSync(join(root, 'Cargo.toml'))) {
    tool = 'cargo audit';
    result = spawnSync('cargo', ['audit', '--json'], { cwd: root, encoding: 'utf8', timeout: 120000 });
  }
  if (!tool) return { items, verdict: 'PASS', tool: null, summary: 'no supported dependency manifest detected' };
  if (result?.error?.code === 'ENOENT') {
    items.push({ level: 'concern', message: `Fox dependency patrol — ${tool} unavailable; install it to audit this stack` });
  } else if (result?.status !== 0) {
    const output = `${result?.stdout ?? ''}\n${result?.stderr ?? ''}`;
    let critical = 0;
    let high = 0;
    try {
      const data = JSON.parse(result?.stdout || '{}');
      const vuln = data.metadata?.vulnerabilities ?? {};
      critical = Number(vuln.critical ?? 0);
      high = Number(vuln.high ?? 0);
    } catch {
      critical = (output.match(/\bcritical\b/gi) ?? []).length;
      high = (output.match(/\bhigh\b/gi) ?? []).length;
    }
    items.push({
      level: critical > 0 ? 'fail' : 'concern',
      message: `Fox dependency patrol — ${tool} reported ${critical ? `${critical} critical` : high ? `${high} high` : 'vulnerabilities or audit errors'}`,
    });
  }
  const verdict = items.some((item) => item.level === 'fail') ? 'FAIL' : items.length ? 'CONCERNS' : 'PASS';
  return { items, verdict, tool, summary: result?.status === 0 ? 'no vulnerabilities reported' : items[0]?.message };
}

export function writeDependencyAuditReport() {
  const result = runDependencyAuditCheck();
  const out = join(root, 'gothamFiles/docs/DEPENDENCY_AUDIT.md');
  const lines = [
    '# Dependency audit',
    '',
    `> Fox-generated ${new Date().toISOString()}`,
    '',
    `- **Tool:** ${result.tool ?? 'none'}`,
    `- **Verdict:** ${result.verdict}`,
    `- **Summary:** ${result.summary ?? 'No findings'}`,
    '',
    '## Findings',
    ...(result.items.length ? result.items.map((item) => `- **${item.level.toUpperCase()}** — ${item.message}`) : ['- None reported']),
    '',
  ];
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, lines.join('\n'));
  return { ...result, path: relPath(out) };
}

export function runCoverageCheck(config, track = 'gotham') {
  const items = [];
  const strategy = join(root, 'gothamFiles/docs/TEST_STRATEGY.md');
  if (!existsSync(strategy) || !existsSync(join(root, 'package.json'))) return { items, verdict: 'PASS' };
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const scripts = pkg.scripts ?? {};
  let cmd = null;
  if (scripts.test?.includes('vitest')) cmd = ['test', '--', '--coverage', '--run', '--maxWorkers=1'];
  else if (scripts.test?.includes('jest')) cmd = ['test', '--', '--coverage', '--passWithNoTests', '--maxWorkers=1'];
  if (!cmd) return { items, verdict: 'PASS' };
  const r = runPackageScript(root, cmd[0], cmd.slice(1), { timeout: 120000 });
  if (r.status !== 0) return { items, verdict: 'PASS' };
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  const pct = out.match(/(?:All files|Statements)\s*\|\s*([\d.]+)/i)?.[1] ?? out.match(/(\d+(?:\.\d+)?)\s*%/)?.[1];
  if (!pct) return { items, verdict: 'PASS' };
  const lines = Number(pct);
  const targetMatch = readFileSync(strategy, 'utf8').match(/Unit\s*\[(\d+)\s*%\]/i);
  const target = targetMatch ? Number(targetMatch[1]) : 70;
  const strictCoverage = configFlag(config, 'coverage_required', false);
  if (lines < target) {
    items.push({
      level: strictCoverage && track !== 'gotham-lite' ? 'fail' : 'concern',
      message: `Fox coverage patrol — ${lines}% lines (target ${target}% per TEST_STRATEGY.md)`,
    });
  }
  return { items, verdict: items.some((i) => i.level === 'fail') ? 'FAIL' : items.length ? 'CONCERNS' : 'PASS' };
}

/** Re-run last verify claim — iron law enforcement (fox.md). */
export function spotVerifyEvidence(feature = null) {
  const p = join(root, 'gothamFiles/.gate/verify-last.json');
  if (!existsSync(p)) return { ok: false, status: 'SKIP', message: 'No verify evidence on file — spot-check did not run' };
  let data;
  try {
    data = JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return { ok: false, status: 'FAIL', message: 'verify-last.json unreadable' };
  }
  const last = data.last ?? data.entries?.[data.entries.length - 1];
  if (!last?.claim) return { ok: false, status: 'SKIP', message: 'No claim to spot-check — spot-check did not run' };
  if (feature && !last.feature) {
    return { ok: false, status: 'FAIL', message: `Verify evidence missing feature ${feature}` };
  }
  if (feature && last.feature !== feature) {
    return { ok: false, status: 'FAIL', message: `Verify evidence is for ${last.feature}, not ${feature}` };
  }
  if (!existsSync(join(root, 'package.json'))) {
    return { ok: false, status: 'SKIP', claim: last.claim, message: 'Non-Node project — spot-check skipped' };
  }
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const scriptMap = { tests: 'test', test: 'test', lint: 'lint', typecheck: 'typecheck', verify: 'test' };
  const script = scriptMap[last.claim] ?? last.claim;
  if (!pkg.scripts?.[script]) {
    return { ok: false, status: 'SKIP', claim: last.claim, message: `No script "${script}" — spot-check skipped` };
  }
  const featureArgs = last.feature
    ? findTestFilesForFeature(last.feature)
        .slice(0, 12)
        .map((file) => relPath(file))
        .filter(Boolean)
    : [];
  const r = runPackageScript(root, script, ['--silent', ...featureArgs]);
  const actual = r.status ?? 1;
  const claimed = Number(last.exit ?? 0);
  const ok = actual === 0 && claimed === 0;
  if (!ok) {
    return {
      ok: false,
      status: 'FAIL',
      claimed,
      actual,
      claim: last.claim,
      message: `Fox spot-check FAIL — claimed exit ${claimed}, actual ${actual}`,
    };
  }
  // Design first — do not upgrade code evidence if design stamps fail.
  const designSpot = spotVerifyDesignEvidence(feature ?? last.feature ?? null);
  if (designSpot.status === 'FAIL') {
    return {
      ok: false,
      status: 'FAIL',
      claim: last.claim,
      message: designSpot.message,
      design: designSpot,
    };
  }
  withFileLock(p, () => {
    const current = JSON.parse(readFileSync(p, 'utf8'));
    const entries = Array.isArray(current.entries) ? current.entries : [];
    const index = entries.findIndex((entry) => entry.at === last.at && entry.claim === last.claim);
    if (index < 0) return;
    const verified = {
      ...entries[index],
      source: 'fox_spot_verify',
      spot_verified_at: new Date().toISOString(),
      spot_command: r.cmd,
      code_fingerprint: computeCodeFingerprint(root),
    };
    entries[index] = verified;
    current.entries = entries;
    if (current.last?.at === last.at && current.last?.claim === last.claim) current.last = verified;
    writeTextAtomic(p, `${JSON.stringify(current, null, 2)}\n`);
  });
  return {
    ok: true,
    status: 'PASS',
    claimed,
    actual,
    claim: last.claim,
    message: 'Fox spot-check — claim verified',
    design: designSpot.status === 'SKIP' ? undefined : designSpot,
  };
}

/** Execute a verify claim in-process — required before script-sourced PASS stamps. */
export function executeVerifyClaim(claim, feature = null, command = null) {
  const scriptMap = { tests: 'test', test: 'test', lint: 'lint', typecheck: 'typecheck', verify: 'test' };
  const script = scriptMap[claim] ?? claim;
  if (command) {
    if (!isAllowedVerifyCommand(command)) {
      return {
        ok: false,
        actual: null,
        cmd: command,
        source: 'fox_script_verify',
        error: 'verify --command must match an allowed test/lint runner (no shell chaining)',
      };
    }
    const r = runVerifyCommand(root, command);
    return {
      ok: Number(r.status ?? 1) === 0,
      actual: Number(r.status ?? 1),
      cmd: command,
      source: 'fox_script_verify',
    };
  }
  if (existsSync(join(root, 'package.json'))) {
    try {
      const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
      if (pkg.scripts?.[script]) {
        const featureArgs = feature
          ? findTestFilesForFeature(feature)
              .slice(0, 12)
              .map((file) => relPath(file))
              .filter(Boolean)
          : [];
        const r = runPackageScript(root, script, ['--silent', ...featureArgs]);
        return {
          ok: Number(r.status ?? 1) === 0,
          actual: Number(r.status ?? 1),
          cmd: r.cmd,
          source: 'fox_script_verify',
        };
      }
    } catch {
      /* fall through */
    }
  }
  return {
    ok: false,
    actual: null,
    cmd: null,
    source: 'fox_script_verify',
    error: `No runnable command for claim "${claim}" — pass --command or add npm script "${script}"`,
  };
}

export function taskPassRequiresVerify(subStep) {
  return ['2', '2.5', '3', '3.5', '4', '4.5', '5'].includes(String(subStep ?? ''));
}

export function buildRobinPayloads(status, options = {}) {
  if (!status) return null;
  const parallel = detectParallelOpportunity(status.text, status.phase);
  if (!parallel) return null;
  const config = readAlfredConfig();
  const autoDispatch = options.auto_dispatch === true;
  const robinAgents = {
    dick: 'generalPurpose',
    damian: 'generalPurpose',
    jason: 'generalPurpose',
    tim: 'explore',
    stephanie: 'generalPurpose',
  };
  const cursorAgentRel = cursorAgentPathForRobin(parallel.robin);
  const track = status.text?.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  const fid = status.feature && status.feature !== 'null' ? status.feature : null;
  const subStep = fid ? nextFeatureSubStep(status.text, fid).step : null;
  const pf = buildPreflight(status.phase, fid, findProjectSkill(status.text), subStep, track);
  const patrol = patrolStateRel();
  const worktreeResult =
    autoDispatch && fid ? prepareRobinWorktree(parallel.robin, fid, config) : null;
  const featureLaneResult =
    autoDispatch && parallel.feature_lane
      ? prepareFeatureWorktree(parallel.feature_lane, config)
      : null;
  const worktree = worktreeResult?.ok === false ? null : worktreeResult;
  const featureLane = featureLaneResult?.ok === false ? null : featureLaneResult;
  const worktreeLine = worktree
    ? `WORKTREE: ${worktree.path} — write deliverables here only; Alfred merges on review PASS`
    : null;
  const tiering = graphModelTieringEnabled(config);
  const modelTier = tiering ? modelTierForRobin(parallel.robin) : null;
  const runId = ensureGraphRunId(fid);
  const tokenBudget = graphNodeTokenBudget(config);
  const spawn = graphSpawnPolicy('agent');
  const fileLocks = [
    ...(Array.isArray(parallel.file_locks) ? parallel.file_locks : []),
    parallel.deliverable,
  ].filter(Boolean);
  const orgCheck = validateOrgFileLocks(parallel.robin, fileLocks, config);
  const orgNode = orgCheck.node;
  const identity = buildGraphIdentity({
    feature: fid,
    nodeId: parallel.robin,
    nodeKind: 'agent',
    nodeType: 'robin',
    runId,
  });
  const spawnAssert = assertSpawnPolicy({ parent_kind: 'deterministic', child_kind: 'agent' });
  return {
    at: new Date().toISOString(),
    opportunity: parallel,
    auto_dispatch: autoDispatch && !orgCheck.blocking,
    ...identity,
    spawn_policy: spawn,
    spawn_ok: spawnAssert.ok,
    token_budget: tokenBudget,
    org_graph: {
      source: orgCheck.org_source,
      mandate: orgNode?.mandate ?? null,
      owns: orgNode?.owns ?? [],
      file_lock_warnings: orgCheck.warnings,
      blocking: orgCheck.blocking,
    },
    ...(modelTier ? { model_tier: modelTier } : {}),
    barrier: {
      required: true,
      pattern: 'diamond',
      merge: 'Alfred main thread + dual reviewer PASS before worktree merge',
      command: `node scripts/alfred-fox.mjs --robin-barrier --feature ${fid ?? 'FN'} --robin ${parallel.robin}`,
      node_kind: 'join',
    },
    worktree,
    worktree_error: worktreeResult?.ok === false ? worktreeResult.reason : null,
    feature_lane_worktree: featureLane,
    feature_lane_worktree_error: featureLaneResult?.ok === false ? featureLaneResult.reason : null,
    alfred_line: orgCheck.blocking
      ? `Robin ${parallel.robin} blocked — file_locks outside org mandate; fix locks or set graph_org_strict=false`
      : autoDispatch
        ? worktree
          ? `Robin ${parallel.robin} in worktree — ${parallel.task}`
          : `Robin ${parallel.robin} dispatched — ${parallel.task}`
        : `Master Bruce — ${parallel.robin} can ${parallel.task} while we continue the main loop. Proceed in parallel?`,
    robin_task: {
      subagent_type: robinAgents[parallel.robin] ?? 'generalPurpose',
      readonly: parallel.robin === 'tim',
      ...(cursorAgentRel ? { cursor_agent: cursorAgentRel } : {}),
      ...(modelTier ? { model_tier: modelTier } : {}),
      ...identity,
      spawn_policy: spawn,
      token_budget: tokenBudget,
      contract: {
        inputs: pf,
        outputs: [parallel.deliverable ?? 'see MISSION'],
        done_when: parallel.task,
      },
      description: `${parallel.robin} — ${parallel.task}`,
      prompt: [
        'Robin dispatch — Batman ops. Fresh context — do not rely on chat history.',
        ...(cursorAgentRel ? [`@${cursorAgentRel}`, 'Follow the Cursor agent role above for specialty and constraints.'] : []),
        `GRAPH: graph_id=${identity.graph_id} run_id=${identity.run_id} node_id=${identity.node_id} node_kind=agent`,
        `ORG MANDATE: ${orgNode?.mandate ?? 'unscoped'} · owns ${(orgNode?.owns ?? []).join(', ') || '∅'}`,
        `SPAWN POLICY: may_spawn_agents=false — do not nest Robins/Tasks; on_timeout=sequential_fallback`,
        tokenBudget > 0 ? `TOKEN BUDGET: soft cap ${tokenBudget} tokens for this node` : '',
        ...(modelTier ? [modelTierPromptLine(modelTier)] : []),
        `@${patrol}`,
        `FILES: ${pf.map((f) => `@${f}`).join(' ')}`,
        worktreeLine,
        `MISSION: ${parallel.task}`,
        `INPUTS: ${pf.join(', ')}`,
        `OUTPUTS: ${parallel.deliverable ?? 'deliverable path in MISSION'}`,
        `DONE WHEN: ${parallel.task}`,
        'DELIVERABLE: [path Alfred sets in mission]',
        'STOP WHEN: deliverable exists and lint-clean',
        'DO NOT: edit project-status.yml; no yaml flags; ponytail diff only; do not dispatch nested Robins/Tasks; inherit file_locks + SoT only',
        'ON TIMEOUT: stop; Alfred continues sequentially (sequential_fallback)',
      ]
        .filter(Boolean)
        .join('\n'),
    },
    reviewer_tasks: buildRobinReviewerTasks({
      pf,
      deliverable: parallel.deliverable,
      fid,
    }),
    reviewers: {
      spec: 'Dispatch reviewer_tasks.spec as readonly Task',
      quality: 'Dispatch reviewer_tasks.quality as readonly Task (parallel with spec)',
      spec_agent: existsSync(join(root, REVIEWER_SPEC_AGENT)) ? REVIEWER_SPEC_AGENT : null,
      quality_agent: existsSync(join(root, REVIEWER_QUALITY_AGENT)) ? REVIEWER_QUALITY_AGENT : null,
      merge_worktree: worktree ? `On dual PASS run Fox --worktree-merge --robin ${parallel.robin} --feature ${fid}` : null,
    },
    blocked: orgCheck.blocking,
  };
}

export function writeReworkCheckpoint(fid, subStep, reason = '', options = {}) {
  if (!isValidFeatureId(fid)) throw new Error(`Invalid feature id: ${fid}`);
  const p = join(root, 'gothamFiles/.gate/rework.json');
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  const requestedCategories = Array.isArray(options.categories)
    ? options.categories.filter((category) => ['requirement', 'design', 'architecture', 'quality', 'implementation'].includes(category))
    : [];
  const categories = requestedCategories.length ? [...new Set(requestedCategories)] : classifyDemoFeedback(reason);
  const payload = { feature: fid, sub_step: subStep, reason, categories, at: new Date().toISOString() };
  writeJsonAtomic(p, payload);
  const rejectionPath = demoRejectionsPath(fid);
  const rejection = withFileLock(rejectionPath, () => {
    const current = readJsonFile(rejectionPath, { feature: fid, count: 0, events: [] });
    const next = {
      feature: fid,
      count: Number(current.count ?? 0) + 1,
      events: [...(Array.isArray(current.events) ? current.events : []), payload].slice(-10),
    };
    writeJsonAtomic(rejectionPath, next);
    return next;
  });
  const durable = categories.some((category) => category !== 'implementation');
  writeJsonAtomic(docsReconciliationPath(fid), {
    feature: fid,
    required: durable,
    reconciled: !durable,
    categories,
    artifacts_touched: [],
    rejection_count: rejection.count,
    at: payload.at,
  });
  return { ...payload, rejection_count: rejection.count, docs_reconciliation_required: durable };
}

export function readReworkCheckpoint() {
  const p = join(root, 'gothamFiles/.gate/rework.json');
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return null;
  }
}

function readJsonFile(path, fallback = null) {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return fallback;
  }
}

function demoRejectionsPath(fid) {
  return join(root, `gothamFiles/.gate/${fid}-rejections.json`);
}

function docsReconciliationPath(fid) {
  return join(root, `gothamFiles/.gate/${fid}-docs-reconciled.json`);
}

export function classifyDemoFeedback(reason = '') {
  const text = String(reason).toLowerCase();
  const categories = [];
  if (/\b(requirement|scope|acceptance|ac\b|behavior|behaviour|feature|prd)\b/.test(text)) categories.push('requirement');
  if (/\b(design|token|theme|color|colour|font|spacing|visual|component contract)\b/.test(text)) categories.push('design');
  if (/\b(architecture|api|schema|database|data model|contract|migration)\b/.test(text)) categories.push('architecture');
  if (/\b(security|nfr|performance|accessibility|constraint|compliance|availability)\b/.test(text)) categories.push('quality');
  if (categories.length === 0 && /\b(implementation[- ]only|bug|defect|regression|broken)\b/.test(text)) {
    categories.push('implementation');
  }
  return categories.length ? [...new Set(categories)] : ['requirement'];
}

export function readDemoRejectionState(fid) {
  if (!isValidFeatureId(fid)) return null;
  const persisted = readJsonFile(demoRejectionsPath(fid));
  if (persisted) return persisted;
  const legacy = readReworkCheckpoint();
  if (legacy?.feature === fid) {
    return { feature: fid, count: 1, events: [legacy], legacy: true };
  }
  return { feature: fid, count: 0, events: [] };
}

export function readDocsReconciliationState(fid) {
  if (!isValidFeatureId(fid)) return null;
  const persisted = readJsonFile(docsReconciliationPath(fid));
  if (persisted) return persisted;
  const rejection = readDemoRejectionState(fid);
  if ((rejection?.count ?? 0) === 0) return null;
  return {
    feature: fid,
    required: true,
    reconciled: false,
    categories: rejection.events?.at(-1)?.categories ?? ['requirement'],
    artifacts_touched: [],
    rejection_count: rejection.count,
    legacy: true,
  };
}

export function markDocsReconciled(fid, artifacts = []) {
  if (!isValidFeatureId(fid)) throw new Error(`Invalid feature id: ${fid}`);
  const current = readDocsReconciliationState(fid) ?? {
    feature: fid,
    required: true,
    categories: ['requirement'],
    rejection_count: readDemoRejectionState(fid)?.count ?? 0,
  };
  const touched = [...new Set(artifacts.filter(Boolean))];
  if (current.required && touched.length === 0) {
    return { ok: false, error: 'at least one reconciled source-of-truth artifact is required' };
  }
  const payload = {
    ...current,
    ok: true,
    reconciled: true,
    artifacts_touched: touched,
    reconciled_at: new Date().toISOString(),
  };
  writeJsonAtomic(docsReconciliationPath(fid), payload);
  return payload;
}

export function orientationCacheValid(maxAgeMs = 180000) {
  const orientPath = join(root, 'gothamFiles/.gate/orientation.json');
  const statusPath = join(root, 'project-status.yml');
  if (!existsSync(orientPath) || !existsSync(statusPath)) return null;
  try {
    const cached = JSON.parse(readFileSync(orientPath, 'utf8'));
    const statusMtime = statSync(statusPath).mtimeMs;
    if (cached.status_mtime !== statusMtime) return null;
    if (Date.now() - new Date(cached.at).getTime() > maxAgeMs) return null;
    return cached;
  } catch {
    return null;
  }
}

export function writeVerifyEvidence(entry) {
  const p = join(root, 'gothamFiles/.gate/verify-last.json');
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  withFileLock(p, () => {
    let data = { entries: [] };
    if (existsSync(p)) {
      try {
        data = JSON.parse(readFileSync(p, 'utf8'));
      } catch {
        data = { entries: [] };
      }
    }
    data.entries = data.entries ?? [];
    const enriched = {
      ...entry,
      at: new Date().toISOString(),
      code_fingerprint: computeCodeFingerprint(root),
      context_fingerprint: entry.context_fingerprint ?? readContextFingerprintFromState(),
    };
    data.entries.push(enriched);
    data.entries = data.entries.slice(-20);
    data.last = data.entries[data.entries.length - 1];
    writeTextAtomic(p, `${JSON.stringify(data, null, 2)}\n`);
  });
}

function readContextFingerprintFromState() {
  const p = PATROL_STATE_PATH();
  if (!existsSync(p)) return null;
  const m = readFileSync(p, 'utf8').match(/Context fingerprint:\*\* `([a-f0-9]+)`/);
  return m ? m[1] : null;
}

export function deriveBruceNextAction(bruceAction, context = {}) {
  switch (bruceAction) {
    case 'confirm_team':
      return 'Tell Alfred how many humans will build this and whether work is solo, sequential, paired, or parallel ownership.';
    case 'confirm_design_sources':
      return 'Share Figma, Adobe XD, or web reference URLs for the UI — or say none if we should define look and feel later.';
    case 'confirm_schedule':
      return 'Give a target production/go-live date (YYYY-MM-DD or clear month), or say none and Alfred will propose dated milestones.';
    case 'proceed':
      return 'Review the kickoff debrief, then say “proceed” or describe what must change.';
    case 'approve_feature_list':
      return 'Review the feature list, then approve it or describe the required changes.';
    case 'approve':
      return 'Review the demo, then say “I approve” or describe the changes you found.';
    case 'design_sweep_proceed':
      return 'Alfred proposed an L3 direction-lock plan — say “proceed” to accept, or describe what to change.';
    case 'design_sweep_approve_direction':
      return 'Review the shared shell and reference screens, then say “I approve” or list patches.';
    case 'design_sweep_continue':
      return 'Design sweep checkpoint — say “continue” to propagate the next screen chunk.';
    case 'design_sweep_approve_screen':
      return 'Review this unique screen, then say “I approve” or describe patches.';
    case 'commit':
      return 'Say “commit” or “I approve” when ready — Alfred will sync ROADMAP + CHANGELOG and commit to git.';
    case 'verify_fix':
      return 'Follow Alfred’s repro steps, confirm the bug is fixed, then say “bug fixed” or “I approve” — Alfred will commit via Fox.';
    case 'fix_commit':
      return 'Say “commit” or “bug fixed” — Alfred will commit the verified fix via Fox --fix-commit.';
    case 'feature_list_from_requirements':
      return 'Say proceed to draft FEATURE_LIST from your supplied requirements, or request research, PRFAQ, or grill if you still want them.';
    case 'reconcile_docs':
      return 'Review the proposed source-of-truth document updates; code remains blocked until they are reconciled. You may also restate acceptance criteria from scratch for a PRD rewrite.';
    case 'restate_ac':
      return 'Restate this feature’s acceptance criteria in your own words, or say proceed to reconcile the existing docs first.';
    case 'client_accept':
      return 'Engineering demo is approved — when the client/stakeholder signs off, say “client accepted”.';
    case 'track_redirect':
      return context.track_redirect?.reason
        ? `Confirm track switch to ${context.track_redirect.suggest} or describe product work to stay on the current track.`
        : 'Confirm whether this is a quick fix (bat-signal) or full product work.';
    case 'patrol_blocked':
      return 'Headless patrol needs an executor adapter — continue supervised in chat, or configure patrol_executor_command.';
    case 'escalate_demo':
      return 'Restate the feature acceptance criteria or approve a focused Tower review; three demo rejections have stopped automatic rework.';
    case 'production_readiness_suggested':
      return 'Say yes when you want Solstice to run the production-readiness audit.';
    case 'block': {
      const issue = context.gate_issue?.message ?? context.gate_issue ?? '';
      if (/graph|intent debt|SoT|TRACEABILITY|spot-check|converge/i.test(String(issue))) {
        return `Alfred is closing graph gaps before demo${issue ? ` — ${issue}` : ''}. Nothing needed from Bruce until ready.`;
      }
      const layer = context.failure_layer ? ` (${context.failure_layer} layer)` : '';
      return `Resolve the current blocker${layer}${issue ? `: ${issue}` : ''}.`;
    }
    default:
      return 'Nothing is required from Bruce now; Alfred owns the next workflow step.';
  }
}

export function formatBruceActionHuman(orient = {}) {
  return deriveBruceNextAction(orient.bruce_action ?? 'none', {
    failure_layer: orient.failure_layer,
    gate_issue: orient.gate_issues?.[0],
  });
}

export function buildOrientation(status) {
  const mode = detectMode();
  const rawConfig = readAlfredConfig();
  if (mode === 'RETROFIT' && standardsNeedsDiscovery()) {
    try {
      discoverStandards(false);
    } catch {
      /* optional */
    }
  }
  if (status) {
    applySpecReadyFastPath(status);
    applyAutoGothamLiteTrack(status);
    syncDeclaredDeliverySurfacesIfEmpty();
    status = readStatus() ?? status;
  }
  if (!status) {
    const engagement = detectEngagementMode('');
    const actEmpty = 'full';
    const ctxEmpty = resolveContextProfile(rawConfig, { activation: actEmpty, phase: null, track: 'gotham' });
    try {
      buildLeanManifest(ctxEmpty.profile);
    } catch {
      /* optional */
    }
    return {
      at: new Date().toISOString(),
      mode,
      engagement_mode: mode === 'RETROFIT' ? 'retrofit' : engagement,
      phase: null,
      feature: null,
      sub_step: null,
      track: 'gotham',
      complexity: 'standard',
      next: mode === 'RETROFIT' ? 'retrofit survey' : 'discovery',
      gate_verdict: 'PASS',
      bruce_action: 'none',
      bruce_next_action: deriveBruceNextAction('none'),
      fox_tasks: ['orient'],
      ram_profile: inspectRamSafeConfig(rawConfig),
      config: rawConfig,
      context_profile: ctxEmpty.profile,
      context_profile_source: ctxEmpty.source,
      scaffolding_level: scaffoldingLevelForProfile(ctxEmpty.profile),
      instruction_hint: instructionHintForProfile(ctxEmpty.profile),
      suggested_model_tier: suggestedModelTierForProfile(ctxEmpty.profile),
      context_audit_due: contextAuditDue(),
      ...(() => {
        const cookbook = readSteeringCookbookRequest();
        return {
          cookbook_requested: cookbook.requested,
          cookbook_part: cookbook.requested ? cookbook.part : null,
          cookbook_load: cookbook.requested ? buildCookbookTaggedLoad(cookbook.part) : null,
        };
      })(),
    };
  }
  const { text, phase, feature: rawFeature } = status;
  const feature = rawFeature && rawFeature !== 'null' ? rawFeature : null;
  const track = text.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  const features = parseFeatures(text);
  const complexity = inferComplexity(text, features.length);
  const teamState = readTeamState(text);
  const deliveryProfile = resolveDeliveryProfile({
    statusText: text,
    track,
    featureCount: features.length,
    config: rawConfig,
  });
  const configAfterDelivery = applyDeliveryConfigOverrides(rawConfig, deliveryProfile);
  let subStep = null;
  let next = phaseNext(phase, text);
  if (phase === 'feature_loop' && feature) {
    const n = nextFeatureSubStep(text, feature);
    subStep = n.step;
    next = n.label;
  }
  const config = applyLaptopModePreset(configAfterDelivery, phase, text, feature, subStep);
  const activationForProfile = activationMode(phase, track);
  const ctxResolved = resolveContextProfile(config, {
    activation: activationForProfile,
    phase,
    subStep,
    track,
  });
  try {
    buildLeanManifest(ctxResolved.profile);
  } catch {
    /* optional */
  }
  const gate = runGates({ verify: false, light: !featureLoopGateMandatory(config, phase) });
  const parallel = detectParallelOpportunity(text, phase);
  const liteHint = suggestGothamLiteTrack(root, text, features.length);
  const sequentialOnly = sequentialDispatchRequired(config);
  const autoRobin = !sequentialOnly && shouldAutoRobin(config, parallel, complexity, teamState);
  const robinPayloads =
    !sequentialOnly && parallel ? buildRobinPayloads(status, { auto_dispatch: autoRobin }) : null;
  const waveOpportunity =
    feature && subStep != null && shouldUseWave(phase, subStep, feature, config, track);
  const pendingWave = feature ? (readFeatureTasks(feature)?.tasks?.filter((t) => !t.passes) ?? []) : [];
  const waveRequired =
    waveOpportunity &&
    pendingWave.length >= 2 &&
    parallelDispatchEnabled(config, complexity, teamState).wave;
  const wavePayloads =
    !sequentialOnly && waveOpportunity
      ? buildWavePayloads({ text, phase, feature }, subStep, {
          auto_dispatch: shouldAutoWave(config, true, complexity, teamState) || waveRequired,
        })
      : null;
  const waveAutoDispatch =
    (shouldAutoWave(config, waveOpportunity, complexity, teamState) || waveRequired) && !!wavePayloads;
  let bruceAction = 'none';
  if (phase === 'feature_loop' && feature && subStep === '5') bruceAction = 'approve';
  if (phase === 'feature_loop' && feature && subStep === '5.1') bruceAction = 'commit';
  if (
    phase === 'feature_loop' &&
    feature &&
    yamlBoolInFeature(text, feature, 'demo_approved') &&
    clientAcceptanceRequired(text, config) &&
    !hasClientAcceptance(feature) &&
    !['block', 'reconcile_docs', 'escalate_demo', 'approve'].includes(bruceAction)
  ) {
    bruceAction = 'client_accept';
  } else if (
    phase === 'feature_loop' &&
    feature &&
    yamlBoolInFeature(text, feature, 'demo_approved') &&
    isGitRepo() &&
    !yamlBoolInFeature(text, feature, 'git_committed') &&
    !['block', 'reconcile_docs', 'escalate_demo', 'approve', 'client_accept'].includes(bruceAction)
  ) {
    bruceAction = 'commit';
  }
  if (gate.verdict === 'FAIL' && ['discovery', 'prd', 'architecture', 'feature_loop', 'design_system'].includes(phase)) {
    bruceAction = 'block';
  }
  if (
    gate.verdict === 'CONCERNS' &&
    ((phase === 'feature_loop' && ['3', '4', '4.5'].includes(String(subStep))) ||
      ['discovery', 'prd', 'architecture'].includes(phase))
  ) {
    bruceAction = 'block';
  }
  if (phase === 'done' && allFeaturesDemoApproved(text) && !productionReadinessReportDone(text)) {
    bruceAction = 'production_readiness_suggested';
  }
  const openQuestions = getAllOpenQuestions(text);
  const planningState = planningWorkflow(text, readWorkflowTrackOverrides(text));
  if (
    ['discovery', 'prd', 'architecture', 'feature_loop', 'design_system'].includes(phase) &&
    !phaseIsDone(text, 'kickoff')
  ) {
    bruceAction = 'block';
  }
  if (
    ((phase === 'discovery' && existsSync(join(root, 'gothamFiles/docs/FEATURE_LIST.md'))) ||
      ['prd', 'architecture', 'feature_loop', 'design_system'].includes(phase)) &&
    !featureListApprovalDone(text)
  ) {
    bruceAction = 'block';
  }
  if (
    phase === 'feature_loop' &&
    feature &&
    subStep != null &&
    String(subStep) !== '0' &&
    !requirementsClarityPass(text, feature)
  ) {
    bruceAction = 'block';
  }
  if (planningState.current?.status === 'blocked') bruceAction = 'block';
  const featureListDoc = readGothamDoc('FEATURE_LIST.md');
  const hasFeatureListDoc = !!featureListDoc && featureListDoc.trim().length >= 20;
  const reqSufficient = bruceRequirementsSufficient(text);
  if (
    phaseIsDone(text, 'kickoff') &&
    !hasFeatureListDoc &&
    reqSufficient &&
    bruceAction === 'none'
  ) {
    bruceAction = 'feature_list_from_requirements';
  }
  const session = updateSessionState(phase, feature, subStep);
  const pfFiles = buildPreflight(phase, feature, findProjectSkill(text), subStep, track);
  const byteRecord = recordContextBytesFromPaths(pfFiles, config);
  let contextSignal = byteRecord.signal ?? computeContextSignal(session.context_bytes ?? 0, config);
  if (contextSignal.signal === 'ROTATE') {
    writeSessionState({ context_bytes: 0, rotate_pending: true });
    contextSignal = computeContextSignal(0, config);
  }
  const contextQuality = resolveContextQuality(
    session.sub_step_count ?? 0,
    phase,
    contextSignal.signal
  );
  const stuckResult = checkStuckState();
  const rework = readReworkCheckpoint();
  const rejectionState = feature ? readDemoRejectionState(feature) : null;
  const docsReconciliation = feature ? readDocsReconciliationState(feature) : null;
  const intentDebtActive =
    (rejectionState?.count ?? 0) >= 2 ||
    /intent debt|demo rejected|wrong (feature|product|brief)/i.test(rework?.reason ?? '');
  const failureLayer = diagnoseFailureLayer({
    causes: stuckResult.causes ?? [],
    gateIssues: gate.items ?? [],
    phase,
    subStep,
    openQuestionsCount: openQuestions.length,
    intentDebt: intentDebtActive,
  });
  writeStuckState(stuckResult, failureLayer);
  if (stuckResult.stuck) bruceAction = 'block';
  if (
    phase === 'discovery' &&
    discoveryTurnCapReached(session, config) &&
    isBatLoop(config)
  ) {
    bruceAction = 'block';
  }
  const engagementForGates = detectEngagementMode(text);
  const blockingOpenQuestions = getBlockingOpenQuestions(text, {
    engagement: engagementForGates,
    phase,
  });
  if (
    blockingOpenQuestions.length > 0 &&
    ['prd', 'architecture', 'design_system', 'feature_loop'].includes(phase)
  ) {
    bruceAction = 'block';
  }
  if (
    phase === 'feature_loop' &&
    (!phaseIsDone(text, 'architecture') || phaseField(text, 'architecture', 'cave_inspection') !== 'pass')
  ) {
    bruceAction = 'block';
  }
  if (phase === 'prd' && blockingOpenQuestions.length > 0 && isBatLoop(config)) {
    bruceAction = 'block';
  }
  if (phase === 'feature_loop' && feature && featureRequiresCrApproval(feature, text)) {
    bruceAction = 'block';
  }
  if (engagementForGates === 'bau') ensureBauQueue();
  const heavySub =
    ['3', '4', '4.5'].includes(String(subStep)) || phase === 'architecture';
  if (contextQuality === 'POOR' && heavySub && isBatLoop(config)) {
    bruceAction = 'block';
  }
  const teamConfirmed = isGreenfieldTeamConfirmed(text);
  const designSourcesResolved = isDesignSourcesResolved(text);
  const scheduleResolved = isScheduleResolved(text);
  const scheduleState = readScheduleState(text);
  const scheduleWarnings = computeMilestoneScheduleWarnings(text);
  const humanGatePhase = ['discovery', 'prd', 'architecture', 'feature_loop', 'design_system'].includes(phase);
  if (humanGatePhase && !teamConfirmed) {
    bruceAction = 'confirm_team';
  } else if (humanGatePhase && !designSourcesResolved) {
    bruceAction = 'confirm_design_sources';
  } else if (humanGatePhase && !scheduleResolved) {
    bruceAction = 'confirm_schedule';
  } else if (humanGatePhase && !phaseIsDone(text, 'kickoff')) {
    bruceAction = 'proceed';
  } else if (
    ((phase === 'discovery' && existsSync(join(root, 'gothamFiles/docs/FEATURE_LIST.md'))) ||
      ['prd', 'architecture', 'feature_loop', 'design_system'].includes(phase)) &&
    !featureListApprovalDone(text)
  ) {
    bruceAction = 'approve_feature_list';
  }
  if (docsReconciliation?.required && !docsReconciliation.reconciled) {
    bruceAction = (rejectionState?.count ?? 0) >= 3 ? 'escalate_demo' : 'reconcile_docs';
  }
  const graphEnabled = configFlag(config, 'graph_engineering', false);
  let graphCheck = null;
  let featureTopology = null;
  let graphEngineeringEffective = false;
  let graphTopologyReasons = [];
  let graphRepairRequired = false;
  const graphPreDemo = phase === 'feature_loop' && ['4.5', '5'].includes(String(subStep ?? ''));
  if (graphEnabled && phase === 'feature_loop' && feature) {
    stampFeatureTopology(feature);
    const graphStatus = readStatus()?.text ?? text;
    const routing = featureUsesGraphEngineering(feature, graphStatus, config);
    featureTopology = routing.topology;
    graphEngineeringEffective = routing.effective;
    graphTopologyReasons = routing.reasons;
    graphCheck = runGraphCheck(feature, graphStatus, { subStep, preDemo: graphPreDemo });
    if (graphPreDemo) {
      writeGateArtifact('graph-check', feature, graphCheck);
      if (
        graphEngineeringEffective &&
        !graphCheck.pre_demo_ready &&
        !['reconcile_docs', 'escalate_demo'].includes(bruceAction)
      ) {
        graphRepairRequired = true;
        bruceAction = 'block';
        const graphIssue =
          graphCheck.items.find((i) => i.level === 'fail') ??
          graphCheck.items.find((i) => i.level === 'concern');
        if (graphCheck.verdict === 'FAIL') {
          gate.verdict = 'FAIL';
        } else if (gate.verdict === 'PASS') {
          gate.verdict = 'CONCERNS';
        }
        if (graphIssue) {
          gate.items = [
            { level: graphIssue.level, message: graphIssue.message },
            ...gate.items,
          ].slice(0, 5);
        }
      }
    }
  }
  const designSweep = readDesignSweep();
  const designSweepSummary = summarizeDesignSweep(designSweep);
  const sweepBruce = designSweepBruceAction(designSweep);
  if (sweepBruce) bruceAction = sweepBruce;
  const fixPending = readFixPending();
  if (
    fixPending?.fix_ready &&
    isGitRepo() &&
    !hasFixCommitted(fixPending.slug) &&
    (track === 'bat-signal' || track === 'nano') &&
    !['block', 'reconcile_docs', 'escalate_demo'].includes(bruceAction)
  ) {
    bruceAction = hasFixApproval(fixPending.slug) ? 'fix_commit' : 'verify_fix';
  }
  const foundationDetect = feature === 'F1' ? detectExistingFoundation(root) : { ready: false, reasons: [] };
  const foundationSkip = foundationSkipEligible(text, feature, foundationDetect);
  const foxLock = isFoxLockActive(config);
  const receiptValid = validateReceiptEvidence({
    feature,
    context_fingerprint: computeContextFingerprint({
      phase,
      feature,
      sub_step: subStep,
      next,
      gate_verdict: gate.verdict,
    }),
  });
  const recommendFreshChat = shouldRecommendFreshChat(phase, feature, subStep);
  const freshPatrol = requiresFreshPatrol(phase, subStep, contextQuality, config, contextSignal.signal);
  const newChatRequired = freshPatrol || recommendFreshChat || contextSignal.signal === 'ROTATE';
  const autoProceed = shouldAutoProceed(
    {
      phase,
      feature,
      track,
      gate_verdict: gate.verdict,
      bruce_action: bruceAction,
      context_quality: contextQuality,
      stuck: stuckResult.stuck,
      sub_step: subStep,
    },
    config,
    text
  );
  if (feature && executionPath(feature)) {
    syncFeatureTasksFromExecution(feature);
  }
  const changeFolder =
    feature && phase === 'feature_loop'
      ? ensureChangeFolder(feature, text, { phase, track, mode, feature })
      : null;
  if (feature) archiveChangeFolderIfShipped(feature, text);
  const superpowersStrict = configFlag(
    config,
    'superpowers_strict',
    track === 'gotham' || track === 'oracle'
  );
  const superSkills = superpowersSkillsForOrient(phase, subStep, config);
  const superpowersMissing =
    configFlag(config, 'superpowers_strict', track === 'gotham' || track === 'oracle') &&
    phase === 'feature_loop' &&
    ['2', '3', '4', '4.5'].includes(String(subStep ?? '')) &&
    superSkills.length === 0;
  const constraintsText = existsSync(join(root, 'gothamFiles/docs/CONSTRAINTS.md'))
    ? readFileSync(join(root, 'gothamFiles/docs/CONSTRAINTS.md'), 'utf8')
    : '';
  const stackPreset = applyStackPreset(constraintsText);
  const contextBudget = computeContextBudget(
    {
      wave_payloads: wavePayloads,
      recommend_fresh_chat: recommendFreshChat,
      new_chat_required: newChatRequired,
      session_sub_step_count: session.sub_step_count,
    },
    config
  );
  const statusPath = join(root, 'project-status.yml');
  const workflowTrackStale = workflowTrackWasStale();
  const workflowChecklist = writeWorkflowChecklistArtifact(text);
  const sessionFlow = writeWorkflowTrackArtifact(text);
  const skillPlan = writeSkillProcurementPlanArtifact(text);
  const environmentPlan = writeEnvironmentProcurementPlanArtifact(text);
  syncEnvironmentManifestDetection(environmentPlan);
  const cursorAgentsList = environmentPlan.cursor_agents ?? detectCursorAgents();
  const cursorCommandsList = environmentPlan.cursor_commands ?? detectCursorCommands();
  const cursorSurfacesMissing =
    existsSync(join(root, '.cursor/skills/alfred/SKILL.md')) &&
    (!cursorAgentsList.includes('robin-dick') || !cursorCommandsList.includes('alfred-status'));
  const kickoffResearch =
    phase === 'discovery' && configFlag(config, 'kickoff_research', false)
      ? writeKickoffResearchBundle(text)
      : null;
  const planCheck =
    phase === 'feature_loop' && feature && yamlBoolInFeature(text, feature, 'tests')
      ? tasksCoverAcceptanceCriteria(feature)
      : null;
  const engagementMode = detectEngagementMode(text);
  const engagementMeta = engagementInference(text);
  const devopsInferOrient = inferDevOpsRequired({
    statusText: text,
    constraints: readGothamDoc('CONSTRAINTS.md'),
    nfr: readGothamDoc('NFR.md'),
  });
  const deliverySurfacesOrient = detectDeliverySurfaces({ statusText: text });
  const deliverySurfacesReconcile = reconcileDeliverySurfaces({ statusText: text });
  const freezeState = milestoneFreezeState(text);
  const currentCr = yamlNestedVal(text, 'project', 'current_cr') || null;
  const incidentPrior = yamlNestedVal(text, 'incident', 'prior_engagement') || null;
  const dualTrackFreezeOffer =
    engagementMode === 'dual-track' && anyDemoApproved(text) && !freezeState.active;
  const trackRedirect = suggestTrackRedirect(text, phase, track);
  if (
    trackRedirect &&
    bruceAction === 'none' &&
    !['feature_loop', 'done', 'production_readiness', 'platform_ops', 'post_ship'].includes(phase ?? '')
  ) {
    bruceAction = 'track_redirect';
  }
  if (patrolExecutorMissing(config) && configFlag(config, 'headless_patrol', false)) {
    /* orient flag only — do not override human gates */
  }
  const estateFilesOrient = countEstateSourceFilesFull();
  const cbmStateOrient = detectCbmState(root, config);
  const cbmOfferOrient = shouldOfferCbm(root, text, config);
  const cookbookSteering = readSteeringCookbookRequest();
  const orientPayload = {
    at: new Date().toISOString(),
    mode,
    engagement_mode: engagementMode,
    devops_required: devopsInferOrient.required,
    devops_required_reason: devopsInferOrient.reason,
    delivery_surfaces: deliverySurfacesOrient.surfaces,
    delivery_surface_paths: deliverySurfacesOrient.surface_paths,
    delivery_surfaces_declared: deliverySurfacesFromStatus(text),
    delivery_surfaces_sources: deliverySurfacesOrient.sources,
    delivery_surfaces_reconcile: {
      aligned: deliverySurfacesReconcile.aligned,
      missing_in_declared: deliverySurfacesReconcile.missing_in_declared,
      extra_in_declared: deliverySurfacesReconcile.extra_in_declared,
      type_surface_mismatch: deliverySurfacesReconcile.type_surface_mismatch,
    },
    spec_ready_evidence: specReadyEvidenceComplete(text),
    spec_ready_intent: specReadyIntentActive(text),
    planning_ceremony_required: planningCeremonyRequired(text),
    suggested_nano_track: suggestNanoTrack(text),
    engagement_inference: {
      matches: engagementMeta.matches,
      ambiguous: engagementMeta.ambiguous,
      needs_confirm: engagementMeta.needs_confirm,
      confirmed: engagementMeta.confirmed,
    },
    dual_track_freeze_offer: dualTrackFreezeOffer,
    design_sweep: designSweepSummary,
    incident_prior_engagement: incidentPrior,
    milestone_freeze: freezeState,
    current_cr: currentCr,
    cr_approved: currentCr ? hasCrApproval(currentCr) : false,
    bau_queue_depth: engagementMode === 'bau' || engagementMode === 'hypercare' ? bauQueueDepth() : 0,
    phase,
    feature,
    sub_step: subStep,
    track,
    complexity,
    team_state: teamState,
    ceremony_tier: teamState.ceremony_tier,
    delivery_profile: deliveryProfile.tier,
    delivery_mode: deliveryProfile.mode,
    delivery_summary: deliveryProfile.summary,
    delivery_phases: deliveryProfile.phases,
    delivery_gates: deliveryProfile.gates,
    delivery_quality: deliveryProfile.quality,
    delivery_token: deliveryProfile.token,
    delivery_escalate: deliveryProfile.escalate_triggers,
    delivery_reasons: deliveryProfile.reasons,
    inferred_track: track === 'bat-signal' ? 'bat-signal' : complexity === 'lite' ? 'gotham-lite' : track,
    suggested_track: liteHint.suggest ? liteHint.track : null,
    suggested_track_reasons: liteHint.reasons,
    yaml_parser: hasYamlParser(),
    feature_loop_gate: featureLoopGateMandatory(config, phase) ? 'mandatory' : 'soft',
    next: gate.verdict === 'FAIL' ? 'fix gate' : next,
    gate_verdict: gate.verdict,
    gate_verdict_authoritative:
      !['feature_loop', 'design_system'].includes(phase) && gate.verdict !== 'CONCERNS',
    gate_verify_required: ['feature_loop', 'design_system'].includes(phase),
    gate_issues: gate.items.slice(0, 5),
    parallel_opportunity: parallel,
    robin_payloads: robinPayloads,
    robin_auto_dispatch: autoRobin && !!parallel,
    wave_opportunity: waveOpportunity,
    wave_required: !!waveRequired,
    wave_payloads: wavePayloads,
    wave_auto_dispatch: waveAutoDispatch,
    rework,
    demo_rejections: rejectionState,
    docs_reconciliation: docsReconciliation,
    bruce_action: bruceAction,
    bruce_next_action: deriveBruceNextAction(bruceAction, {
      failure_layer: failureLayer,
      gate_issue: gate.items[0],
      track_redirect: trackRedirect,
    }),
    track_redirect: trackRedirect,
    workflow_track_stale: workflowTrackStale,
    patrol_executor_missing: patrolExecutorMissing(config),
    requirements_review: {
      sufficient: reqSufficient,
      supplied_doc: readSuppliedRequirementsDoc()?.name ?? null,
      assessment: readSuppliedRequirementsDoc()
        ? assessRequirementsCoverage(readSuppliedRequirementsDoc().text)
        : null,
    },
    feature_list_mandatory: true,
    auto_proceed: autoProceed,
    fresh_patrol: freshPatrol,
    new_chat_required: newChatRequired,
    fresh_chat_prompt:
      newChatRequired || recommendFreshChat ? buildFreshChatPrompt({ phase, feature, sub_step: subStep, next: gate.verdict === 'FAIL' ? 'fix gate' : next, bruce_action: bruceAction }) : null,
    fox_tasks: ['orient'],
    ram_profile: inspectRamSafeConfig(rawConfig),
    config,
    laptop_mode: configFlag(rawConfig, 'laptop_mode', true),
    laptop_mode_active: configFlag(rawConfig, 'laptop_mode', true) && laptopModeScaffoldPhase(phase, text, feature, subStep),
    max_parallel_tasks: maxParallelTasks(config),
    sequential_dispatch: sequentialDispatchRequired(config),
    // dual Task reviewers (bugbot+security) only when fan-out allowed
    adversarial_review: sequentialDispatchRequired(config) ? 'inline' : 'dual_task',
    status_mtime: existsSync(statusPath) ? statSync(statusPath).mtimeMs : null,
    session_sub_step_count: session.sub_step_count ?? 0,
    recommend_fresh_chat: recommendFreshChat,
    superpowers_strict: superpowersStrict,
    superpowers_bundle: configFlag(config, 'superpowers_bundle', false),
    superpowers_skills: superSkills,
    superpowers_missing: superpowersMissing,
    context_budget: contextBudget,
    stack_preset: stackPreset?.preset ?? null,
    headless_patrol: configFlag(config, 'headless_patrol', false),
    change_folder: changeFolder,
    fox_lock: foxLock,
    receipt_valid: receiptValid.ok,
    lean_manifest: 'gothamFiles/.gate/alfred-lean.md',
    foundation_skip: foundationSkip,
    auto_track_applied: track === 'gotham-lite' && liteHint.suggest,
    loop_mode: config.loop_mode ?? 'bat-loop',
    context_quality: contextQuality,
    context_bytes: contextSignal.bytes,
    context_tokens: contextSignal.tokens,
    context_signal: contextSignal.signal,
    context_warn_at: contextSignal.warn_at,
    context_rotate_at: contextSignal.rotate_at,
    auto_commit: configFlag(config, 'auto_commit', true),
    stuck: stuckResult.stuck,
    stuck_causes: stuckResult.causes ?? [],
    failure_layer:
      stuckResult.stuck || gate.verdict === 'FAIL' || bruceAction === 'block' ? failureLayer : null,
    open_questions_count: openQuestions.length,
    blocking_open_questions_count: blockingOpenQuestions.length,
    workflow_profile: workflowChecklist.profile,
    workflow_phase_chain: workflowChecklist.phase_chain,
    workflow_checklist: workflowChecklist.items,
    workflow_pending_required: workflowChecklist.pending_required,
    workflow_track_version: sessionFlow.version,
    project_workflow_status: sessionFlow.project.status,
    project_workflow_progress: sessionFlow.project.progress_percent,
    workflow_current: sessionFlow.current,
    workflow_active: sessionFlow.active,
    workflow_next: sessionFlow.next,
    workflow_up_next: sessionFlow.up_next,
    workflow_gaps: sessionFlow.gaps,
    workflow_blockers: sessionFlow.blockers,
    session_flow_path: sessionFlow.path,
    skill_procurement_plan: skillPlan.layers,
    skill_procurement_preset: skillPlan.preset,
    skill_procurement_plan_path: skillPlan.path,
    skill_procurement_express: skillProcurementExpressEligible(text, config),
    environment_procurement_ready: environmentPlan.ready,
    environment_procurement_plan: environmentPlan.items,
    environment_procurement_plan_path: environmentPlan.path,
    environment_mcp_detected: environmentPlan.mcp_detected,
    environment_plugins_detected: environmentPlan.plugins_detected ?? {},
    installed_cursor_plugins: environmentPlan.installed_cursor_plugins ?? [],
    cursor_agents: cursorAgentsList,
    cursor_commands: cursorCommandsList,
    cursor_surfaces_missing: cursorSurfacesMissing,
    cursor_surfaces_install_hint: cursorSurfacesMissing
      ? 'Run node .cursor/skills/alfred/install.mjs --install — installs Robin agents + optional slash commands'
      : null,
    environment_manifest_status: yamlNestedVal(text, 'environment_manifest', 'status') ?? 'pending',
    estate_source_files: estateFilesOrient,
    estate_size_bucket: estateSizeBucket(estateFilesOrient),
    codebase_memory: {
      ...cbmStateOrient,
      offer: cbmOfferOrient,
      query_first: cbmStateOrient.query_first,
      strict: cbmStateOrient.strict,
      docs_url: CBM_DOCS_URL,
    },
    lean_compact: configFlag(config, 'lean_compact', true),
    context_profile: ctxResolved.profile,
    context_profile_source: ctxResolved.source,
    scaffolding_level: scaffoldingLevelForProfile(ctxResolved.profile),
    instruction_hint: instructionHintForProfile(ctxResolved.profile),
    suggested_model_tier: suggestedModelTierForProfile(ctxResolved.profile),
    context_audit_due: contextAuditDue(),
    plan_check_required: configFlag(config, 'plan_check_required', true),
    impeccable_required: impeccableRequired(config, text),
    plan_check: planCheck,
    kickoff_research: kickoffResearch
      ? { path: kickoffResearch.path, lanes: kickoffResearch.payloads.map((p) => p.lane) }
      : null,
    kickoff_research_payloads: kickoffResearch?.payloads ?? null,
    skip_observability: !needsObservabilityStep(text, config),
    schedule: scheduleState,
    milestones: parseMilestones(text),
    schedule_warnings: scheduleWarnings,
    graph_engineering: graphEnabled,
    graph_engineering_effective: graphEngineeringEffective,
    feature_topology: featureTopology,
    graph_topology_reasons: graphTopologyReasons.length ? graphTopologyReasons : null,
    graph_repair_required: graphRepairRequired,
    graph_repair_steps: graphRepairRequired ? graphRepairSteps(graphCheck) : null,
    graph_id: feature && feature !== 'null' ? feature : 'project',
    graph_run_id: graphEnabled ? ensureGraphRunId(feature) : null,
    org_graph_source: graphEnabled ? readOrgGraph().source : null,
    graph_health: graphCheck?.loops ?? null,
    graph_node_telemetry: summarizeGraphNodeTelemetry(feature),
    // Only expose pre_demo gate near demo — mid-loop health must not freeze auto_proceed.
    graph_pre_demo:
      graphPreDemo && graphCheck
        ? {
            verdict: graphCheck.verdict,
            pre_demo_ready: graphCheck.pre_demo_ready,
            feature: graphCheck.feature ?? feature,
          }
        : null,
    cookbook_requested: cookbookSteering.requested,
    cookbook_part: cookbookSteering.requested ? cookbookSteering.part : null,
    cookbook_load: cookbookSteering.requested ? buildCookbookTaggedLoad(cookbookSteering.part) : null,
  };
  orientPayload.context_fingerprint = computeContextFingerprint(orientPayload);
  orientPayload.patrol_state = patrolStateRel();
  writePatrolState(status, orientPayload);
  return orientPayload;
}

// --- Fox preToolUse lock (Cursor hooks import from scripts/alfred-lib.mjs) ---

const FOX_PLANNING_PHASES = new Set(['discovery', 'prd', 'architecture', 'design_system']);
const FOX_PRODUCT_IMPL_STEPS = new Set(['3', '3.5', '4', '4.5', '5']);
const FOX_F1_IMPL_STEPS = new Set(['3', '3.5', '4']);

const FOX_SCAFFOLD_SHELL_PATTERNS = [
  /\bnpm\s+create\b/i,
  /\bnpx\s+create-/i,
  /\byarn\s+create\b/i,
  /\bpnpm\s+create\b/i,
  /\balfred-scaffold\.mjs\b/i,
  /\bmkdir\b[^\n|&]*(apps|packages|src)\b/i,
  /\bNew-Item\b[^\n|&]*(apps|packages|src)\b/i,
  /\becho\b[^\n|&]*>\s*[^\s]*(src|apps|packages)\//i,
  /\btouch\b[^\n]*(src|apps|packages)\//i,
];

export function isGothamArtifactPath(filePath) {
  const norm = String(filePath ?? '').replace(/\\/g, '/').replace(/^\.\//, '');
  return norm.startsWith('gothamFiles/') || norm === 'project-status.yml' || norm === 'alfred.toml';
}

/**
 * Alfred *making* workspace only — consumer leftovers of alfred-build-bundle.mjs must not
 * disable Fox Lock or keep the portable alfred/ satchel.
 */
export function isAlfredMakerRepo(projectRoot = root) {
  return (
    existsSync(join(projectRoot, 'scripts/alfred-build-bundle.mjs')) &&
    existsSync(join(projectRoot, 'skills/.cursor/skills/alfred/SKILL.md'))
  );
}

const ALFRED_DEPLOY_PREFIXES = [
  '.cursor/skills/alfred/',
  '.cursor/skills/impeccable/',
  '.cursor/skills/production-readiness/',
  '.cursor/hooks/',
  '.cursor/rules/',
  '.cursor/agents/',
  '.cursor/commands/',
  '.agents/skills/caveman/',
  'alfred/',
];

/** Deployed Alfred paths — deny agent edits in consumer projects (default protect_alfred_infra = true). */
export function isAlfredInfrastructurePath(filePath, config = readAlfredConfig()) {
  if (!configFlag(config, 'protect_alfred_infra', true)) return false;
  const norm = String(filePath ?? '').replace(/\\/g, '/').replace(/^\.\//, '');
  if (!norm) return false;

  if (isAlfredMakerRepo()) {
    if (/^(skills|hooks|rules)\//.test(norm)) return false;
    if (/^scripts\/alfred-/.test(norm) || norm === 'scripts/package.json') return false;
  } else if (/^scripts\/alfred-/.test(norm)) {
    return true;
  }

  if (norm === 'scripts/package.json' && existsSync(join(root, 'scripts/alfred-fox.mjs'))) return true;
  if (norm === '.cursor/hooks.json') return true;
  for (const prefix of ALFRED_DEPLOY_PREFIXES) {
    if (norm.startsWith(prefix) || norm === prefix.slice(0, -1)) return true;
  }
  return false;
}

const FOX_INFRA_DENY_REASON =
  'Fox Lock — Alfred infrastructure is read-only. Edit alfred.toml (ceremony knobs), project-status.yml, or gothamFiles/ — never skills/hooks/scripts/alfred-*. Gate FAIL ×3 → STUCK for Bruce; do not patch Fox.';

/** Shell that mutates deployed Alfred paths (run `node scripts/alfred-*.mjs` remains allowed). */
export function foxCommandMutatesAlfredInfra(command, config = readAlfredConfig()) {
  if (!configFlag(config, 'protect_alfred_infra', true)) return false;
  const cmd = String(command ?? '');
  if (!cmd.trim()) return false;

  const infraPath =
    String.raw`(?:\.\/)?(?:\.cursor\/(?:skills\/(?:alfred|impeccable|production-readiness)|hooks(?:\.json)?|rules|agents|commands)|\.agents\/skills\/caveman|scripts\/alfred-[^\s"'|]+|scripts\/package\.json|alfred\/)`;

  // Maker: allow mutating source trees (skills|hooks|rules|scripts/alfred-*), still block deployed .cursor copies.
  if (isAlfredMakerRepo()) {
    const deployedOnly =
      /(?:\.\/)?(?:\.cursor\/(?:skills\/(?:alfred|impeccable|production-readiness)|hooks(?:\.json)?|rules|agents|commands)|\.agents\/skills\/caveman|alfred\/)/i;
    if (!deployedOnly.test(cmd)) return false;
  } else if (!new RegExp(infraPath, 'i').test(cmd)) {
    return false;
  }

  // Pure Fox/Bat-computer invocations are not mutations.
  if (/^\s*(?:node|yarn|npm|npx|pnpm)\s+[^\n]*scripts\/alfred-[a-z0-9.-]+\.mjs\b/i.test(cmd) && !/[>]{1,2}/.test(cmd)) {
    return false;
  }

  const mutates =
    new RegExp(
      String.raw`(?:>>?|\|\s*tee\b|Out-File\b|Set-Content\b|Add-Content\b|New-Item\b|echo\b|printf\b|cat\b)`,
      'i'
    ).test(cmd) ||
    /\b(?:rm|del|erase|mv|move|cp|copy|ren|rename|sed|perl)\b/i.test(cmd) ||
    /\b(?:writeFileSync|writeFile|outputFileSync)\b/i.test(cmd);

  if (!mutates) return false;

  // Confirm a protected path appears near a mutation (avoid blocking unrelated rm + separate alfred-fox run).
  return new RegExp(infraPath, 'i').test(cmd);
}

export function isTestArtifactPath(filePath) {
  const norm = String(filePath ?? '').replace(/\\/g, '/');
  if (/\.(test|spec)\.(ts|tsx|js|jsx|py|go|rs)$/i.test(norm)) return true;
  return /^(tests|test|__tests__|e2e|spec)\//.test(norm);
}

export function isFoundationScaffoldPath(filePath) {
  if (!filePath) return false;
  const norm = String(filePath).replace(/\\/g, '/');
  if (norm === 'package.json' || norm.endsWith('/package.json')) return true;
  if (/^(apps|packages)\/[^/]+\/package\.json$/.test(norm)) return true;
  if (/^(pnpm-workspace\.yaml|turbo\.json|nx\.json|lerna\.json)$/.test(norm)) return true;
  if (/^(apps|packages)\/[^/]+\/?$/.test(norm)) return true;
  return false;
}

export function isProductSourcePath(filePath) {
  if (!filePath) return false;
  const norm = String(filePath).replace(/\\/g, '/');
  if (isFoundationScaffoldPath(norm)) return true;
  if (/^(src|lib|server|api|cmd|internal)\//.test(norm)) return true;
  return /\.(java|ts|tsx|js|jsx|py|go|rs|vue|svelte)$/.test(norm);
}

export function listFeatureIds(statusText) {
  const fromYaml = parseFeatures(statusText).map((f) => f.id);
  if (fromYaml.length) return fromYaml;
  const fl = join(root, 'gothamFiles/docs/FEATURE_LIST.md');
  if (!existsSync(fl)) return [];
  const text = readFileSync(fl, 'utf8');
  const ids = [...text.matchAll(/\b(F\d+)\b/g)].map((m) => m[1]);
  return [...new Set(ids)].sort((a, b) => parseInt(a.slice(1), 10) - parseInt(b.slice(1), 10));
}

/** Profile/tier-aware architecture doc set (lite merges; standard requires full set). */
export function requiredArchitectureDocNames(statusText) {
  const deliveryTier = inferDeliveryTier({
    statusText,
    featureCount: parseFeatures(statusText).length,
  });
  if (deliveryTier === 'micro') {
    return ['ARCHITECTURE.md', 'DX_SETUP.md'];
  }
  const { ceremony_tier: tier } = readTeamState(statusText);
  const constraints = readGothamDoc('CONSTRAINTS.md') ?? '';
  const nfr = readGothamDoc('NFR.md') ?? '';
  const hasDb = !/\*\*N\/A for this repo\*\*|no database|Data Storage:\s*\n-\s*\*\*N\/A/i.test(constraints);
  const hasNumericNfr = /\bp95\b|\bLCP\b|uptime\s*[%>\d]/i.test(nfr);
  const hasCi =
    existsSync(join(root, '.github/workflows')) || /\bCI\b|\.github\/workflows/i.test(constraints);

  if (tier === 'lite') {
    const docs = ['ARCHITECTURE.md', 'DX_SETUP.md', 'SECURITY.md', 'TEST_STRATEGY.md'];
    if (hasDb) docs.push('DATABASE.md');
    if (hasCi) docs.push('CICD.md');
    if (hasNumericNfr) docs.push('OBSERVABILITY.md');
    return docs;
  }

  const docs = [
    'ARCHITECTURE.md',
    'DATABASE.md',
    'DX_SETUP.md',
    'CICD.md',
    'OBSERVABILITY.md',
    'SECURITY.md',
    'TEST_STRATEGY.md',
  ];
  return docs;
}

export function architectureDocsComplete(statusText) {
  for (const doc of requiredArchitectureDocNames(statusText)) {
    const path = join(root, 'gothamFiles/docs', doc);
    if (!existsSync(path) || readFileSync(path, 'utf8').trim().length < 40) return false;
  }
  return true;
}

/** Disk evidence gaps for PRD + architecture — used by clarify, doctor, and done-phase audit. */
export function scanSdlcEvidenceGaps(statusText) {
  const gaps = [];
  const features = parseFeatures(statusText);
  const phase = yamlVal(statusText, 'current_phase') ?? 'discovery';
  const archClaimed =
    phaseIsDone(statusText, 'architecture') ||
    phaseIsDone(statusText, 'feature_loop') ||
    phase === 'done' ||
    phase === 'post_ship';

  if (features.length > 0 && !allFeaturesHavePrd(statusText)) {
    const missing = features.filter((f) => !findPrdPath(f.id)).map((f) => f.id);
    gaps.push(
      `PRD file missing for ${missing.join(', ')} — write gothamFiles/docs/features/F*.md before claiming prd done`
    );
  }

  if (archClaimed) {
    for (const doc of requiredArchitectureDocNames(statusText)) {
      const path = join(root, 'gothamFiles/docs', doc);
      const text = existsSync(path) ? readFileSync(path, 'utf8').trim() : '';
      if (text.length < 40) gaps.push(`${doc} missing or thin — architecture evidence required on disk`);
    }
    const cave = phaseField(statusText, 'architecture', 'cave_inspection');
    if (phaseIsDone(statusText, 'architecture') && cave !== 'pass') {
      gaps.push(`architecture.cave_inspection must be pass (current: ${cave ?? 'pending'})`);
    }
    const archReview = phaseField(statusText, 'architecture', 'arch_review');
    if (archReview === 'pass' && !archReviewArtifactPass()) {
      gaps.push('architecture.arch_review pass requires gothamFiles/docs/ARCH-REVIEW.md on disk');
    }
  }

  return gaps;
}

export function allFeaturesHavePrd(statusText) {
  const ids = listFeatureIds(statusText);
  if (!ids.length) return false;
  return ids.every((id) => findPrdPath(id));
}

/** PRD + full pre-build chain before any product/test/scaffold edits. */
export function preBuildPlanningComplete(statusText) {
  const items = [];
  pushPreBuildPhaseGates('feature_loop', statusText, items);
  if (!phaseIsDone(statusText, 'prd')) {
    push(items, 'fail', 'phases.prd.status must be done — write PRDs for all features before any code');
  }
  if (!allFeaturesHavePrd(statusText)) {
    push(
      items,
      'fail',
      'PRD file required per feature (gothamFiles/docs/features/F*.md) before any code or tests'
    );
  }
  const fails = items.filter((i) => i.level === 'fail');
  return { ok: fails.length === 0, errors: fails.map((i) => i.message) };
}

function parseHookToolArgs(rawArgs) {
  if (rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)) return rawArgs;
  if (typeof rawArgs === 'string' && rawArgs.trim()) {
    try {
      const parsed = JSON.parse(rawArgs);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

const APPLY_PATCH_MARKER = /\*\*\* (?:Begin Patch|Add File:|Update File:|Delete File:)/;

function parseApplyPatchPaths(command) {
  if (typeof command !== 'string' || !APPLY_PATCH_MARKER.test(command)) return [];
  const paths = [];
  for (const line of command.split(/\r?\n/)) {
    const match = line.match(/^\*\*\* (?:Update|Add) File: (.+)$/);
    if (match?.[1]) paths.push(match[1].trim());
  }
  return paths;
}

/** Normalize Cursor / Copilot preToolUse payloads to a stable Fox Lock shape. */
export function normalizeCursorPreToolEvent(raw, cwd = root) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const projectCwd =
    raw.cwd ||
    (Array.isArray(raw.workspace_roots) && raw.workspace_roots[0]) ||
    process.env.CURSOR_PROJECT_DIR ||
    cwd;

  const toolName = String(raw.tool_name ?? raw.toolName ?? raw.tool ?? raw.name ?? '').trim();

  let toolInput = {};
  const rawInput = raw.tool_input ?? raw.input ?? raw.arguments ?? raw.toolArgs;
  if (rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput)) {
    toolInput = { ...rawInput };
  } else if (typeof rawInput === 'string') {
    toolInput = parseHookToolArgs(rawInput);
  }

  if (typeof raw.toolArgs === 'string') {
    const args = parseHookToolArgs(raw.toolArgs);
    if (args.path || args.file_path) Object.assign(toolInput, args);
    else if (APPLY_PATCH_MARKER.test(raw.toolArgs) && !toolInput.command) {
      toolInput.command = raw.toolArgs;
    }
  }

  const filePath =
    toolInput.file_path ||
    toolInput.path ||
    toolInput.target_notebook ||
    toolInput.target_file ||
    raw.file_path;

  if (filePath) {
    const norm = String(filePath).replace(/\\/g, '/');
    toolInput.path = norm;
    if (!toolInput.file_path) toolInput.file_path = norm;
  }

  const patchCommand =
    toolInput.command ||
    (typeof raw.toolArgs === 'string' && APPLY_PATCH_MARKER.test(raw.toolArgs) ? raw.toolArgs : '');

  if (/apply_patch/i.test(toolName) || APPLY_PATCH_MARKER.test(patchCommand)) {
    const paths = parseApplyPatchPaths(patchCommand);
    if (paths[0]) {
      const norm = paths[0].replace(/\\/g, '/');
      toolInput.path = norm;
      toolInput.file_path = norm;
    }
  }

  const command = String(toolInput.command ?? toolInput.cmd ?? toolInput.script ?? raw.command ?? '');

  return {
    tool_name: toolName,
    tool_input: toolInput,
    cwd: projectCwd,
    session_id: raw.session_id ?? raw.sessionId ?? raw.conversation_id ?? 'unknown',
    path: toolInput.path ?? toolInput.file_path ?? '',
    command,
    pattern: String(toolInput.pattern ?? toolInput.glob_pattern ?? toolInput.query ?? ''),
  };
}

export function isBenchmarkSmokeProject(projectRoot = root) {
  return (
    existsSync(join(projectRoot, 'PROMPT-RUN.md')) && existsSync(join(projectRoot, 'BRIEF.md'))
  );
}

function foxFastPathBypass(status) {
  if (isBenchmarkSmokeProject()) return true;
  if (!status) return false;
  if (status.track === 'bat-signal' || status.track === 'nano') return true;
  const pf = join(root, 'gothamFiles/.gate/preflight.json');
  if (!existsSync(pf)) return false;
  try {
    const p = JSON.parse(readFileSync(pf, 'utf8'));
    return p.activation === 'nano';
  } catch {
    return false;
  }
}

function foxSubStepAllowsProductEdit(feature, nextStep) {
  const step = String(nextStep);
  if (feature === 'F1') return FOX_F1_IMPL_STEPS.has(step);
  return FOX_PRODUCT_IMPL_STEPS.has(step);
}

function foxSubStepAllowsTestEdit(nextStep) {
  return nextStep === '2' || nextStep === '2.5';
}

function foxArtifactGateForSubStep(fid, nextStep, statusText) {
  if (!findPrdPath(fid)) {
    return 'PRD missing — complete gothamFiles/docs/features PRD before code';
  }
  const step = String(nextStep);
  if (['2', '2.5', '3', '3.5', '4'].includes(step) && !openapiPath(fid)) {
    return 'OpenAPI contract (sub-step 1) required before tests or implementation';
  }
  if (['3', '3.5', '4'].includes(step) && !yamlBoolInFeature(statusText, fid, 'tests')) {
    return 'Tests sub-step (2) must be marked complete before backend/frontend code';
  }
  return null;
}

function foxIsScaffoldShellCommand(command) {
  const cmd = String(command ?? '');
  if (!cmd.trim()) return false;
  return FOX_SCAFFOLD_SHELL_PATTERNS.some((re) => re.test(cmd));
}

/** Shell preToolUse — block scaffold commands until PRD + planning complete. */
export function evaluateFoxShellLock(command, status) {
  if (!foxIsScaffoldShellCommand(command)) return { permission: 'allow' };
  if (status && foxFastPathBypass(status)) return { permission: 'allow' };

  if (!status) {
    return {
      permission: 'deny',
      reason: 'Fox Lock — scaffold shell blocked until Alfred ready and PRD phase complete.',
    };
  }

  const preBuild = preBuildPlanningComplete(status.text);
  if (FOX_PLANNING_PHASES.has(status.phase) || !preBuild.ok) {
    const hint = preBuild.errors[0] ?? `finish PRD first (currently ${status.phase})`;
    return { permission: 'deny', reason: `Fox Lock — scaffold command blocked — ${hint}` };
  }

  if (/\balfred-scaffold\.mjs\b.*\b--force\b/i.test(String(command))) {
    return {
      permission: 'deny',
      reason: 'Fox Lock — alfred-scaffold --force is emergency-only (run manually, not via agent shell).',
    };
  }

  if (status.phase === 'feature_loop') {
    const feature = status.feature;
    if (feature !== 'F1') {
      return { permission: 'deny', reason: 'Fox Lock — scaffold shell commands are F1 foundation only.' };
    }
    const { step, label } = nextFeatureSubStep(status.text, 'F1');
    if (!FOX_F1_IMPL_STEPS.has(String(step))) {
      return {
        permission: 'deny',
        reason: `Fox Lock — F1 scaffold shell at sub-step 3+ only (next: ${label}).`,
      };
    }
  }

  return { permission: 'allow' };
}

/** CBM strict — block broad structural Grep/Glob when codebase_memory.ready. */
export function evaluateCbmExplorationLock({ tool, path: filePath, pattern, command }) {
  const config = readAlfredConfig();
  const state = detectCbmState(root, config);
  if (!state.ready || !state.strict || state.skipped) return { permission: 'allow' };

  const toolName = String(tool ?? '').toLowerCase();
  const isGrep = /grep|glob|search|ripgrep|rg\b/.test(toolName);
  if (!isGrep) return { permission: 'allow' };

  const scope = String(filePath ?? pattern ?? command ?? '')
    .replace(/\\/g, '/')
    .replace(/^\.\//, '');
  if (!scope || scope === '.' || scope === '**' || scope === '**/*') {
    return {
      permission: 'deny',
      reason:
        'CBM strict — use codebase-memory MCP (search_graph, trace_path, get_architecture) before repo-wide grep.',
    };
  }
  if (isGothamArtifactPath(scope)) return { permission: 'allow' };
  if (/^(gothamFiles|\.cursor\/rules|\.cursor\/skills|\.cursor\/hooks)/.test(scope)) {
    return { permission: 'allow' };
  }
  if (/\.(md|yml|yaml|toml|json|mdc)$/.test(scope) && !/^(src|apps|packages|lib|server|api)\//.test(scope)) {
    return { permission: 'allow' };
  }
  if (/^(src|apps|packages|lib|server|api|cmd|internal)(\/|$)/.test(scope)) {
    return {
      permission: 'deny',
      reason:
        'CBM strict — use codebase-memory MCP before grep on source trees. gothamFiles/ and @-paths exempt.',
    };
  }
  return { permission: 'allow' };
}

/** Write/StrReplace preToolUse — PRD required; sub-step from nextFeatureSubStep (not yaml lies). */
export function evaluateFoxPreToolLock({ tool, path: filePath, command, pattern }) {
  const cbm = evaluateCbmExplorationLock({ tool, path: filePath, pattern, command });
  if (cbm.permission === 'deny') return cbm;

  const toolName = String(tool ?? '');
  const isShell = /shell|terminal|run_terminal|bash|powershell/i.test(toolName);
  const isEdit =
    /write|strreplace|searchreplace|editnotebook|\bedit\b|multiedit|apply_patch|applypatch/i.test(toolName);
  if (!isShell && !isEdit) return { permission: 'allow' };

  // Infra deny is absolute — before bat-signal/nano/benchmark fast-path bypass.
  if (isShell && foxCommandMutatesAlfredInfra(command)) {
    return { permission: 'deny', reason: FOX_INFRA_DENY_REASON };
  }

  const path = String(filePath ?? '').replace(/\\/g, '/');
  if (isEdit && path && isAlfredInfrastructurePath(path)) {
    return { permission: 'deny', reason: FOX_INFRA_DENY_REASON };
  }

  if (isEdit && isProtectedApprovalPath(path)) {
    return {
      permission: 'deny',
      reason:
        'Fox Lock — approval stamps are Fox-only. After Bruce says I approve / client accepted / bug fixed, run node scripts/alfred-fox.mjs --demo-approve|--client-accept|--fix-approve.',
    };
  }
  if (isShell && foxCommandMutatesApprovals(command)) {
    return {
      permission: 'deny',
      reason:
        'Fox Lock — do not write gothamFiles/.approvals from the shell. Use node scripts/alfred-fox.mjs --demo-approve|--client-accept|--fix-approve.',
    };
  }

  const status = readStatus();
  const engagementEarly = status ? detectEngagementMode(status.text) : null;
  // Prototype never fast-path bypasses — disposable path lock must hold.
  if (status && engagementEarly !== 'prototype' && foxFastPathBypass(status)) {
    return { permission: 'allow' };
  }

  if (isShell) return evaluateFoxShellLock(command, status);

  if (!path) return { permission: 'allow' };

  if (isGothamArtifactPath(path)) return { permission: 'allow' };

  const product = isProductSourcePath(path) || isFoundationScaffoldPath(path);
  const test = isTestArtifactPath(path);
  if (!product && !test) return { permission: 'allow' };

  if (!status) {
    return {
      permission: 'deny',
      reason: 'Fox Lock — no project-status.yml. Say Alfred ready — complete PRD before code.',
    };
  }

  const { phase, feature, text } = status;
  const engagement = engagementEarly ?? detectEngagementMode(text);

  // Prototype: product/main paths locked until promote — disposable path only.
  if (engagement === 'prototype' && (product || test)) {
    const promoted =
      yamlNestedVal(text, 'project', 'prototype_promoted') === 'true' ||
      yamlNestedVal(text, 'project', 'engagement_mode') === 'greenfield';
    if (!promoted) {
      const disposableRaw =
        yamlNestedVal(text, 'project', 'prototype_path') || 'prototypes/';
      const disposable = disposableRaw.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/?$/, '/');
      const underDisposable = path === disposable.slice(0, -1) || path.startsWith(disposable);
      if (!underDisposable) {
        return {
          permission: 'deny',
          reason:
            `Fox Lock — prototype engagement: edit only under ${disposable} (or set project.prototype_path). ` +
            'Say *promote* before product paths.',
        };
      }
      return { permission: 'allow' };
    }
  }

  if (FOX_PLANNING_PHASES.has(phase)) {
    return {
      permission: 'deny',
      reason: `Fox Lock — PRD and architecture must finish before code (phase: ${phase}). gothamFiles/docs/ only.`,
    };
  }

  const preBuild = preBuildPlanningComplete(text);
  if (phase !== 'feature_loop' || !preBuild.ok) {
    const hint = preBuild.errors[0] ?? 'complete discovery → PRD → architecture → cave PASS';
    return { permission: 'deny', reason: `Fox Lock — ${hint}` };
  }

  if (!feature || feature === 'null') {
    return {
      permission: 'deny',
      reason: 'Fox Lock — set current_feature in project-status.yml before code edits.',
    };
  }

  const docsReconciliation = readDocsReconciliationState(feature);
  if (docsReconciliation?.required && !docsReconciliation.reconciled) {
    return {
      permission: 'deny',
      reason:
        `Fox Lock — ${feature} durable demo feedback must be reconciled in PRD/design tokens/ADR/NFR before code. ` +
        'Documentation edits under gothamFiles/ remain allowed.',
    };
  }

  const { step: nextStep, label } = nextFeatureSubStep(text, feature);

  if (test) {
    if (!foxSubStepAllowsTestEdit(nextStep)) {
      return {
        permission: 'deny',
        reason: `Fox Lock — ${feature} tests at sub-step 2 only (next: ${label}). PRD and OpenAPI first.`,
      };
    }
    const art = foxArtifactGateForSubStep(feature, nextStep, text);
    if (art) return { permission: 'deny', reason: `Fox Lock — ${art}` };
    return { permission: 'allow' };
  }

  if (feature !== 'F1' && isFoundationScaffoldPath(path)) {
    return { permission: 'deny', reason: `Fox Lock — monorepo scaffold is F1 only (current: ${feature}).` };
  }

  if (!foxSubStepAllowsProductEdit(feature, nextStep)) {
    return {
      permission: 'deny',
      reason: `Fox Lock — ${feature} product code at sub-steps 3–4 only (next: ${label}). PRD → OpenAPI → tests first.`,
    };
  }

  const art = foxArtifactGateForSubStep(feature, nextStep, text);
  if (art) return { permission: 'deny', reason: `Fox Lock — ${art}` };

  return { permission: 'allow' };
}
