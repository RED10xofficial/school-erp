#!/usr/bin/env node
/**
 * Alfred portable core — yaml parse, package runners, content-quality gates, evidence freshness.
 * Import from alfred-lib.mjs or `@alfred/gate-core/core` after `yarn install` in scripts/.
 */
import { createRequire } from 'module';
import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import { join, dirname, relative } from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import { createHash } from 'crypto';

const here = dirname(fileURLToPath(import.meta.url));

function loadYamlParse() {
  try {
    const require = createRequire(join(here, 'package.json'));
    return require('yaml').parse;
  } catch {
    return null;
  }
}

const yamlParse = loadYamlParse();

export function hasYamlParser() {
  return yamlParse !== null;
}

function loadYamlStringify() {
  try {
    const require = createRequire(join(here, 'package.json'));
    return require('yaml').stringify;
  } catch {
    return null;
  }
}

/** Merge stub keys into existing — never overwrite Bruce values. */
export function deepMergeMissing(existing, stub) {
  if (stub === null || stub === undefined) return existing;
  if (Array.isArray(stub)) {
    if (!Array.isArray(existing)) return stub;
    if (existing.length === 0) return stub;
    return existing;
  }
  if (typeof stub !== 'object') {
    if (existing === undefined || existing === null || existing === '') return stub;
    return existing;
  }
  const base = existing && typeof existing === 'object' && !Array.isArray(existing) ? { ...existing } : {};
  for (const [key, stubVal] of Object.entries(stub)) {
    if (!(key in base) || base[key] === undefined || base[key] === null) {
      base[key] = stubVal;
      continue;
    }
    if (typeof stubVal === 'object' && stubVal !== null && !Array.isArray(stubVal)) {
      base[key] = deepMergeMissing(base[key], stubVal);
    } else if (Array.isArray(stubVal) && Array.isArray(base[key]) && base[key].length === 0) {
      base[key] = stubVal;
    }
  }
  return base;
}

/** Collect dot-paths that would be added by deepMergeMissing. */
export function collectMergedPaths(existing, stub, prefix = '') {
  const added = [];
  if (stub === null || stub === undefined || typeof stub !== 'object' || Array.isArray(stub)) return added;
  const base = existing && typeof existing === 'object' && !Array.isArray(existing) ? existing : {};
  for (const [key, stubVal] of Object.entries(stub)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (!(key in base) || base[key] === undefined || base[key] === null) {
      added.push(path);
      continue;
    }
    if (typeof stubVal === 'object' && stubVal !== null && !Array.isArray(stubVal)) {
      added.push(...collectMergedPaths(base[key], stubVal, path));
    } else if (Array.isArray(stubVal) && Array.isArray(base[key]) && base[key].length === 0) {
      added.push(path);
    }
  }
  return added;
}

/**
 * Upgrade migration — merge missing v3 project-status fields from stub.
 * Requires scripts/node_modules/yaml (gate-core deps).
 */
export function migrateProjectStatusText(existingText, stubText) {
  const yamlStringify = loadYamlStringify();
  if (!yamlParse || !yamlStringify) {
    return {
      ok: false,
      migrated: false,
      added: [],
      error: 'yaml package missing — run: node .cursor/skills/alfred/install.mjs --gate-deps-only',
    };
  }

  const existingParsed = parseProjectStatusDocument(existingText);
  const stubParsed = parseProjectStatusDocument(stubText);
  if (!existingParsed.ok) {
    return { ok: false, migrated: false, added: [], error: existingParsed.error };
  }
  if (!stubParsed.ok) {
    return { ok: false, migrated: false, added: [], error: stubParsed.error };
  }

  const added = collectMergedPaths(existingParsed.doc, stubParsed.doc);
  const merged = deepMergeMissing(existingParsed.doc, stubParsed.doc);
  const stubVersion = Number(stubParsed.doc?.version) || 3;
  if (stubVersion >= 3) {
    merged.version = Math.max(Number(merged.version) || 0, stubVersion);
  }

  const nextText = `${yamlStringify(merged, { lineWidth: 0 }).trimEnd()}\n`;
  const validation = validateProjectStatusStructure(merged);
  const migrated =
    added.length > 0 ||
    Number(existingParsed.doc?.version) !== Number(merged.version) ||
    nextText.trim() !== existingText.trim();

  return {
    ok: validation.ok,
    migrated,
    added,
    text: nextText,
    validation,
    error: validation.ok ? null : validation.issues.join('; '),
  };
}

export function parseProjectStatusDocument(text) {
  if (!yamlParse) return { ok: false, doc: null, error: 'yaml package missing — run yarn install in scripts/' };
  try {
    const doc = yamlParse(text);
    if (!doc || typeof doc !== 'object') {
      return { ok: false, doc: null, error: 'project-status.yml must parse to an object' };
    }
    return { ok: true, doc, error: null };
  } catch (e) {
    return { ok: false, doc: null, error: `YAML parse error: ${e.message}` };
  }
}

export function yamlScalarString(value) {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  return String(value).trim();
}

/** Prefer real YAML mapping (top-level, then phases.*) over regex. */
export function yamlDocTopVal(doc, key) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return null;
  const value = doc[key];
  if (value === undefined || value === null || typeof value === 'object') return null;
  return yamlScalarString(value);
}

export function yamlDocNestedVal(doc, section, key) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return null;
  const read = (obj) => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || obj[key] === undefined || obj[key] === null) {
      return null;
    }
    if (typeof obj[key] === 'object') return null;
    return yamlScalarString(obj[key]);
  };
  return read(doc[section]) ?? read(doc.phases?.[section]) ?? null;
}

