#!/usr/bin/env node
/**
 * Alfred portable core — yaml parse, package runners, content-quality gates, evidence freshness.
 * Import from alfred-lib.mjs or `@alfred/gate-core/core` after `yarn install` in scripts/.
 */
import { createRequire } from 'module';
import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import { join, dirname } from 'path';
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
  return { ok: issues.length === 0, issues };
}

export function detectPackageManager(projectRoot) {
  if (existsSync(join(projectRoot, 'yarn.lock'))) return 'yarn';
  if (existsSync(join(projectRoot, 'pnpm-lock.yaml'))) return 'pnpm';
  if (existsSync(join(projectRoot, 'package-lock.json'))) return 'npm';
  if (existsSync(join(projectRoot, 'package.json'))) return 'yarn';
  return null;
}

export function runPackageScript(projectRoot, scriptName, extraArgs = [], options = {}) {
  const pm = detectPackageManager(projectRoot);
  const timeout = options.timeout ?? 120000;
  if (!pm) {
    return { status: 1, stdout: '', stderr: 'no package manager detected', pm: null, cmd: null };
  }
  const args =
    pm === 'yarn'
      ? ['run', scriptName, ...extraArgs]
      : pm === 'pnpm'
        ? ['run', scriptName, ...extraArgs]
        : ['run', scriptName, '--', ...extraArgs];
  const cmd = pm;
  const r = spawnSync(pm, args, {
    cwd: projectRoot,
    shell: true,
    encoding: 'utf8',
    timeout,
  });
  return { status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '', pm, cmd: `${pm} ${args.join(' ')}` };
}

/** Polyglot verify — DX_SETUP.md ## Verify commands */
export function parseDxSetupVerifyCommands(projectRoot) {
  const p = join(projectRoot, 'gothamFiles/docs/DX_SETUP.md');
  if (!existsSync(p)) return null;
  const text = readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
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
]);
const WALK_SKIP = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'coverage', 'gothamFiles', '.cursor']);

function walkForFingerprint(dir, parts, depth = 0) {
  if (depth > 8 || parts.length > 400) return;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (WALK_SKIP.has(e.name)) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walkForFingerprint(p, parts, depth + 1);
    else if (SOURCE_EXT.has(e.name.slice(e.name.lastIndexOf('.')))) {
      try {
        const st = statSync(p);
        parts.push(`${p}:${st.mtimeMs}`);
      } catch {
        /* skip */
      }
    }
  }
}

export function computeCodeFingerprint(projectRoot) {
  const parts = [];
  for (const f of ['package.json', 'pyproject.toml', 'go.mod', 'Cargo.toml']) {
    const p = join(projectRoot, f);
    if (existsSync(p)) {
      try {
        parts.push(`${f}:${statSync(p).mtimeMs}`);
      } catch {
        /* skip */
      }
    }
  }
  for (const d of ['src', 'apps', 'packages', 'lib', 'tests', 'test']) {
    const base = join(projectRoot, d);
    if (existsSync(base)) walkForFingerprint(base, parts);
  }
  parts.sort();
  return createHash('sha256').update(parts.join('|')).digest('hex').slice(0, 20);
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
  const last = data.last ?? data.entries?.[data.entries.length - 1];
  if (!last?.at) return { stale: true, reason: 'verify evidence has no timestamp' };
  const current = computeCodeFingerprint(projectRoot);
  if (last.code_fingerprint && last.code_fingerprint !== current) {
    return { stale: true, reason: 'source changed since last verify — re-run Fox --verify' };
  }
  if (feature && last.feature && last.feature !== feature) {
    return { stale: false, reason: null };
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

export function validateOpenApiSchemas(yamlPath) {
  if (!yamlPath || !existsSync(yamlPath)) return { ok: false, issues: ['OpenAPI file missing'] };
  const text = readFileSync(yamlPath, 'utf8').replace(/\r\n/g, '\n');
  const issues = [];
  const paths = [...text.matchAll(/^  (\/[^\s:#]+):\s*$/gm)].map((m) => m[1]);
  if (paths.length === 0) issues.push('OpenAPI has no paths');
  const methods = ['get', 'post', 'put', 'patch', 'delete'];
  for (const path of paths) {
    const esc = path.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const head = text.match(new RegExp(`^  ${esc}:\\s*\\n`, 'm'));
    if (!head) {
      issues.push(`${path}: path block missing`);
      continue;
    }
    const rest = text.slice(head.index + head[0].length);
    const sibling = rest.match(/\n  \//);
    const block = sibling ? rest.slice(0, sibling.index) : rest;
    const ops = methods.filter((m) => new RegExp(`^    ${m}:`, 'm').test(block));
    if (ops.length === 0) {
      issues.push(`${path}: no HTTP operations defined`);
      continue;
    }
    if (!/responses:\s*\n(\s+['"]?(200|201|204)['"]?:|\s+default:)/m.test(block)) {
      issues.push(`${path}: missing success response (200/201/204/default)`);
    }
    const mutating = ops.some((m) => ['post', 'put', 'patch'].includes(m));
    if (mutating && !/requestBody:|parameters:/m.test(block)) {
      issues.push(`${path}: ${ops.join('/')} should declare requestBody or parameters`);
    }
    if (!/:\s*\n\s+type:\s*(object|string|array|integer|boolean)/m.test(block) && mutating) {
      issues.push(`${path}: missing schema types on request/response bodies`);
    }
  }
  return { ok: issues.length === 0, issues };
}

export function validateSecurityDocQuality(securityPath) {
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
  if (/gdpr|hipaa|soc2|pci/i.test(nfrText)) return { suggest: false, track: 'oracle', reasons: ['compliance in NFR'] };
  if (featureCount > 5) return { suggest: false, track: 'gotham', reasons: ['more than 5 features'] };
  if (featureCount > 0 && featureCount <= 5) reasons.push(`${featureCount} features — lite ceremony fits`);
  if (/solo|internal tool|internal only|10 users|cost effective/i.test(`${nfrText} ${constraintsText}`)) {
    reasons.push('small/internal scope inferred');
  }
  if (/enterprise|10\+ features|multi-tenant/i.test(`${nfrText} ${constraintsText}`)) {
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

export function parallelDispatchEnabled(config, complexity = 'standard') {
  // ponytail: default ON — Bruce never toggles; custom.toml can disable
  void complexity;
  return {
    robin: configFlag(config, 'auto_robin', true),
    wave: configFlag(config, 'wave_auto_dispatch', true),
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

function configFlag(config, key, defaultTrue = false) {
  const raw = config?.[key];
  if (raw === undefined || raw === '') return defaultTrue;
  return raw === 'true' || raw === '1' || raw === 'yes';
}