export function yamlDocFeatureField(doc, fid, field) {
  if (!doc || !Array.isArray(doc.features)) return undefined;
  const feature = doc.features.find((item) => item && item.id === fid);
  if (!feature || typeof feature !== 'object') return undefined;
  return feature[field];
}

/** OpenAPI 3 paths from YAML or JSON — null means caller should use regex fallback. */
export function parseOpenApiPathsFromDocument(text) {
  if (!text || !String(text).trim()) return null;
  const raw = String(text);
  let doc = null;
  if (raw.trimStart().startsWith('{')) {
    try {
      doc = JSON.parse(raw);
    } catch {
      doc = null;
    }
  }
  if (!doc && yamlParse) {
    try {
      doc = yamlParse(raw);
    } catch {
      doc = null;
    }
  }
  if (!doc || typeof doc !== 'object' || !doc.paths || typeof doc.paths !== 'object' || Array.isArray(doc.paths)) {
    return null;
  }
  return Object.keys(doc.paths).filter((key) => typeof key === 'string' && key.startsWith('/'));
}

/** Line-oriented alfred.toml — supports quoted strings and JSON-ish arrays. */
export function parseAlfredTomlText(text) {
  const merged = {};
  for (const raw of String(text ?? '').split('\n')) {
    const line = raw.replace(/(?:^|\s)#.*$/, '').trim();
    if (!line || line.startsWith('[')) continue;
    const match = line.match(/^([a-z_][a-z0-9_]*)\s*=\s*(.*)$/i);
    if (!match) continue;
    const key = match[1];
    const val = match[2].trim();
    if (val.startsWith('[')) {
      const inner = val.replace(/^\[/, '').replace(/\]\s*$/, '');
      const parts = [...inner.matchAll(/"([^"]*)"|'([^']*)'|([^,\s]+)/g)]
        .map((item) => item[1] ?? item[2] ?? item[3])
        .filter((item) => item && item !== '[' && item !== ']');
      merged[key] = parts.join(',');
      continue;
    }
    if (
      (val.startsWith('"') && val.endsWith('"') && val.length >= 2) ||
      (val.startsWith("'") && val.endsWith("'") && val.length >= 2)
    ) {
      merged[key] = val.slice(1, -1);
      continue;
    }
    merged[key] = val;
  }
  return merged;
}

export function parseLicensePolicyList(raw, fallback = ['GPL-3.0', 'AGPL-3.0']) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  return String(raw)
    .split(',')
    .map((item) => item.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean);
}

export const SECRET_SCAN_PATTERNS = [
  /sk_live_[a-zA-Z0-9]+/,
  /sk_test_[a-zA-Z0-9]{20,}/,
  /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bghp_[a-zA-Z0-9]{36}\b/,
  /\bgithub_pat_[a-zA-Z0-9_]{20,}\b/,
  /\bglpat-[a-zA-Z0-9_-]{20,}\b/,
  /\bxox[baprs]-[a-zA-Z0-9-]{10,}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\bnpm_[a-zA-Z0-9]{36}\b/,
  /\bsk-proj-[a-zA-Z0-9_-]{20,}\b/,
];

const REQUIRED_STATUS_KEYS = ['current_phase'];

export function validateProjectStatusStructure(doc) {
  const issues = [];
  if (!doc || typeof doc !== 'object') {
    return { ok: false, issues: ['project-status.yml is not a valid object'] };
  }
  for (const key of REQUIRED_STATUS_KEYS) {
    if (doc[key] === undefined || doc[key] === null || doc[key] === '') {
      issues.push(`missing required key: ${key}`);
    }
  }
  if (doc.features !== undefined && doc.features !== null && !Array.isArray(doc.features)) {
    issues.push('features must be an array');
  }
  if (Array.isArray(doc.features)) {
    for (const f of doc.features) {
      if (!f?.id) issues.push('each feature needs id');
    }
  }
  if (doc.phases !== undefined && (typeof doc.phases !== 'object' || Array.isArray(doc.phases))) {
    issues.push('phases must be a mapping');
  }
  const validSurfaces = new Set(['web', 'api', 'mobile', 'desktop', 'cli', 'library']);
  const deliverySurfaces = doc.project?.delivery_surfaces;
  if (deliverySurfaces !== undefined && deliverySurfaces !== null) {
    if (!Array.isArray(deliverySurfaces)) {
      issues.push('project.delivery_surfaces must be an array');
    } else {
      for (const s of deliverySurfaces) {
        if (typeof s !== 'string' || !validSurfaces.has(s)) {
          issues.push(`invalid delivery_surface: ${String(s)}`);
        }
      }
    }
  }
  const surfacePaths = doc.project?.surface_paths;
  if (surfacePaths !== undefined && surfacePaths !== null) {
    if (typeof surfacePaths !== 'object' || Array.isArray(surfacePaths)) {
      issues.push('project.surface_paths must be a mapping');
    } else {
      for (const [key, val] of Object.entries(surfacePaths)) {
        if (!validSurfaces.has(key)) issues.push(`invalid surface_paths key: ${key}`);
        if (typeof val !== 'string' || !val.trim()) issues.push(`surface_paths.${key} must be a non-empty string`);
      }
    }
  }
  return { ok: issues.length === 0, issues };
}

export function detectPackageManager(projectRoot) {
  if (existsSync(join(projectRoot, 'yarn.lock'))) return 'yarn';
  if (existsSync(join(projectRoot, 'pnpm-lock.yaml'))) return 'pnpm';
  if (existsSync(join(projectRoot, 'package-lock.json'))) return 'npm';
  if (existsSync(join(projectRoot, 'package.json'))) return 'npm';
  return null;
}

/** Same test suite, one worker — lower peak RAM, longer wall-clock. */
export function serialTestWorkerArgs(scriptName = 'test') {
  if (scriptName !== 'test') return [];
  return ['--maxWorkers=1'];
}

export function runPackageScript(projectRoot, scriptName, extraArgs = [], options = {}) {
  const pm = detectPackageManager(projectRoot);
  const timeout = options.timeout ?? 120000;
  if (!pm) {
    return { status: 1, stdout: '', stderr: 'no package manager detected', pm: null, cmd: null };
  }
  const scriptArgs = [...extraArgs];
  while (scriptArgs[0] === '--') scriptArgs.shift();
  const args =
    pm === 'yarn'
      ? ['run', scriptName, ...scriptArgs]
      : pm === 'pnpm'
        ? ['run', scriptName, ...scriptArgs]
        : ['run', scriptName, '--', ...scriptArgs];
  const executable = packageManagerExecutable(pm);
  if (!executable) {
    return { status: 1, stdout: '', stderr: `${pm} executable not found`, pm, cmd: null };
  }
  const r = spawnSync(executable.command, [...executable.prefixArgs, ...args], {
    cwd: projectRoot,
    encoding: 'utf8',
    timeout,
  });
  return { status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '', pm, cmd: `${pm} ${args.join(' ')}` };
}

export function runPackageManagerCommand(projectRoot, args, options = {}) {
  const pm = detectPackageManager(projectRoot);
  if (!pm) {
    return { status: 1, stdout: '', stderr: 'no package manager detected', pm: null, cmd: null };
  }
  const executable = packageManagerExecutable(pm);
  if (!executable) {
    return { status: 1, stdout: '', stderr: `${pm} executable not found`, pm, cmd: null };
  }
  const r = spawnSync(executable.command, [...executable.prefixArgs, ...args], {
    cwd: projectRoot,
    encoding: 'utf8',
    timeout: options.timeout ?? 120000,
  });
  return { status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '', pm, cmd: `${pm} ${args.join(' ')}` };
}

function packageManagerExecutable(pm) {
  if (process.platform !== 'win32') return { command: pm, prefixArgs: [] };

  for (const dir of String(process.env.PATH ?? '').split(';').filter(Boolean)) {
    const exe = join(dir, `${pm}.exe`);
    if (existsSync(exe)) return { command: exe, prefixArgs: [] };

    const shim = join(dir, `${pm}.cmd`);
    if (!existsSync(shim)) continue;
    try {
      const text = readFileSync(shim, 'utf8');
      const candidates = [
        ...text.matchAll(/%(?:~dp0|dp0%)[\\/]+([^"\r\n]+\.(?:cjs|mjs|js))/gi),
      ].map((match) => join(dir, match[1].replace(/[\\/]/g, process.platform === 'win32' ? '\\' : '/')));
      const cli = candidates.find(
        (candidate) =>
          existsSync(candidate) &&
          (candidate.toLowerCase().includes(`${pm}.`) ||
            candidate.toLowerCase().includes(`${pm}-cli.`) ||
            candidate.toLowerCase().includes(`corepack\\dist\\${pm}.`))
      );
      if (cli) return { command: process.execPath, prefixArgs: [cli] };
    } catch {
      // Try the next PATH entry.
    }
  }
  return null;
}

/** Polyglot verify — DX_SETUP.md ## Verify commands */
export function parseDxSetupVerifyCommands(projectRoot) {
  const p = join(projectRoot, 'gothamFiles/docs/DX_SETUP.md');
  if (!existsSync(p)) return null;
  const text = readFileSync(p, 'utf8');
  const section = text.split(/##\s*Verify commands/i)[1]?.split(/^##\s/m)[0] ?? '';
  if (!section.trim()) return null;
  const map = {};
  for (const line of section.split('\n')) {
    const bullet = line.match(/^\s*[-*]\s*(\w+)\s*:\s*(.+)$/);
    if (bullet) {
      map[bullet[1].trim()] = bullet[2].trim();
      continue;
    }
    const row = line.match(/^\s*\|\s*(\w+)\s*\|\s*`([^`]+)`\s*\|/);
    if (row) map[row[1].trim()] = row[2].trim();
  }
  return Object.keys(map).length ? map : null;
}

export function runVerifyCommand(projectRoot, command) {
  const r = spawnSync(command, {
    cwd: projectRoot,
    shell: true,
    encoding: 'utf8',
    timeout: 120000,
  });
  return { status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '', cmd: command };
}

const SOURCE_EXT = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.py',
  '.go',
  '.rs',
  '.css',
  '.scss',
  '.sass',
  '.vue',
  '.svelte',
  '.html',
  '.java',
  '.kt',
  '.kts',
  '.cs',
  '.c',
  '.cc',
  '.cpp',
  '.h',
  '.hpp',
  '.rb',
  '.php',
  '.swift',
  '.dart',
  '.ex',
  '.exs',
  '.scala',
  '.sh',
  '.ps1',
]);
const CONFIG_EXT = new Set(['.json', '.jsonc', '.yaml', '.yml', '.toml', '.xml', '.gradle', '.properties']);
const WALK_SKIP = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  'target',
  '.next',
  '.nuxt',
  '.svelte-kit',
  'coverage',
  '.cache',
  '.turbo',
  'tmp',
  'temp',
  'vendor',
  'generated',
  '.generated',
  'gothamFiles',
  '.cursor',
  'scripts',
]);
const FINGERPRINT_MAX_FILES = 2500;
const FINGERPRINT_MAX_BYTES = 48 * 1024 * 1024;

function fingerprintFile(projectRoot, path, state) {
  if (state.files >= FINGERPRINT_MAX_FILES) return;
  try {
    const st = statSync(path);
    const name = relative(projectRoot, path).replace(/\\/g, '/');
    state.hash.update(`file:${name}:${st.size}\0`);
    if (state.bytes + st.size <= FINGERPRINT_MAX_BYTES) {
      state.hash.update(readFileSync(path));
      state.bytes += st.size;
    } else {
      state.hash.update(`metadata:${st.mtimeMs}:${st.ctimeMs}`);
    }
    state.hash.update('\0');
    state.files += 1;
  } catch {
    /* unreadable files do not make fingerprinting fail */
  }
}

function walkForFingerprint(projectRoot, dir, state, depth = 0) {
  if (depth > 8 || state.files >= FINGERPRINT_MAX_FILES) return;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return;
  }
  for (const e of entries) {
    if (WALK_SKIP.has(e.name.toLowerCase())) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walkForFingerprint(projectRoot, p, state, depth + 1);
    else if (e.isFile() && SOURCE_EXT.has(e.name.slice(e.name.lastIndexOf('.')).toLowerCase())) {
      fingerprintFile(projectRoot, p, state);
    }
    if (state.files >= FINGERPRINT_MAX_FILES) return;
  }
}

export function computeCodeFingerprint(projectRoot) {
  const state = { hash: createHash('sha256'), files: 0, bytes: 0 };
  let rootEntries = [];
  try {
    rootEntries = readdirSync(projectRoot, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  } catch {
    return state.hash.digest('hex').slice(0, 20);
  }
  for (const entry of rootEntries) {
    if (!entry.isFile()) continue;
    const ext = entry.name.slice(entry.name.lastIndexOf('.')).toLowerCase();
    if (
      SOURCE_EXT.has(ext) ||
      CONFIG_EXT.has(ext) ||
      /^(?:Dockerfile|Makefile|Gemfile|Podfile|requirements\.txt|go\.sum|Cargo\.lock|\.env(?:\..*)?|\.npmrc|\.yarnrc|\.tool-versions)$/i.test(
        entry.name
      )
    ) {
      fingerprintFile(projectRoot, join(projectRoot, entry.name), state);
    }
  }
  for (const d of [
    'src',
    'app',
    'apps',
    'packages',
    'lib',
    'server',
    'api',
    'backend',
    'frontend',
    'services',
    'workers',
    'cmd',
    'internal',
    'crates',
    'tests',
    'test',
    '__tests__',
  ]) {
    const base = join(projectRoot, d);
    if (existsSync(base)) walkForFingerprint(projectRoot, base, state);
  }
  return state.hash.digest('hex').slice(0, 20);
}

export function isVerifyEvidenceStale(projectRoot, feature = null) {
  const p = join(projectRoot, 'gothamFiles/.gate/verify-last.json');
  if (!existsSync(p)) return { stale: true, reason: 'no verify evidence on file' };
  let data;
  try {
    data = JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return { stale: true, reason: 'verify-last.json unreadable' };
  }
  const entries = Array.isArray(data.entries) ? data.entries : data.last ? [data.last] : [];
  let last = data.last ?? entries[entries.length - 1];
  if (feature) {
    const forFeature = [...entries].reverse().find((entry) => entry.feature === feature);
    if (forFeature) last = forFeature;
  }
  if (!last?.at) return { stale: true, reason: 'verify evidence has no timestamp' };
  const current = computeCodeFingerprint(projectRoot);
  if (last.code_fingerprint && last.code_fingerprint !== current) {
    return { stale: true, reason: 'source changed since last verify — re-run Fox --verify' };
  }
  if (feature && last.feature !== feature) {
    return { stale: true, reason: `verify evidence is for ${last.feature ?? 'no feature'}, not ${feature}` };
  }
  const ageMs = Date.now() - new Date(last.at).getTime();
  if (ageMs > 4 * 60 * 60 * 1000) {
    return { stale: true, reason: 'verify evidence older than 4h — re-run before demo' };
  }
  return { stale: false, reason: null, fingerprint: current };
}

const VAGUE_AC = /\b(user-friendly|intuitive|easy to use|nice|beautiful|performant|fast enough)\b/i;
const MEASURABLE_AC = /\d|%\s|ms\b|HTTP\s*\d{3}|status\s*\d{3}|must\s|returns?\s|rejects?\s|redirects?\s|shows?\s|displays?\s|within\s/i;

export function validatePrdAcQuality(prdPath) {
  if (!prdPath || !existsSync(prdPath)) return { ok: false, issues: ['PRD missing'] };
  const text = readFileSync(prdPath, 'utf8');
  const acSection = text.split(/##\s*Acceptance Criteria/i)[1]?.split(/^##\s/m)[0] ?? '';
  const issues = [];
  const acs = [];
  for (const m of acSection.matchAll(/^\s*(?:AC-(\d+)|(\d+)\.)\s+(.+)/gim)) {
    acs.push(m[3].trim());
  }
  if (acs.length === 0) issues.push('no numbered ACs under ## Acceptance Criteria');
  for (const ac of acs) {
    if (/\bTBD\b|\bTODO\b|\[fill/i.test(ac)) issues.push(`AC vague placeholder: ${ac.slice(0, 60)}…`);
  }
  for (const ac of acs) {
    if (VAGUE_AC.test(ac) && !MEASURABLE_AC.test(ac)) {
      issues.push(`AC not binary/testable: ${ac.slice(0, 72)}…`);
    }
    if (ac.length < 12) issues.push(`AC too short to test: ${ac}`);
  }
  return { ok: issues.length === 0, issues };
}

/** Non-F1 PRDs must harvest edge cases (or explicit none). */
export function validatePrdEdgeCaseHarvest(prdPath) {
  if (!prdPath || !existsSync(prdPath)) return { ok: false, issues: ['PRD missing'] };
  const text = readFileSync(prdPath, 'utf8');
  const issues = [];
  if (!/^##\s*Edge Cases(?:\s*&\s*Error States)?\s*$/im.test(text)) {
    issues.push('missing ## Edge Cases & Error States section');
    return { ok: false, issues };
  }
  const edgeSection =
    text.split(/##\s*Edge Cases(?:\s*&\s*Error States)?/i)[1]?.split(/^##\s/m)[0] ?? '';
  const body = edgeSection.trim();
  if (body.length < 12 || /\(Populated by playbook-edge-cases/i.test(body)) {
    issues.push('## Edge Cases & Error States empty or still placeholder');
  }
  const hasPromoted = /\[edge case\]/i.test(text);
  const noneOk = /^none\b/im.test(body) && body.length >= 20;
  if (!hasPromoted && !noneOk) {
    issues.push('need ≥1 [edge case] AC (or Edge Cases body starting with "None — rationale")');
  }
  return { ok: issues.length === 0, issues };
}

export function validateOpenApiSchemas(yamlPath) {
  if (!yamlPath || !existsSync(yamlPath)) return { ok: false, issues: ['OpenAPI file missing'] };
  const text = readFileSync(yamlPath, 'utf8');
  const issues = [];
  const paths = [...text.matchAll(/^  (\/[^\s:#]+):\s*$/gm)].map((m) => m[1]);
  if (paths.length === 0) issues.push('OpenAPI has no paths');
  const methods = ['get', 'post', 'put', 'patch', 'delete'];
  for (const path of paths) {
    const esc = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // ponytail: `$` in multiline lookahead matches EOL — truncates path blocks after first line
    const blockRe = new RegExp(`^  ${esc}:\\s*\\n([\\s\\S]*?)(?=^  \\/|^components:|(?![\\s\\S]))`, 'm');
    const block = text.match(blockRe)?.[1] ?? '';
    const ops = methods.filter((m) => new RegExp(`^    ${m}:`, 'm').test(block));
    if (ops.length === 0) {
      issues.push(`${path}: no HTTP operations defined`);
      continue;
    }
    if (!/responses:\s*\n(\s+['"]?(200|201|202|204)['"]?:|\s+default:)/m.test(block)) {
      issues.push(`${path}: missing success response (200/201/204/default)`);
    }
    const mutating = ops.some((m) => ['post', 'put', 'patch'].includes(m));
    if (mutating && !/requestBody:|parameters:/m.test(block)) {
      issues.push(`${path}: ${ops.join('/')} should declare requestBody or parameters`);
    }
    const hasInlineSchema = /:\s*\n\s+type:\s*(object|string|array|integer|boolean)/m.test(block);
    const hasRefSchema = /\$ref:/m.test(block);
    if (mutating && !hasInlineSchema && !hasRefSchema) {
      issues.push(`${path}: missing schema types on request/response bodies`);
    }
  }
  return { ok: issues.length === 0, issues };
}

export function validateSecurityDocQuality(securityPath, opts = {}) {
  if (!securityPath || !existsSync(securityPath)) return { ok: false, issues: ['SECURITY.md missing'] };
  const text = readFileSync(securityPath, 'utf8');
  const issues = [];
  if (text.trim().length < 120) issues.push('SECURITY.md too short — fill trust boundaries and auth model');
  if (!/##\s*Trust boundaries/i.test(text)) issues.push('SECURITY.md missing ## Trust boundaries');
  if (!/(browser|API|DB|database|third-party|client|server)/i.test(text)) {
    issues.push('SECURITY.md must name trust boundaries (browser, API, DB, third-party)');
  }
  if (!/##\s*Auth/i.test(text)) issues.push('SECURITY.md missing auth model section');
  const placeholders = (text.match(/\bTBD\b|\bTODO\b|\[fill/gi) ?? []).length;
  if (placeholders > 2) issues.push('SECURITY.md has too many TBD/TODO placeholders');
  const requireRetention = opts.requireDataRetention === true;
  if (requireRetention && !/##\s*Data retention/i.test(text)) {
    issues.push('SECURITY.md missing ## Data retention (required for oracle / PII compliance)');
  }
  return { ok: issues.length === 0, issues };
}

/** DATABASE.md / merged ARCHITECTURE data sections — engineering-gates §8.4 */
export function validateDatabaseDocQuality(dbPath, opts = {}) {
  const lite = opts.ceremonyTier === 'lite';
  if (!dbPath || !existsSync(dbPath)) {
    return { ok: false, issues: [lite ? 'Data architecture section missing (DATABASE.md or ARCHITECTURE § Database)' : 'DATABASE.md missing'] };
  }
  const text = readFileSync(dbPath, 'utf8');
  const issues = [];
  if (text.trim().length < 80) issues.push('Database doc too short — fill entities and access patterns');

  const sectionChecks = [
    [/##?\s*(Entity|Entities)/i, 'Entity list'],
    [/##?\s*(Relationship|Relationships|ERD)/i, 'Relationships'],
    [/##?\s*(Migration|Migration tool)/i, 'Migration strategy'],
    [/##?\s*(Access pattern|Query access)/i, 'Query access patterns'],
    [/##?\s*Index/i, 'Indexes table'],
    [/##?\s*(Data design policy|Normalization|Data design)/i, 'Data design policy'],
    [/##?\s*(Integrity|Data integrity)/i, 'Integrity rules'],
    [/##?\s*(Denormalization|Denormalisation)/i, 'Denormalization register'],
  ];
  for (const [re, label] of sectionChecks) {
    if (!re.test(text)) issues.push(`Missing ${label} section`);
  }

  const placeholders = (text.match(/\bTBD\b|\bTODO\b|\[fill/gi) ?? []).length;
  if (placeholders > 3) issues.push('Too many TBD/TODO placeholders in database doc');

  if (opts.multiTenant && !/\btenant_id\b/i.test(text)) {
    issues.push('multi_tenant project but no tenant_id documented on tenant-owned tables');
  }

  return { ok: issues.length === 0, issues };
}

export function suggestGothamLiteTrack(projectRoot, statusText, featureCount = 0) {
  const reasons = [];
  const nfr = join(projectRoot, 'gothamFiles/docs/NFR.md');
  const constraints = join(projectRoot, 'gothamFiles/docs/CONSTRAINTS.md');
  let nfrText = '';
  let constraintsText = '';
  if (existsSync(nfr)) nfrText = readFileSync(nfr, 'utf8').toLowerCase();
  if (existsSync(constraints)) constraintsText = readFileSync(constraints, 'utf8').toLowerCase();
  const corpus = `${statusText}\n${nfrText}\n${constraintsText}`;
  if (/\b(?:gdpr|hipaa|soc\s*2|pci(?:[- ]dss)?|compliance|regulated)\b/i.test(corpus)) {
    return { suggest: false, track: 'oracle', reasons: ['compliance signal in project brief'] };
  }
  if (featureCount > 8) return { suggest: false, track: 'gotham', reasons: ['more than 8 features'] };
  if (featureCount > 0 && featureCount <= 8) reasons.push(`${featureCount} features — lite ceremony fits`);
  if (/solo|internal tool|internal only|10 users|cost effective/i.test(`${nfrText} ${constraintsText}`)) {
    reasons.push('small/internal scope inferred');
  }
  if (/\b(?:enterprise|multi-tenant|multitenant|large organization|large organisation)\b/i.test(corpus)) {
    return { suggest: false, track: 'gotham', reasons: ['enterprise signals in brief'] };
  }
  const track = statusText.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  if (track === 'bat-signal' || track === 'oracle') return { suggest: false, track, reasons: [`track already ${track}`] };
  return { suggest: reasons.length > 0, track: 'gotham-lite', reasons };
}

export function featureLoopGateMandatory(config, phase) {
  if (phase !== 'feature_loop' && phase !== 'design_system') return false;
  const raw = config?.feature_loop_gate;
  if (raw === 'off' || raw === 'soft') return false;
  if (raw === 'mandatory' || raw === 'strict') return true;
  return true;
}

/**
 * Concurrent Task/Robin fan-out cap.
 * 0 = unlimited (existing collaboration rules). 1 = sequential main-thread only.
 * Explicit `max_parallel_tasks` wins. Else sequential (1) — RAM-safe default.
 * Quality gates stay; wall-clock grows instead of parallel agent RAM.
 */
export function maxParallelTasks(config) {
  const raw = config?.max_parallel_tasks;
  if (raw !== undefined && raw !== '') {
    const n = parseInt(String(raw), 10);
    if (!Number.isFinite(n) || n < 0) return 1;
    return Math.floor(n);
  }
  return 1;
}

/** True when Alfred must stay single-threaded (no Wave/Robin Task fan-out). */
export function sequentialDispatchRequired(config) {
  const max = maxParallelTasks(config);
  return max === 1;
}

export function parallelDispatchEnabled(config, complexity = 'standard', teamState) {
  // ponytail: callers without team state retain legacy behavior; orient passes
  // confirmed state so consumer dispatch cannot outrun the collaboration plan.
  void complexity;
  if (sequentialDispatchRequired(config)) {
    return { robin: false, wave: false };
  }
  const collaborationAllows =
    teamState === undefined ||
    (teamState?.confirmed === true &&
      teamState?.collaboration === 'parallel_owners' &&
      teamState?.parallel_work_enabled === true);
  return {
    robin: collaborationAllows && configFlag(config, 'auto_robin', false),
    wave: collaborationAllows && configFlag(config, 'wave_auto_dispatch', false),
  };
}

/** RETROFIT / brownfield — skip F1 when cave already wired. */
export function detectExistingFoundation(projectRoot) {
  const pkgPath = join(projectRoot, 'package.json');
  if (!existsSync(pkgPath)) return { ready: false, reasons: ['no package.json'] };
  let pkg;
  try {
    pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  } catch {
    return { ready: false, reasons: ['package.json unreadable'] };
  }
  const reasons = [];
  const hasLint = !!pkg.scripts?.lint;
  const hasTest = !!pkg.scripts?.test;
  const hasWorkspaces = !!(pkg.workspaces?.length || existsSync(join(projectRoot, 'apps')));
  if (hasLint) reasons.push('lint script');
  if (hasTest) reasons.push('test script');
  if (hasWorkspaces) reasons.push('monorepo layout');
  const ready = hasLint && hasTest && (hasWorkspaces || existsSync(join(projectRoot, 'src')));
  return { ready, reasons };
}

/** Parse project.delivery_surfaces inline list from status yaml (no alfred-lib import). */
function deliverySurfacesFromStatusText(statusText = '') {
  const m = statusText.match(/^\s+delivery_surfaces:\s*\[([^\]]*)\]/m);
  if (!m) return [];
  return m[1]
    .split(',')
    .map((s) => s.trim().replace(/^["']|["']$/g, ''))
    .filter(Boolean);
}

/** Infer whether hosted DevOps / platform ops apply — see platform-ops.md */
export function inferDevOpsRequired(opts = {}) {
  const statusText = opts.statusText ?? '';
  const constraints = (opts.constraints ?? '').toLowerCase();
  const nfr = (opts.nfr ?? '').toLowerCase();
  const corpus = `${statusText}\n${constraints}\n${nfr}`.toLowerCase();

  const explicit = statusText.match(/^\s+devops_required:\s*(true|false)/m)?.[1];
  if (explicit === 'true') return { required: true, reason: 'explicit yaml devops_required: true' };
  if (explicit === 'false') return { required: false, reason: 'explicit yaml devops_required: false' };

  if (/\bdevops_required:\s*false\b/i.test(statusText)) {
    return { required: false, reason: 'yaml devops_required: false' };
  }
  if (/\b(no devops|no hosting|local only|offline only|no deploy|no cloud)\b/i.test(corpus)) {
    return { required: false, reason: 'brief excludes hosting/deploy' };
  }

  const projectType = statusText.match(/^\s+type:\s*(\S+)/m)?.[1] ?? '';
  const profile = statusText.match(/^\s+workflow_profile:\s*(\S+)/m)?.[1] ?? '';
  const surfaces = deliverySurfacesFromStatusText(statusText);

  // Explicit delivery_surfaces win for hosted vs client-only
  if (surfaces.length > 0) {
    const hosted = surfaces.some((s) => s === 'api' || s === 'web');
    const clientOnly = surfaces.every((s) =>
      ['mobile', 'desktop', 'cli', 'library'].includes(s)
    );
    if (hosted) {
      return { required: true, reason: `delivery_surfaces includes ${surfaces.filter((s) => s === 'api' || s === 'web').join(',')}` };
    }
    if (clientOnly) {
      return { required: false, reason: 'delivery_surfaces client-only — no hosted api/web' };
    }
  }

  if (projectType === 'cli' || projectType === 'library' || profile === 'cli' || profile === 'library') {
    if (!/\b(deploy|hosting|docker|kubernetes|cloud|aws|fly\.io|railway|render)\b/i.test(corpus)) {
      return { required: false, reason: 'cli/library without deploy signal' };
    }
  }

  if (
    profile === 'game-native' ||
    /\b(unity|unreal engine|godot|offline game|single.?player game|native game)\b/i.test(corpus)
  ) {
    if (!/\b(live backend|multiplayer server|game server|hosting|aws|cloud deploy)\b/i.test(corpus)) {
      return { required: false, reason: 'game-native / offline — no hosted backend' };
    }
  }

  if (/\b(client.?only|store build only|app store only|no backend|no server)\b/i.test(corpus)) {
    return { required: false, reason: 'client-only — no backend/hosting' };
  }

  const engagement = statusText.match(/^\s+engagement_mode:\s*(\S+)/m)?.[1] ?? '';
  if (['migrate', 'hypercare', 'incident'].includes(engagement)) {
    return { required: true, reason: `engagement_mode: ${engagement}` };
  }

  const deployTypes = new Set(['web-app', 'api', 'mobile-backend', 'data-platform', 'integration']);
  if (deployTypes.has(projectType)) {
    return { required: true, reason: `project.type: ${projectType}` };
  }

  if (/\b(saas|web app|api|backend service|hosting|deploy|docker|kubernetes|cloudflare|aws|ecs|lambda)\b/i.test(corpus)) {
    return { required: true, reason: 'deploy/hosting signal in brief or constraints' };
  }

  const hosting = statusText.match(/^\s+hosting:\s*"?([^"\n#]*)/m)?.[1]?.trim();
  if (hosting && hosting !== '""' && hosting.toLowerCase() !== 'none') {
    return { required: true, reason: 'project.stack.hosting set' };
  }

  return { required: false, reason: 'no deploy/hosting signal — default skip platform ops' };
}

/** COST-MODEL.md — engineering-gates §21 */
export function validateCostModelQuality(costPath, opts = {}) {
  if (opts.devopsRequired === false) return { ok: true, issues: [], skipped: true };
  if (!costPath || !existsSync(costPath)) {
    return { ok: false, issues: ['COST-MODEL.md missing — required when devops_required'] };
  }
  const text = readFileSync(costPath, 'utf8');
  const issues = [];
  if (text.trim().length < 80) issues.push('COST-MODEL.md too short');
  if (!/##?\s*Budget posture/i.test(text)) issues.push('Missing ## Budget posture');
  if (!/##?\s*Monthly estimate/i.test(text)) issues.push('Missing ## Monthly estimate table');
  if (!/##?\s*Threshold/i.test(text)) issues.push('Missing threshold → action section');
  if (!/\|\s*Total\s*\|/i.test(text) && !/\*\*Total\*\*/i.test(text)) {
    issues.push('Missing total row in cost table');
  }
  if (!/\$\s*\d/.test(text)) issues.push('Cost table missing numeric USD estimates');
  if (!/##?\s*Assumptions/i.test(text)) issues.push('Missing ## Assumptions (region, load, pricing source)');
  const placeholders = (text.match(/\bTBD\b|\bTODO\b|\{\{[A-Z_]+\}\}/g) ?? []).length;
  if (placeholders > 4) issues.push('Too many unfilled placeholders in COST-MODEL.md');
  return { ok: issues.length === 0, issues };
}

/** INFRA-MANIFEST cost block vs COST-MODEL totals — CONCERNS when drift */
export function validateCostInfraSync(projectRoot, opts = {}) {
  if (opts.devopsRequired === false) return { ok: true, issues: [], skipped: true };
  const costPath = join(projectRoot, 'gothamFiles/docs/COST-MODEL.md');
  const infraPath = join(projectRoot, 'gothamFiles/docs/INFRA-MANIFEST.yml');
  if (!existsSync(costPath) || !existsSync(infraPath)) {
    return { ok: true, issues: [], skipped: true };
  }
  const costText = readFileSync(costPath, 'utf8');
  const infraText = readFileSync(infraPath, 'utf8');
  const issues = [];
  const baselineFromCost = costText.match(/\|\s*\*\*Total\*\*\s*\|[^|]*\|\s*\*\*\$\s*([\d.,]+)/i)?.[1];
  const baselineFromInfra = infraText.match(/monthly_estimate_baseline_usd:\s*([\d.]+)/)?.[1];
  if (baselineFromCost && baselineFromInfra && baselineFromCost.replace(/,/g, '') !== baselineFromInfra) {
    issues.push('COST-MODEL baseline total does not match INFRA-MANIFEST monthly_estimate_baseline_usd');
  }
  if (/monthly_estimate_baseline_usd:\s*null/i.test(infraText) && baselineFromCost) {
    issues.push('INFRA-MANIFEST monthly_estimate_baseline_usd still null — sync from COST-MODEL');
  }
  if (opts.clientFacing && !/Client should afford/i.test(costText)) {
    issues.push('client_facing project but COST-MODEL missing client budget line');
  }
  return { ok: issues.length === 0, issues };
}

/** SCALING-FORECAST.md — engineering-gates §21b */
export function validateScalingForecastQuality(forecastPath, opts = {}) {
  if (opts.devopsRequired === false) return { ok: true, issues: [], skipped: true };
  if (!forecastPath || !existsSync(forecastPath)) {
    return { ok: false, issues: ['SCALING-FORECAST.md missing — required when devops_required and NFR scale captured'] };
  }
  const text = readFileSync(forecastPath, 'utf8');
  const issues = [];
  if (text.trim().length < 120) issues.push('SCALING-FORECAST.md too short');
  if (!/##?\s*Executive summary/i.test(text)) issues.push('Missing ## Executive summary');
  if (!/##?\s*Phase roadmap/i.test(text)) issues.push('Missing ## Phase roadmap');
  if (!/##?\s*Threshold matrix/i.test(text)) issues.push('Missing ## Threshold matrix');
  if (!/##?\s*Cost trajectory/i.test(text)) issues.push('Missing ## Cost trajectory');
  if (!/Δ\s*\$\/mo|delta.*\$\//i.test(text) && !/\|\s*Δ\s*\$\/mo\s*\|/i.test(text)) {
    issues.push('Threshold matrix missing Δ $/mo column');
  }
  if (!/\$\s*\d/.test(text)) issues.push('Missing numeric USD cost estimates');
  const placeholders = (text.match(/\bTBD\b|\bTODO\b|\{\{[A-Z_]+\}\}/g) ?? []).length;
  if (placeholders > 6) issues.push('Too many unfilled placeholders in SCALING-FORECAST.md');
  return { ok: issues.length === 0, issues };
}

/** PLATFORM-OPS.md — engineering-gates §22 */
export function validatePlatformOpsQuality(opsPath, opts = {}) {
  if (opts.devopsRequired === false) return { ok: true, issues: [], skipped: true };
  if (!opsPath || !existsSync(opsPath)) {
    return { ok: false, issues: ['PLATFORM-OPS.md missing — required when devops_required'] };
  }
  const text = readFileSync(opsPath, 'utf8');
  const issues = [];
  if (text.trim().length < 80) issues.push('PLATFORM-OPS.md too short');
  if (!/##?\s*Environments/i.test(text)) issues.push('Missing ## Environments');
  if (!/##?\s*Backup/i.test(text)) issues.push('Missing backup & DR section');
  if (!/##?\s*Threshold/i.test(text)) issues.push('Missing threshold → action section');
  if (!/##?\s*Rollback/i.test(text)) issues.push('Missing ## Rollback');
  const placeholders = (text.match(/\bTBD\b|\bTODO\b|\{\{[A-Z_]+\}\}/g) ?? []).length;
  if (placeholders > 5) issues.push('Too many unfilled placeholders in PLATFORM-OPS.md');
  return { ok: issues.length === 0, issues };
}

function configFlag(config, key, defaultTrue = false) {
  const raw = config?.[key];
  if (raw === undefined || raw === '') return defaultTrue;
  return raw === 'true' || raw === '1' || raw === 'yes';
}
