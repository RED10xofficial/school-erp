#!/usr/bin/env node
/**
 * Shared Alfred state + artifact checks (Bat-computer + Gatekeeper).
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, unlinkSync } from 'fs';
import { join, basename, dirname } from 'path';
import { spawnSync } from 'child_process';
import { createHash } from 'crypto';
import {
  parseProjectStatusDocument,
  validateProjectStatusStructure,
  detectPackageManager,
  runPackageScript,
  parseDxSetupVerifyCommands,
  runVerifyCommand,
  computeCodeFingerprint,
  isVerifyEvidenceStale,
  validatePrdAcQuality,
  validateOpenApiSchemas,
  validateSecurityDocQuality,
  suggestGothamLiteTrack,
  featureLoopGateMandatory,
  parallelDispatchEnabled,
  hasYamlParser,
  detectExistingFoundation,
} from './alfred-core.mjs';

export const root = process.cwd();
export { hasYamlParser, computeCodeFingerprint, suggestGothamLiteTrack, featureLoopGateMandatory };
export const MAX_PREFLIGHT = 5;

function hashText(text) {
  return createHash('sha256').update(text ?? '').digest('hex').slice(0, 16);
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

const SOURCE_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.py', '.go', '.rs']);
const WALK_SKIP = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'coverage', 'gothamFiles', '.cursor', 'scripts']);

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
  '4.5': ['accessibility', 'design_craft'],
};

/** Bundled Impeccable skill path (Alfred deploy always ships this). */
export const IMPECCABLE_SKILL_REL = '.cursor/skills/impeccable/SKILL.md';

const FEATURE_ORDER = ['design', 'spike', 'openapi', 'tests', 'e2e', 'backend', 'observability', 'frontend', 'code_review', 'demo_approved'];

export function hasSourceCode() {
  return (
    existsSync(join(root, 'package.json')) ||
    existsSync(join(root, 'pyproject.toml')) ||
    existsSync(join(root, 'go.mod')) ||
    existsSync(join(root, 'Cargo.toml')) ||
    existsSync(join(root, 'src')) ||
    existsSync(join(root, 'apps')) ||
    existsSync(join(root, 'lib')) ||
    existsSync(join(root, 'cmd')) ||
    existsSync(join(root, 'internal'))
  );
}

export function yamlVal(text, key) {
  const m = text.match(new RegExp(`^${key}:\\s*["']?([^"'\n#]+)["']?`, 'm'));
  return m ? m[1].trim() : null;
}

export function yamlNestedVal(text, section, key) {
  const blockRe = new RegExp(`^${section}:\\s*\\n([\\s\\S]*?)(?=^[a-z_]+:\\s*$|^[a-z_]+:\\s*[^\\s]|$)`, 'm');
  const block = text.match(blockRe)?.[1] ?? '';
  const m = block.match(new RegExp(`^\\s+${key}:\\s*["']?([^"'\n#]*)["']?`, 'm'));
  return m ? m[1].trim() : null;
}

/** Read a field under `phases.<phase>` in project-status.yml */
export function phaseField(text, phase, key) {
  // ponytail: normalize CRLF; never use `|$` under /m (`$` matches EOL and truncates).
  // End-of-string via (?![\s\S]) — escape \\s in the string so RegExp gets a real class.
  const src = String(text).replace(/\r\n/g, '\n');
  const phasesBlock =
    src.match(
      /^phases:\s*\n([\s\S]*?)(?=^current_phase:|^current_feature:|^milestones:|^features:|(?![\s\S]))/m
    )?.[1] ?? '';
  const phaseBlock =
    phasesBlock.match(
      new RegExp(`^  ${phase}:\\s*\\n([\\s\\S]*?)(?=^  \\w+:|^\\w+:|(?![\\s\\S]))`, 'm')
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
  if (/none,?\s*master bruce|no critical gaps|^\s*-\s*none\s*$/im.test(critical)) {
    return { hasGaps: false };
  }
  const gapHeaders = critical.match(/^###\s+\S/gm);
  if (gapHeaders?.length) return { hasGaps: true, count: gapHeaders.length };
  const bullets = critical.split('\n').filter((l) => /^\s*-\s+\S/.test(l) && !/^\s*-\s*none\b/i.test(l));
  if (bullets.length) return { hasGaps: true, count: bullets.length };
  return { hasGaps: false };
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
  post_ship: '.cursor/skills/alfred/playbook-post-ship.md',
  retrofit: '.cursor/skills/alfred/playbook-retrofit.md',
  explore: '.cursor/skills/alfred/playbook-explore.md',
};

/** One playbook shard per phase — token-efficient; Bruce never selects this. */
export function playbookShard(phase, track = 'gotham') {
  if (track === 'bat-signal') return PLAYBOOK_SHARDS['bat-signal'];
  return PLAYBOOK_SHARDS[phase] ?? '.cursor/skills/alfred/playbook-index.md';
}

const UI_SLOP_PATTERNS = [
  /\b(bg|text|border)-(red|blue|gray|grey|indigo|purple|violet|slate|zinc)-\d{3}\b/,
  /\b(p|m|gap|w|h|text|rounded)-\[/,
  /#6366f1/i,
  /\bfrom-(indigo|purple|violet)/,
];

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
    const oaText = readFileSync(oa, 'utf8').toLowerCase();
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
    const uncovered = [];
    for (const ac of acs) {
      const inTrace = new RegExp(
        `\\|\\s*${fid}\\s*\\|[^\\n]*(?:AC-)?${ac.num}(?:\\.|\\s)[^\\n]*\\|[^\\n|]+\\|`,
        'i'
      ).test(traceText);
      const acKey = ac.num;
      const inOaExplicit = acMap.has(acKey) || acMap.has(`AC-${acKey}`);
      const words = ac.text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 4)
        .slice(0, 4);
      const inOaHeuristic = words.length > 0 && words.some((w) => oaText.includes(w));
      if (!inTrace && !inOaExplicit && !inOaHeuristic) uncovered.push(ac.id ?? ac.num);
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
  const projectType = yamlNestedVal(statusText, 'project', 'type') ?? '';
  if (['api', 'cli', 'library', 'mobile-backend'].includes(projectType)) return false;
  return true;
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

export function runDesignGate(fid, statusText) {
  const items = [];
  const push = (level, message) => items.push({ level, message });
  const config = readAlfredConfig();
  const projectType = yamlNestedVal(statusText, 'project', 'type') ?? '';
  if (projectType !== 'web-app') return finalizeGateItems(items, 'design', fid);
  if (!yamlBoolInFeature(statusText, fid, 'design')) return finalizeGateItems(items, 'design', fid);

  if (!existsSync(join(root, 'gothamFiles/docs/DESIGN.md'))) {
    push('fail', `${fid}: DESIGN.md missing — tone brief required for web-app`);
  }
  const frontendDone = yamlBoolInFeature(statusText, fid, 'frontend');
  const critique = join(root, `gothamFiles/.gate/${fid}-design-critique.json`);
  if (frontendDone && !existsSync(critique)) {
    push(
      'fail',
      `${fid}: design critique missing — Alfred runs /impeccable critique and Fox stamps gothamFiles/.gate/${fid}-design-critique.json`
    );
  }
  if (frontendDone && impeccableRequired(config, statusText)) {
    const auditPath = join(root, `gothamFiles/.gate/${fid}-impeccable-audit.json`);
    if (!existsSync(auditPath)) {
      push(
        'fail',
        `${fid}: impeccable audit missing — Alfred runs /impeccable audit then Fox --impeccable-audit --feature ${fid} --verdict PASS`
      );
    } else {
      try {
        const audit = JSON.parse(readFileSync(auditPath, 'utf8'));
        if (String(audit.verdict ?? '').toUpperCase() !== 'PASS') {
          push('fail', `${fid}: impeccable audit verdict is ${audit.verdict ?? 'unknown'} — fix and re-stamp PASS`);
        }
      } catch {
        push('fail', `${fid}: impeccable audit stamp unreadable — re-run Fox --impeccable-audit`);
      }
    }
    if (!impeccableSkillPath()) {
      push(
        'fail',
        `${fid}: Impeccable skill missing at ${IMPECCABLE_SKILL_REL} — redeploy Alfred bundle or npx impeccable install`
      );
    }
  }
  const sources = collectSourceFiles().filter((f) => /\.(tsx|jsx|vue)$/i.test(f));
  const slopHits = [];
  for (const file of sources.slice(0, 80)) {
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
  if (slopHits.length > 0 && frontendDone) {
    push(
      'concern',
      `${fid}: raw palette/arbitrary Tailwind in ${slopHits.slice(0, 3).join(', ')} — use @theme tokens`
    );
  }
  if (frontendDone) {
    const rendered = validateRenderedQualityEvidence(fid);
    const required = configFlag(config, 'rendered_quality_required', false);
    if (!rendered.ok && (required || rendered.exists)) {
      for (const message of rendered.issues.slice(0, 5)) {
        push(required ? 'fail' : 'concern', `${fid}: rendered quality — ${message}`);
      }
    }
  }
  return finalizeGateItems(items, 'design', fid);
}

export function writeDesignCritique(fid, verdict, summary = '') {
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  const payload = {
    feature: fid,
    verdict: verdict ?? 'PASS',
    summary,
    at: new Date().toISOString(),
    tool: 'impeccable-critique',
  };
  writeFileSync(join(dir, `${fid}-design-critique.json`), JSON.stringify(payload, null, 2));
  return payload;
}

/** Stamp after Alfred runs /impeccable audit (required when impeccable_required). */
export function writeImpeccableAudit(fid, verdict, summary = '') {
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  const payload = {
    feature: fid,
    verdict: verdict ?? 'PASS',
    summary,
    at: new Date().toISOString(),
    tool: 'impeccable-audit',
  };
  writeFileSync(join(dir, `${fid}-impeccable-audit.json`), JSON.stringify(payload, null, 2));
  return payload;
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
  writeFileSync(join(dir, `${fid}-rendered-quality.json`), `${JSON.stringify(payload, null, 2)}\n`);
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
  if (!data.source || /^(alfred|agent|pending|estimate)/i.test(data.source)) {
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
  if (data.web_app === true && screenshots.length === 0) issues.push('web smoke requires screenshot evidence');
  for (const screenshot of screenshots) {
    if (!existsSync(join(root, screenshot))) issues.push(`screenshot missing — ${screenshot}`);
  }
  if (screenshots.length > 0) {
    validateEvidenceArtifacts(data.screenshot_artifacts, issues, 'smoke screenshot');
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

export function yamlBoolInFeature(text, fid, field) {
  const block = featureBlock(text, fid);
  // "skipped" = intentionally N/A — treated as complete so gate order checks pass
  const m = block.match(new RegExp(`${field}:\\s*(true|false|skipped)`));
  if (!m) return false;
  return m[1] === 'true' || m[1] === 'skipped';
}

export function featureRisk(text, fid) {
  const block = featureBlock(text, fid);
  const m = block.match(/risk:\s*(low|medium|high)/);
  return m ? m[1] : 'low';
}

export function parseFeatures(statusText) {
  const features = [];
  const re = /- id:\s*(\S+)/g;
  const featuresSection = statusText.match(/^features:\s*\n([\s\S]*?)(?=^parallel:|^roadmap:|^tech_debt:|^open_questions:|^notes:|^decisions:|^skill_manifest:|^interview:|$)/m)?.[1] ?? '';
  if (!featuresSection.trim() || featuresSection.includes('[]')) return features;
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
  // Brownfield until FEATURE_LIST exists — survives install creating project-status.yml
  if (hasSourceCode() && !existsSync(featureList)) return 'RETROFIT';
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
  return { approved, layers, subStepLoad, path: manifestPath };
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

export function requirementsClarityPass(text, fid) {
  const v = yamlFeatureScalar(text, fid, 'requirements_clarity');
  return v === 'pass' || v === 'true';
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
  return out;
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
  const projectType = yamlNestedVal(statusText, 'project', 'type') ?? '';
  const needsE2e = projectType === 'web-app';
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
  const chain = {
    discovery: 'prd — write PRDs for all features',
    prd: 'architecture — eight docs + ADR-001 + skill procurement (see engineering-gates.md)',
    architecture: 'skill procurement → cave inspection → design_system or feature_loop',
    design_system: 'feature_loop — start lowest incomplete feature',
    feature_loop: 'continue current feature sub-steps',
    done: 'production readiness audit — Alfred should suggest this to Bruce if not yet run',
    production_readiness:
      reportDone || prodStatus === 'done'
        ? 'Alfred debrief → post_ship or fix critical gaps'
        : 'Ask Bruce: "Shall I run a production readiness audit?" — then read production-readiness skill',
    post_ship: 'plan next milestone',
  };
  return chain[phase] ?? 'Say Alfred for guidance';
}

function relPath(abs) {
  if (!abs) return null;
  return abs.replace(root, '').replace(/^[/\\]/, '').replace(/\\/g, '/');
}

export function activationMode(phase, track = 'gotham') {
  if (track === 'bat-signal') return 'lean';
  if (phase === 'feature_loop' || phase === 'design_system') return 'lean';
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
export function distillSkillShard(name, text, maxChars = 2800) {
  const keepHeads = [
    /^#\s/m,
    /Bruce|Master Bruce|Receipt|Anti-pattern|Hard stop|Bat-Loop|Identity|FAIL layer|failure_layer|Gate|proceed|I approve/i,
  ];
  const lines = text.split('\n');
  const out = [];
  let keep = name === 'voice-economy.md' || name === 'loop-engineering.md';
  let budget = maxChars;
  for (const line of lines) {
    if (/^#{1,3}\s/.test(line)) {
      keep = keepHeads.some((re) => re.test(line)) || /Anti-pattern|Hard stop|Receipt|Bruce.?3|Identity|FAIL layer|Intents|Routing/i.test(line);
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

/** Fox-compiled single read for LEAN — compact by default (lean_compact). */
export function buildLeanManifest() {
  const skillRoot = join(root, '.cursor/skills/alfred');
  const config = readAlfredConfig();
  const compact = configFlag(config, 'lean_compact', true);
  const parts = ['loop-engineering.md', 'autonomy.md', 'voice-economy.md', 'intents.md'];
  if (!isBatLoop(config)) parts.shift();
  const chunks = [
    '# Alfred LEAN manifest',
    '',
    compact
      ? '> Fox-compiled compact — butler identity + Bat-Loop gates. Full shards on FULL activation.'
      : '> Fox-compiled — one `@` replaces autonomy + voice-economy + intents in LEAN mode.',
    '',
    '**You are Alfred Pennyworth.** Address Master Bruce. Receipt ≤4 lines. Proceed when `auto_proceed`. Never claim PASS without Fox verify evidence.',
    '',
  ];
  for (const name of parts) {
    const p = join(skillRoot, name);
    if (!existsSync(p)) continue;
    const body = readFileSync(p, 'utf8');
    const distilled = compact ? distillSkillShard(name, body) : body;
    chunks.push(`---\n\n## ${name}\n\n${distilled}`);
  }
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  const out = join(root, 'gothamFiles/.gate/alfred-lean.md');
  writeFileSync(out, `${chunks.join('\n')}\n`);
  return relPath(out);
}

const RECEIPTS_PATH = () => join(root, 'gothamFiles/.gate/receipts.json');

export function appendPatrolReceipt(receipt) {
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  let data = { receipts: [] };
  const p = RECEIPTS_PATH();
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
  writeFileSync(p, JSON.stringify(data, null, 2));
  return data.receipts;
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
  return { ok: true, message: 'Receipt evidence valid', claim: last.claim, summary: last.summary };
}

export function hasFreshTddEvidence(feature = null) {
  const path = join(root, 'gothamFiles/.gate/verify-last.json');
  if (!existsSync(path)) return false;
  try {
    const data = JSON.parse(readFileSync(path, 'utf8'));
    const entries = Array.isArray(data.entries) ? data.entries : data.last ? [data.last] : [];
    const fingerprint = computeCodeFingerprint(root);
    return entries.some(
      (entry) =>
        entry.tdd_red_green === true &&
        Number(entry.exit) === 0 &&
        (!feature || !entry.feature || entry.feature === feature) &&
        entry.code_fingerprint === fingerprint
    );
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
  if (!['discovery', 'prd'].includes(status.phase)) return { applied: false };
  const features = parseFeatures(status.text);
  const hint = suggestGothamLiteTrack(root, status.text, features.length);
  if (!hint.suggest || hint.track !== 'gotham-lite') return { applied: false };
  let text = status.text;
  if (/^\s+track:\s*\S+/m.test(text)) {
    text = text.replace(/^\s+track:\s*\S+/m, '  track: gotham-lite');
  } else {
    text = text.replace(/(^\s+project:\s*\n)/m, '$1  track: gotham-lite\n');
  }
  if (/^\s+complexity:\s*\S+/m.test(text)) {
    text = text.replace(/^\s+complexity:\s*\S+/m, '  complexity: lite');
  } else {
    text = text.replace(/(^\s+track:\s*gotham-lite)/m, '$1\n  complexity: lite');
  }
  writeFileSync(status.path, text);
  return { applied: true, reasons: hint.reasons };
}

export function allFeaturesDemoApproved(statusText) {
  const features = parseFeatures(statusText);
  if (features.length === 0) return false;
  return features.every((f) => yamlBoolInFeature(statusText, f.id, 'demo_approved'));
}

export function stampContext7Resolved(packages = []) {
  const p = join(root, 'gothamFiles/.gate/verify-last.json');
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  let data = { entries: [], context7: {} };
  if (existsSync(p)) {
    try {
      data = JSON.parse(readFileSync(p, 'utf8'));
    } catch {
      data = { entries: [], context7: {} };
    }
  }
  data.context7 = { at: new Date().toISOString(), packages: packages.slice(0, 20) };
  writeFileSync(p, JSON.stringify(data, null, 2));
}

export function checkContext7Stamp() {
  const pkgPath = join(root, 'package.json');
  const stampPath = join(root, 'gothamFiles/.gate/verify-last.json');
  if (!existsSync(pkgPath)) return { ok: true };
  const pkgMtime = statSync(pkgPath).mtimeMs;
  if (!existsSync(stampPath)) {
    return { ok: false, message: 'package.json present but no Context7 stamp — query Context7 before install' };
  }
  try {
    const data = JSON.parse(readFileSync(stampPath, 'utf8'));
    const at = data.context7?.at;
    if (!at) return { ok: false, message: 'Context7 stamp missing after package change' };
    if (new Date(at).getTime() < pkgMtime - 5000) {
      return { ok: false, message: 'Context7 stamp older than package.json — re-query Context7' };
    }
  } catch {
    return { ok: false, message: 'Context7 stamp unreadable' };
  }
  return { ok: true };
}

export function buildPreflight(phase, fid, projectSkillPath, subStep, track = 'gotham') {
  const files = [];
  const projectType = yamlNestedVal(readStatus()?.text ?? '', 'project', 'type') ?? '';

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
      if (projectType === 'web-app') addUnique(files, 'gothamFiles/docs/DESIGN.md');
    }
    if (step === '0.5') {
      const sp = spikePath(fid);
      if (sp) addUnique(files, relPath(sp));
    }
    if (['1', '2', '3', '4', '4.5', '5'].includes(step) && oa) addUnique(files, relPath(oa));
    if (step === '3.5') addUnique(files, 'gothamFiles/docs/OBSERVABILITY.md');
    if (step === '4' || step === '5') {
      addUnique(files, 'gothamFiles/docs/DESIGN_SYSTEM.md');
      if (projectType === 'web-app') addUnique(files, 'gothamFiles/docs/DESIGN.md');
    }
    if (['4.5', '5'].includes(step)) addUnique(files, 'gothamFiles/docs/TRACEABILITY.md');
    if (projectSkillPath) addUnique(files, projectSkillPath);
    addUnique(files, 'project-status.yml');
  } else {
    const map = {
      discovery: ['project-status.yml', 'gothamFiles/docs/CONSTRAINTS.md', 'gothamFiles/docs/NFR.md'],
      prd: ['project-status.yml', 'gothamFiles/docs/FEATURE_LIST.md', 'gothamFiles/docs/NFR.md'],
      architecture: [
        'project-status.yml',
        'gothamFiles/docs/NFR.md',
        'gothamFiles/docs/CONSTRAINTS.md',
        '.cursor/skills/alfred/engineering-gates.md',
      ],
      design_system: ['gothamFiles/docs/CONSTRAINTS.md', 'gothamFiles/docs/ARCHITECTURE.md', 'project-status.yml'],
      production_readiness: [
        'gothamFiles/docs/NFR.md',
        'gothamFiles/docs/ARCHITECTURE.md',
        'gothamFiles/docs/PRODUCTION-READINESS.md',
        'project-status.yml',
      ],
    };
    for (const p of map[phase] ?? ['project-status.yml']) addUnique(files, p);
    if (phase === 'architecture' && fid) {
      const prd = findPrdPath(fid);
      if (prd) addUnique(files, relPath(prd));
    }
  }

  if (detectMode() === 'RETROFIT') addUnique(files, 'gothamFiles/docs/PROJECT-CONTEXT.md');

  const cap = maxContextFiles(readAlfredConfig());
  return files.slice(0, cap);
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
  for (const d of ['src', 'apps', 'lib', 'server', 'api', 'routes', 'handlers']) {
    walkSource(join(root, d), out);
  }
  if (out.length === 0 && existsSync(join(root, 'package.json'))) {
    walkSource(root, out, 0);
  }
  return out;
}

export function parseOpenApiPaths(yamlPath) {
  if (!yamlPath || !existsSync(yamlPath)) return [];
  return parseOpenApiPathsFromText(readFileSync(yamlPath, 'utf8'));
}

export function parseOpenApiPathsFromText(text) {
  const paths = [];
  for (const m of text.matchAll(/^  (\/[^\s:#]+):\s*$/gm)) paths.push(m[1]);
  return paths;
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

/** Dangerous migration patterns — engineering-gates §9. */
export function scanMigrationSafety() {
  const hits = [];
  const dirs = ['migrations', 'db/migrations', 'prisma/migrations', 'supabase/migrations'];
  const patterns = [
    { re: /DROP\s+TABLE/i, msg: 'DROP TABLE — irreversible' },
    { re: /ADD\s+COLUMN[^;]+NOT\s+NULL(?![^;]*DEFAULT)/i, msg: 'NOT NULL without DEFAULT' },
    { re: /DROP\s+COLUMN/i, msg: 'DROP COLUMN — data loss risk' },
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
  const missing = [];
  for (const p of paths) {
    let found = false;
    for (const file of sources) {
      if (routePathReferenced(p, readFileSync(file, 'utf8'))) {
        found = true;
        break;
      }
    }
    if (!found) missing.push(p);
  }
  return { ok: missing.length === 0, missing, paths };
}

export function writePreflight(payload) {
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'preflight.json'), JSON.stringify(payload, null, 2));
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
  const projectType = yamlNestedVal(statusText, 'project', 'type') ?? '';
  const needsE2e = projectType === 'web-app';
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
      if (!/approved/i.test(body)) {
        push(items, 'fail', `${fid}: approval file must contain "approved"`);
      }
    }
    if (!traceabilityCoversFeature(fid)) {
      push(items, 'fail', `${fid}: TRACEABILITY.md missing rows for all ACs — engineering-gates.md §5`);
    }
  }
}

export function runCaveInspection(status, options = {}) {
  const { full = false } = options;
  const caveLastPath = join(root, 'gothamFiles/.gate/cave-last.json');
  const fingerprint = hashText(status.text);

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
    const secQ = validateSecurityDocQuality(join(root, 'gothamFiles/docs/SECURITY.md'));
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
  }
  if (nfrHasNumericTargets() && !observabilityHasSlos()) {
    push(items, 'fail', 'NFR has numeric targets but OBSERVABILITY.md missing ## SLOs (engineering-gates.md §7)');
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
    }
    if (!prdHasSecurity(prd)) {
      push(items, 'fail', `${f.id}: PRD security section missing or blank`);
    }
    if (f.risk === 'high' && !spikePath(f.id) && !f.flags.spike) {
      push(items, 'fail', `${f.id}: risk high but no spike doc or spike flag`);
    }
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

  const config = readAlfredConfig();
  const { text, phase, feature, caveInspection } = status;
  const activeFeature = optFeature ?? feature;

  pushPreBuildPhaseGates(phase, text, items);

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
    const manifest = parseSkillManifest();
    if (!manifest?.approved) {
      push(items, 'fail', 'Skill manifest not approved — cannot build in feature_loop');
    }
    const envManifest = parseEnvironmentManifest();
    if (!envManifest?.approved) {
      push(items, 'fail', 'Environment manifest not approved — run environment-procurement.md after skills');
    }
    // Skip DESIGN_SYSTEM.md check for non-UI project types (api, cli, library, mobile-backend)
    // and when design_system.status is explicitly "skipped" by Alfred
    const nonUiTypes = new Set(['api', 'cli', 'library', 'mobile-backend']);
    const designSkipped =
      status.designSystemStatus === 'skipped' || nonUiTypes.has(status.projectType ?? '');
    if (phase === 'feature_loop' && status.designSystemStatus !== 'done' && !designSkipped) {
      if (!existsSync(join(root, 'gothamFiles/docs/DESIGN_SYSTEM.md'))) {
        push(items, 'fail', 'DESIGN_SYSTEM.md missing before feature_loop');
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

  if (phase === 'production_readiness') {
    if (!existsSync(join(root, 'gothamFiles/docs/PRODUCTION-READINESS.md'))) {
      push(items, 'concern', 'Production readiness audit not run — Alfred should suggest this before post_ship');
    }
  }

  if (phase === 'post_ship') {
    pushPostShipSolsticeGates(text, items, config);
  }

  const postShipStatus = yamlNestedVal(text, 'post_ship', 'status');
  if (postShipStatus === 'done' || postShipStatus === 'in_progress') {
    pushPostShipSolsticeGates(text, items, config);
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
        const plan = tasksCoverAcceptanceCriteria(feature);
        if (!plan.ok) {
          push(
            items,
            'fail',
            `${feature}: plan-check before backend — cover ACs in tasks: ${plan.missing.slice(0, 5).join(', ')}`
          );
        }
      }
    }
    if (next.step === '1' && yamlBoolInFeature(text, feature, 'design') && !requirementsClarityPass(text, feature)) {
      push(items, 'concern', `${feature}: requirements_clarity not pass — 5-bullet reflect-back at sub-step 0`);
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
        const receipt = validateReceiptEvidence();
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
    }
    if (needsVerify) {
      const ctx = checkContext7Stamp();
      if (!ctx.ok) {
        push(items, 'concern', `Context7 stamp — ${ctx.message}`);
      }
      const dxCommands = parseDxSetupVerifyCommands(root);
      if (dxCommands) {
        for (const [name, cmd] of Object.entries(dxCommands)) {
          const r = runVerifyCommand(root, cmd);
          if (r.status !== 0) {
            push(items, 'fail', `DX verify ${name} failed (${cmd}) — fix before proceeding`);
          }
        }
      } else if (existsSync(join(root, 'package.json'))) {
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
          // ponytail: do not forward --silent — eslint/tsc/vitest reject it under pnpm/yarn
          const extra =
            testArgs.length > 0 ? (pm === 'npm' ? ['--', ...testArgs] : [...testArgs]) : [];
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

/** Minimal TOML scalar parser — team overrides only (ponytail: no dependency). */
export function readAlfredConfig() {
  const merged = {};
  for (const rel of ['gothamFiles/.alfred/custom.toml', 'gothamFiles/.alfred/custom.user.toml']) {
    const p = join(root, rel);
    if (!existsSync(p)) continue;
    const text = readFileSync(p, 'utf8');
    for (const line of text.split('\n')) {
      const m = line.match(/^\s*([a-z_][a-z0-9_]*)\s*=\s*("([^"]*)"|'([^']*)'|(\S+))/i);
      if (!m) continue;
      merged[m[1]] = m[3] ?? m[4] ?? m[5] ?? '';
    }
  }
  return merged;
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

const SECRET_PATTERNS = [
  /sk_live_[a-zA-Z0-9]+/,
  /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bghp_[a-zA-Z0-9]{20,}\b/,
];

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
    const needle = (ac.text ?? '').toLowerCase().slice(0, 48);
    const hit = data.tasks.some((t) => {
      if (String(t.ac) === String(ac.num)) return true;
      const title = t.title ?? '';
      if (new RegExp(`\\bAC[-_\\s]?${ac.num}\\b`, 'i').test(title)) return true;
      if (needle && title.toLowerCase().includes(needle)) return true;
      return false;
    });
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

export function runFeatureConverge(fid, statusText) {
  const items = [];
  const push = (level, message) => items.push({ level, message });
  const track = statusText.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  if (track === 'bat-signal') {
    return { verdict: 'PASS', items: [], scope: 'converge', feature: fid, complete: true, gaps: [] };
  }
  if (!yamlBoolInFeature(statusText, fid, 'code_review')) {
    push('concern', `${fid}: code_review not true — complete sub-step 4.5 before converge`);
  }
  const req = runRequirementsCheck(fid, statusText);
  for (const i of req.items.filter((x) => x.level === 'fail')) items.push(i);
  const design = runDesignGate(fid, statusText);
  for (const i of design.items) items.push(i);
  const config = readAlfredConfig();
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
  for (const i of constitution.items.filter((x) => x.level === 'fail')) items.push(i);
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

export function writeGateArtifact(name, fid, result) {
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  const file = fid ? `${fid}-${name}.json` : `${name}.json`;
  writeFileSync(join(dir, file), JSON.stringify({ ...result, at: new Date().toISOString() }, null, 2));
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
  };
  if (!existsSync(p)) return empty;
  try {
    return { ...empty, ...JSON.parse(readFileSync(p, 'utf8')) };
  } catch {
    return empty;
  }
}

export function writeSessionState(patch) {
  const prev = readSessionState();
  const payload = { ...prev, ...patch, at: new Date().toISOString() };
  writeFileSync(SESSION_STATE_PATH(), JSON.stringify(payload, null, 2));
  return payload;
}

export function updateSessionState(phase, feature, subStep) {
  const prev = readSessionState();
  const samePatrol = phase === prev.last_phase && feature === prev.last_feature;
  const payload = {
    last_phase: phase ?? prev.last_phase,
    last_feature: feature ?? prev.last_feature,
    last_sub_step: subStep ?? prev.last_sub_step,
    sub_step_count: samePatrol
      ? (prev.sub_step_count ?? 0) + (subStep !== prev.last_sub_step ? 1 : 0)
      : 0,
    context_bytes: samePatrol ? (prev.context_bytes ?? 0) : 0,
    rotate_pending: samePatrol ? (prev.rotate_pending ?? false) : false,
    at: new Date().toISOString(),
  };
  writeFileSync(SESSION_STATE_PATH(), JSON.stringify(payload, null, 2));
  return payload;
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

function phaseIsDone(statusText, phase) {
  return phaseField(statusText, phase, 'status') === 'done';
}

export { phaseIsDone };

/** Enforce discovery → prd → architecture → feature_loop (Fox Gatekeeper). */
export function pushPreBuildPhaseGates(phase, statusText, items) {
  const openQs = getAllOpenQuestions(statusText);
  if (openQs.length > 0) {
    push(
      items,
      'fail',
      `${openQs.length} open question(s) unresolved — resolve gothamFiles/docs/OPEN_QUESTIONS.md before PRD or build`
    );
  }
  if (!existsSync(join(root, 'gothamFiles/docs/FEATURE_LIST.md'))) {
    push(items, 'fail', 'FEATURE_LIST.md missing — complete discovery first (normalize Bruce input into F1 foundation + F2… product features)');
  }

  if (['prd', 'architecture', 'feature_loop', 'design_system'].includes(phase)) {
    if (!phaseIsDone(statusText, 'discovery')) {
      push(items, 'fail', 'phases.discovery.status must be done before PRD or build');
    }
  }
  if (['architecture', 'feature_loop', 'design_system'].includes(phase)) {
    if (!phaseIsDone(statusText, 'prd')) {
      push(items, 'fail', 'phases.prd.status must be done — write PRDs for all features before architecture/build');
    }
  }
  if (phase === 'feature_loop' || phase === 'design_system') {
    if (!phaseIsDone(statusText, 'architecture')) {
      push(items, 'fail', 'phases.architecture.status must be done before feature_loop');
    }
    for (const doc of [
      'ARCHITECTURE.md',
      'DATABASE.md',
      'DX_SETUP.md',
      'CICD.md',
      'OBSERVABILITY.md',
      'SECURITY.md',
      'TEST_STRATEGY.md',
    ]) {
      if (!existsSync(join(root, 'gothamFiles/docs', doc))) {
        push(items, 'fail', `${doc} missing — complete architecture before scaffold (F1 is first build feature)`);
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
  if (yamlBoolInFeature(statusText, prior, 'demo_approved')) return;
  const mode = statusText.match(/^mode:\s*(\S+)/m)?.[1] ?? detectMode();
  if (mode === 'RETROFIT') {
    push(items, 'concern', `${fid}: ${prior} not demo_approved — confirm RETROFIT status before building ${fid}`);
    return;
  }
  push(items, 'fail', `${fid}: ${prior} must be demo_approved before starting ${fid}`);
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
  const warnAt = configInt(config, 'context_warn_tokens', 70_000);
  const rotateAt = configInt(config, 'context_rotate_tokens', 80_000);
  let signal = 'OK';
  if (tokens >= rotateAt) signal = 'ROTATE';
  else if (tokens >= warnAt) signal = 'WARN';
  return { signal, tokens, bytes: contextBytes, warn_at: warnAt, rotate_at: rotateAt };
}

export function recordContextBytes(deltaBytes = 0, options = {}) {
  const reset = options.reset === true;
  const prev = readSessionState();
  const nextBytes = reset ? 0 : Math.max(0, (prev.context_bytes ?? 0) + Math.max(0, deltaBytes));
  return writeSessionState({
    context_bytes: nextBytes,
    rotate_pending: reset ? false : prev.rotate_pending,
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
  writeFileSync(STUCK_PATH(), JSON.stringify(payload, null, 2));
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
  });

  if (projectType === 'library' || /\b(npm package|publishable library|sdk package)\b/.test(corpus)) {
    return base('library', {
      phase_chain: ['discovery', 'prd', 'architecture', 'feature_loop'],
      requires_design_system: false,
      requires_auth_feature: false,
      baseline_features: [],
    });
  }
  if (projectType === 'cli' || /\b(cli tool|command.?line|terminal app)\b/.test(corpus)) {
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

/** Platform baseline gaps — auth, RBAC, design_system for profile */
export function scanPlatformBaselineGaps(statusText) {
  const nfr = readGothamDoc('NFR.md');
  const constraints = readGothamDoc('CONSTRAINTS.md');
  const featureList = readGothamDoc('FEATURE_LIST.md');
  const desc = statusText.match(/^\s+description:\s*"?([^"\n]+)/m)?.[1] ?? '';
  const corpus = `${desc}\n${constraints}\n${featureList}`;
  const profile = inferWorkflowProfile({ statusText, description: desc, constraints, nfr, featureList });
  const gaps = [];

  if (profile.requires_auth_feature && featureList && !featureListHasAuth(featureList)) {
    gaps.push(
      `Platform baseline (${profile.profile}): FEATURE_LIST needs auth feature (login, forgot password, session) — or NFR Authentication: none + OUT_OF_SCOPE rationale`
    );
  }
  if (briefImpliesRoles(corpus) && featureList && !featureListHasRbac(featureList)) {
    gaps.push('Roles/permissions in brief but no RBAC/admin feature in FEATURE_LIST');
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

  return { gaps: gaps.slice(0, 5), profile };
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
    checklistItem('discovery.baseline_pass', 'Platform baseline pass (auth/RBAC if profile requires)', yamlProfile || profile.requires_auth_feature === false || featureListHasAuth(featureList)),
    checklistItem('discovery.done', 'Discovery phase complete', phaseIsDone(statusText, 'discovery'))
  );
  items.push(
    checklistItem('prd.done', 'PRDs for all features', phaseIsDone(statusText, 'prd')),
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
    checklistItem('architecture.done', 'Architecture docs + cave PASS', phaseIsDone(statusText, 'architecture'))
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

export function detectParallelOpportunity(statusText, phase) {
  if (phase !== 'architecture' && phase !== 'feature_loop' && phase !== 'prd') return null;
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
  const lines = ['# Project Context', '', '> Fox-generated — conventions for agents. Regenerate: Fox `--context --force`.', ''];
  if (existsSync(join(root, 'package.json'))) {
    try {
      const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
      lines.push(`**Package:** ${pkg.name ?? 'app'} · scripts: ${Object.keys(pkg.scripts ?? {}).join(', ') || 'none'}`);
    } catch {
      lines.push('**Package:** package.json present (parse failed)');
    }
  }
  const roots = ['src', 'apps', 'packages', 'lib', 'tests', 'test', '__tests__'].filter((d) =>
    existsSync(join(root, d))
  );
  lines.push(`**Layout:** ${roots.join(', ') || 'root-level sources'}`);
  if (existsSync(join(root, '.github/workflows'))) lines.push('**CI:** GitHub Actions');
  if (existsSync(join(root, 'Dockerfile'))) lines.push('**Deploy:** Dockerfile present');
  const constraints = join(root, 'gothamFiles/docs/CONSTRAINTS.md');
  if (existsSync(constraints)) {
    const c = readFileSync(constraints, 'utf8').split('\n').slice(0, 15).join('\n');
    lines.push('', '## Locked constraints (excerpt)', c);
  }
  lines.push('', '## Agent rules', '- Ponytail — minimal diff', '- Gates — yaml must match disk', '- Bruce approves demos only');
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
  if (configFlag(config, 'loop_same_chat', true) && (contextQuality === 'PEAK' || contextQuality === 'GOOD')) {
    return false;
  }
  return contextQuality === 'DEGRADING' || contextQuality === 'POOR';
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
  if (orient.new_chat_required) alfred.push('Fresh patrol — new chat; @preflight.json + STATE.md only');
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

export function gitAvailable() {
  return spawnSync('git', ['rev-parse', '--git-dir'], { cwd: root, encoding: 'utf8' }).status === 0;
}

/** Superpowers-style isolated worktree — Fox prepares when Robin auto-dispatches. */
export function prepareRobinWorktree(robin, fid, config) {
  if (!configFlag(config, 'robin_worktrees', true)) return null;
  if (!gitAvailable() || !robin || !fid) return null;

  const branch = `alfred/${String(robin).toLowerCase()}-${fid}`.replace(/[^a-z0-9/_-]/gi, '-');
  const wtPath = join(WORKTREE_ROOT(), `${robin}-${fid}`);
  mkdirSync(WORKTREE_ROOT(), { recursive: true });

  if (existsSync(wtPath)) {
    return { path: relPath(wtPath), branch, existing: true };
  }

  let r = spawnSync('git', ['worktree', 'add', '-b', branch, wtPath, 'HEAD'], {
    cwd: root,
    encoding: 'utf8',
  });
  if (r.status !== 0) {
    spawnSync('git', ['branch', '-D', branch], { cwd: root, encoding: 'utf8' });
    r = spawnSync('git', ['worktree', 'add', '-b', branch, wtPath, 'HEAD'], { cwd: root, encoding: 'utf8' });
  }
  if (r.status !== 0) return null;
  return { path: relPath(wtPath), branch, existing: false };
}

export function mergeRobinWorktree(robin, fid, deliverableRel) {
  const wtPath = join(WORKTREE_ROOT(), `${robin}-${fid}`);
  if (!existsSync(wtPath) || !deliverableRel) return { ok: false, reason: 'no worktree or deliverable' };

  const from = join(wtPath, deliverableRel);
  const to = join(root, deliverableRel);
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
  const branch = `alfred/feature-${fid}`.replace(/[^a-z0-9/_-]/gi, '-');
  const wtPath = join(WORKTREE_ROOT(), `feature-${fid}`);
  mkdirSync(WORKTREE_ROOT(), { recursive: true });
  if (existsSync(wtPath)) return { path: relPath(wtPath), branch, existing: true };
  let r = spawnSync('git', ['worktree', 'add', '-b', branch, wtPath, 'HEAD'], { cwd: root, encoding: 'utf8' });
  if (r.status !== 0) {
    spawnSync('git', ['branch', '-D', branch], { cwd: root, encoding: 'utf8' });
    r = spawnSync('git', ['worktree', 'add', '-b', branch, wtPath, 'HEAD'], { cwd: root, encoding: 'utf8' });
  }
  if (r.status !== 0) return null;
  return { path: relPath(wtPath), branch, existing: false };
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

export function superpowersSkillsForOrient(phase, subStep, config) {
  const bundle = configFlag(config, 'superpowers_bundle', true);
  const strict = configFlag(config, 'superpowers_strict', true);
  if (!bundle && !strict) return [];
  if (phase !== 'feature_loop') return [];
  const step = String(subStep ?? '');
  const skills = ['verification-before-completion', 'test-driven-development'];
  if (['3', '4', '4.5'].includes(step)) skills.push('systematic-debugging');
  if (step === '4' || step === '5') skills.push('finishing-a-development-branch');
  return [...new Set(skills)];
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
  for (const f of sources.slice(0, 80)) {
    const rel = relPath(f);
    const top = rel.split('/')[0];
    domains[top] = (domains[top] ?? 0) + 1;
  }
  const lines = [
    '# Codebase map',
    '',
    `> Fox-generated ${new Date().toISOString().slice(0, 10)} — Alfred uses on explore/retrofit.`,
    '',
    '## Layout density',
    ...Object.entries(domains).map(([k, v]) => `- \`${k}/\` — ${v} source files sampled`),
    '',
    '## Project context',
    ctx.trim() || '(run Fox --context)',
    '',
    '## Standards',
    std.trim() || '(run Fox --discover-standards)',
  ];
  mkdirSync(join(root, 'gothamFiles/docs'), { recursive: true });
  writeFileSync(out, `${lines.join('\n')}\n`);
  return { action: 'written', path: relPath(out), domains };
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
  writeFileSync(p, JSON.stringify({ ...result, at: new Date().toISOString() }, null, 2));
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
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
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
    writeFileSync(HEADLESS_PATH(), JSON.stringify(state, null, 2));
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
  writeFileSync(HEADLESS_PATH(), JSON.stringify(state, null, 2));
  const wave = buildWavePayloads({ text: status.text, phase: status.phase, feature: fid }, sub.step, {
    auto_dispatch: true,
  });
  return {
    ok: true,
    state,
    dispatch: wave?.waves?.[0]?.dispatch ?? null,
    story: nextTask ? relPath(storyShardPath(fid, nextTask.id)) : null,
  };
}

export function writeIdeRules() {
  const stub = join(root, '.cursor/skills/alfred/templates/alfred-project.mdc.stub');
  const dest = join(root, '.cursor/rules/alfred-project.mdc');
  const content = existsSync(stub)
    ? readFileSync(stub, 'utf8')
    : `---
description: Alfred project context
alwaysApply: true
---
# Alfred — read gothamFiles/specs/ and CONSTRAINTS.md before coding.
`;
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, content);
  return relPath(dest);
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

const SKILL_DEFAULT_PACKAGES = {
  design: 'nextlevelbuilder/ui-ux-pro-max-skill@ui-ux-pro-max',
  design_craft: 'pbakaus/impeccable@impeccable',
  accessibility: 'wshobson/agents@wcag-audit-patterns',
  react: 'vercel-labs/agent-skills@vercel-react-best-practices',
  nextjs: 'vercel-labs/agent-skills@vercel-react-best-practices',
};

const HINT_TO_SKILL_LAYER = {
  react: 'frontend',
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
  sqlalchemy: 'database',
  vitest: 'testing',
  jest: 'testing',
  playwright: 'testing',
  pytest: 'testing',
  openapi: 'backend',
  'ui-ux-pro-max': 'design',
  impeccable: 'design_craft',
  wcag: 'accessibility',
  tdd: 'process',
};

/** Stack + profile → layers Alfred must `npx skills find` before feature_loop */
export function inferSkillProcurementPlan(statusText = '') {
  const constraints = readGothamDoc('CONSTRAINTS.md');
  const nfr = readGothamDoc('NFR.md');
  const featureList = readGothamDoc('FEATURE_LIST.md');
  const desc = statusText.match(/^\s+description:\s*"?([^"\n]+)/m)?.[1] ?? '';
  const corpus = `${constraints}\n${statusText}`.toLowerCase();
  const preset = applyStackPreset(constraints);
  const profile = inferWorkflowProfile({ statusText, description: desc, constraints, nfr, featureList });
  const layerMap = new Map();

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

  const constraintRules = [
    [/\b(next\.?js|app router)\b/i, 'frontend', 'nextjs'],
    [/\breact\b/i, 'frontend', 'react'],
    [/\b(express|fastify|hono|nestjs)\b/i, 'backend', 'express'],
    [/\b(fastapi|django|flask|rails)\b/i, 'backend', 'fastapi'],
    [/\b(drizzle|prisma|typeorm)\b/i, 'database', 'drizzle'],
    [/\b(vitest)\b/i, 'testing', 'vitest'],
    [/\b(jest)\b/i, 'testing', 'jest'],
    [/\b(playwright|cypress)\b/i, 'testing', 'playwright'],
    [/\b(pytest)\b/i, 'testing', 'pytest'],
  ];
  for (const [re, layer, query] of constraintRules) {
    if (re.test(corpus)) addLayer(layer, query, SKILL_DEFAULT_PACKAGES[query], 'constraints');
  }

  const uiProfile =
    profile.requires_design_system === true || profile.requires_design_system === 'optional';
  if (uiProfile) {
    addLayer('design', 'ui-ux-pro-max', SKILL_DEFAULT_PACKAGES.design, 'profile');
    addLayer('design_craft', 'impeccable', SKILL_DEFAULT_PACKAGES.design_craft, 'profile');
    addLayer('accessibility', 'wcag', SKILL_DEFAULT_PACKAGES.accessibility, 'profile');
    addLayer('performance', 'web vitals', null, 'profile');
  }
  addLayer('process', 'tdd', null, 'default');

  return {
    preset: preset?.preset ?? null,
    stack_known: constraints.trim().length >= 40,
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

/** Scan workspace MCP tool descriptors when Cursor exposes mcps/ in project root. */
export function detectWorkspaceMcps() {
  const mcpsDir = join(root, 'mcps');
  if (!existsSync(mcpsDir)) return [];
  return readdirSync(mcpsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
}

function mcpDetected(servers, patterns) {
  const hay = servers.join(' ').toLowerCase();
  return patterns.some((p) => hay.includes(p.toLowerCase()));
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
  const items = [];

  items.push(
    environmentItem('alfred.core', {
      category: 'alfred',
      name: 'Alfred skill, Ponytail, hooks, Bat-computer scripts',
      install: 'alfred',
      notes: 'node .cursor/skills/alfred/install.mjs --install',
    }),
    environmentItem('rules.ponytail', {
      category: 'rules',
      name: 'Ponytail rule (.cursor/rules/ponytail.mdc)',
      install: 'alfred',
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
    environmentItem('mcp.context7', {
      category: 'mcp',
      name: 'Context7 — current library docs',
      install: 'bruce_manual',
      bruce_steps: 'Cursor Settings → MCP → enable Context7 plugin/server',
      notes: 'See context7.md — mandatory for stack work',
    })
  );

  const hasTailwind = /\b(tailwind|@tailwindcss)\b/i.test(corpus);
  if (hasTailwind) {
    items.push(
      environmentItem('rules.tailwind', {
        category: 'rules',
        name: 'Tailwind v4 design rule (.cursor/rules/tailwind-design.mdc)',
        required: false,
        install: 'alfred',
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

  const detected = {
    context7: mcpDetected(mcpServers, ['context7']),
    browser: mcpDetected(mcpServers, ['browser', 'cursor-ide-browser']),
    gitlab: mcpDetected(mcpServers, ['gitlab']),
    shadcn: mcpDetected(mcpServers, ['shadcn']),
    figma: mcpDetected(mcpServers, ['figma']),
  };

  return {
    preset: preset?.preset ?? null,
    profile: profile.profile,
    stack_known: stackKnown,
    skill_approved: skillApproved,
    ready: stackKnown && skillApproved,
    mcp_servers: mcpServers,
    mcp_detected: detected,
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
    `**MCP detected in workspace:** ${plan.mcp_servers.length ? plan.mcp_servers.join(', ') : 'none (mcps/ not in project — Bruce confirms in Cursor Settings)'}`,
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
    description: `Kickoff research — ${lane}`,
    prompt: [
      'Alfred research Robin — Batman ops. Fresh context.',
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
    tasks.push({ id: `T${n}`, title: m[1].trim(), passes: false });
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
  const existing = readFeatureTasks(fid);
  if (existing?.tasks?.length) {
    for (const t of tasks) {
      const prev = existing.tasks.find((x) => x.id === t.id || x.title === t.title);
      if (prev?.passes) t.passes = true;
    }
  }
  const payload = { feature: fid, at: new Date().toISOString(), tasks };
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeFileSync(featureTasksPath(fid), JSON.stringify(payload, null, 2));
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

export function markFeatureTaskPass(fid, taskId) {
  const data = readFeatureTasks(fid);
  if (!data) return false;
  const t = data.tasks.find((x) => x.id === taskId);
  if (!t) return false;
  t.passes = true;
  data.at = new Date().toISOString();
  writeFileSync(featureTasksPath(fid), JSON.stringify(data, null, 2));
  return true;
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

export function buildConventionalCommitMessage({ type, scope, description, body, footers = [], breaking = false }) {
  const safeType = CONVENTIONAL_COMMIT_TYPES.has(type) ? type : 'chore';
  const scopePart = scope ? `(${scope})` : '';
  const bang = breaking ? '!' : '';
  const header = `${safeType}${scopePart}${bang}: ${sanitizeCommitDescription(description)}`;
  const parts = [header];
  if (body?.trim()) parts.push('', body.trim());
  for (const footer of footers) {
    if (footer?.trim()) parts.push('', footer.trim());
  }
  return parts.join('\n');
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
  // build/output dirs — never auto-commit (pnpm build leaves these dirty)
  if (/(^|\/)(dist|build|\.next|coverage|node_modules)(\/|$)/.test(norm)) return false;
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
  const description = taskTitle ? taskTitle.replace(/^AC \d+:\s*/i, '').trim() : `${taskId} complete`;
  const body = [`Task: ${taskId}`, `Feature: ${feature}`, 'Alfred: auto-commit per task'].join('\n');
  const footers = [`Refs: ${feature}/${taskId}`];
  const message = buildConventionalCommitMessage({ type, scope, description, body, footers });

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
  writeFileSync(join(root, 'gothamFiles/.gate/last-commit.json'), JSON.stringify(payload, null, 2));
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
  return configFlag(config, 'wave_executor', true);
}

export function shouldAutoWave(config, waveOpportunity, complexity = 'standard') {
  if (!waveOpportunity) return false;
  return parallelDispatchEnabled(config, complexity).wave;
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

  const waves = pending.map((task, idx) => {
    const storyRel = compileStoryShard(fid, task.id);
    return {
    id: `W${idx + 1}`,
    task_id: task.id,
    sequential: true,
    story_shard: storyRel,
    dispatch: {
      subagent_type: 'generalPurpose',
      readonly: false,
      description: `${fid} ${task.id} wave sub-${step}`,
      prompt: [
        'Robin wave patrol — fresh context. Alfred main thread merges receipt only. Do not rely on chat history.',
        `@${patrol}`,
        storyRel ? `@${storyRel}` : '',
        `FILES: ${pf.map((f) => `@${f}`).join(' ')}`,
        execRel ? `@${execRel}` : '',
        oaRel ? `@${oaRel}` : '',
        `MISSION: ${mission}`,
        `TASK: ${task.id} — ${task.title}`,
        `DELIVERABLE: ${layerPath}`,
        'STOP WHEN: task scope done + lint-clean',
        'DO NOT: edit project-status.yml; no yaml flags; ponytail diff only',
        'RETURN: Done: [one line] · Files: [comma paths]',
      ]
        .filter(Boolean)
        .join('\n'),
    },
  };
  });

  const payload = {
    at: new Date().toISOString(),
    feature: fid,
    sub_step: step,
    pending_count: pending.length,
    auto_dispatch: autoDispatch,
    alfred_role:
      'Dispatch one Task per wave entry in order; after each completes run Fox --tasks --pass TASK_ID (auto-commit when enabled); main thread Receipt ≤4 lines only.',
    alfred_line: autoDispatch
      ? `Wave patrol — ${pending.length} fresh Task(s) for sub-step ${step} (${pending.map((t) => t.id).join(', ')})`
      : `Wave ready — ${pending.length} task(s) in fresh Task context. Proceed with wave patrol?`,
    waves,
    path: relPath(wavePath(fid)),
  };

  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeFileSync(wavePath(fid), JSON.stringify(payload, null, 2));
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
  const fails = items.filter((i) => i.level === 'fail').length;
  return { items, verdict: fails ? 'FAIL' : items.length ? 'CONCERNS' : 'PASS' };
}

const GUTTER_PATH = () => join(root, 'gothamFiles/.gate/gate-failures.json');
const GUARDRAILS_PATH = () => join(root, 'gothamFiles/.gate/guardrails.md');

export function recordGateFailure(message) {
  const key = hashText(message);
  let data = { failures: {} };
  const p = GUTTER_PATH();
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
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  writeFileSync(p, JSON.stringify(data, null, 2));
  if (prev.count >= 3) {
    appendGuardrail(`Repeated gate FAIL (×${prev.count}): ${message} — Fox switched to sequential patrol`);
    return { gutter: true, count: prev.count };
  }
  return { gutter: false, count: prev.count };
}

function appendGuardrail(line) {
  const p = GUARDRAILS_PATH();
  const header = '# Fox guardrails\n\n> Lessons from stuck patrols — Alfred reads before retry.\n\n';
  const body = existsSync(p) ? readFileSync(p, 'utf8') : header;
  if (body.includes(line)) return;
  writeFileSync(p, `${body.trimEnd()}\n\n- ${line}\n`);
}

export function shouldAutoRobin(config, parallel, complexity = 'standard') {
  if (!parallel) return false;
  return parallelDispatchEnabled(config, complexity).robin;
}

export function shouldAutoProceed(orient, config = {}, statusText = '') {
  if (!orient) return false;
  if (orient.stuck) return false;
  if (orient.bruce_action === 'approve' || orient.bruce_action === 'block') return false;
  if (orient.gate_verdict === 'FAIL') return false;
  const heavySub = ['3', '4', '4.5'].includes(String(orient.sub_step ?? ''));
  if (orient.gate_verdict === 'CONCERNS' && isBatLoop(config)) {
    if (heavySub || orient.phase === 'architecture') return false;
    if (['discovery', 'prd', 'architecture'].includes(orient.phase)) return false;
  }
  if (orient.context_quality === 'POOR') return false;
  const batLoop = isBatLoop(config);
  const openQs = statusText ? getAllOpenQuestions(statusText) : [];
  const preBuild =
    orient.phase === 'discovery' || orient.phase === 'prd' || orient.phase === 'architecture';
  if (preBuild) {
    if (!batLoop || !configFlag(config, 'loop_auto_discovery', true)) return false;
    if (openQs.length > 0) return false;
    if (orient.phase === 'feature_loop') return false;
    if (orient.phase === 'discovery' && statusText && !phaseIsDone(statusText, 'discovery')) {
      return true;
    }
    if (orient.phase === 'prd' && statusText && !phaseIsDone(statusText, 'prd')) {
      return phaseIsDone(statusText, 'discovery');
    }
    if (orient.phase === 'architecture' && statusText) {
      return phaseIsDone(statusText, 'discovery') && phaseIsDone(statusText, 'prd');
    }
    return true;
  }
  if (orient.phase === 'feature_loop' && statusText) {
    if (openQs.length > 0) return false;
    if (!phaseIsDone(statusText, 'architecture')) return false;
    if (phaseField(statusText, 'architecture', 'cave_inspection') !== 'pass') return false;
  }
  return orient.phase === 'feature_loop' || orient.phase === 'design_system' || orient.track === 'bat-signal';
}

export function buildDemoPack(fid, statusText) {
  const lines = [
    `# Demo pack — ${fid}`,
    '',
    `> Fox patrol summary for Master Bruce — ${new Date().toISOString()}`,
    '',
    '## Gate',
  ];
  const converge = runFeatureConverge(fid, statusText);
  lines.push(`- **Converge:** ${converge.verdict}`);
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
  return { path: relPath(out), converge: converge.verdict };
}

export function writeOrientation(payload) {
  const dir = join(root, 'gothamFiles/.gate');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'orientation.json'), JSON.stringify(payload, null, 2));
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
  writeFileSync(
    join(dir, `${fid}-analyze-cache.json`),
    JSON.stringify({ fingerprint: featureStateFingerprint(text, fid), result, at: new Date().toISOString() }, null, 2)
  );
}

export function runNpmAuditCheck() {
  return runDependencyAuditCheck();
}

export function runDependencyAuditCheck() {
  const items = [];
  const pm = detectPackageManager(root);
  if (!pm || !existsSync(join(root, 'package.json'))) return { items, verdict: 'PASS' };
  const r =
    pm === 'yarn'
      ? spawnSync('yarn', ['audit', '--level', 'high', '--json'], { cwd: root, shell: true, encoding: 'utf8' })
      : pm === 'pnpm'
        ? spawnSync('pnpm', ['audit', '--audit-level', 'high'], { cwd: root, shell: true, encoding: 'utf8' })
        : spawnSync('npm', ['audit', '--audit-level=high', '--json'], { cwd: root, shell: true, encoding: 'utf8' });
  if (r.status === 0) return { items, verdict: 'PASS' };
  if (pm === 'pnpm') {
    items.push({ level: 'concern', message: 'Fox dependency patrol — pnpm audit reported issues' });
    return { items, verdict: items.length ? 'CONCERNS' : 'PASS' };
  }
  try {
    const data = JSON.parse(r.stdout || '{}');
    const vuln = data.metadata?.vulnerabilities ?? {};
    const high = (vuln.high ?? 0) + (vuln.critical ?? 0);
    if (high > 0) {
      items.push({ level: 'concern', message: `Fox dependency patrol — ${high} HIGH/CRITICAL CVE(s) — ${pm} audit` });
    }
  } catch {
    items.push({ level: 'concern', message: `Fox dependency patrol — ${pm} audit reported issues` });
  }
  return { items, verdict: items.length ? 'CONCERNS' : 'PASS' };
}

export function runCoverageCheck(config, track = 'gotham') {
  const items = [];
  const strategy = join(root, 'gothamFiles/docs/TEST_STRATEGY.md');
  if (!existsSync(strategy) || !existsSync(join(root, 'package.json'))) return { items, verdict: 'PASS' };
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const scripts = pkg.scripts ?? {};
  let cmd = null;
  if (scripts.test?.includes('vitest')) cmd = ['test', '--', '--coverage', '--run'];
  else if (scripts.test?.includes('jest')) cmd = ['test', '--', '--coverage', '--passWithNoTests'];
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
export function spotVerifyEvidence() {
  const p = join(root, 'gothamFiles/.gate/verify-last.json');
  if (!existsSync(p)) return { ok: false, message: 'No verify evidence on file' };
  let data;
  try {
    data = JSON.parse(readFileSync(p, 'utf8'));
  } catch {
    return { ok: false, message: 'verify-last.json unreadable' };
  }
  const last = data.last ?? data.entries?.[data.entries.length - 1];
  if (!last?.claim) return { ok: false, message: 'No claim to spot-check' };
  if (!existsSync(join(root, 'package.json'))) return { ok: true, message: 'Non-Node project — skip spot-check' };

  let actual = 1;
  let cmdLabel = null;

  // ponytail: claim "verify" (and DX_SETUP) — re-run DX cmds; do not pass feature paths into pnpm -r
  if (last.claim === 'verify') {
    const dxCommands = parseDxSetupVerifyCommands(root);
    if (dxCommands) {
      actual = 0;
      const ran = [];
      for (const cmd of Object.values(dxCommands)) {
        const r = runVerifyCommand(root, cmd);
        ran.push(cmd);
        if (r.status !== 0) {
          actual = r.status ?? 1;
          break;
        }
      }
      cmdLabel = ran.join(' && ');
    } else {
      const r = runPackageScript(root, 'test', []);
      actual = r.status ?? 1;
      cmdLabel = r.cmd;
    }
  } else {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    const scriptMap = { tests: 'test', test: 'test', lint: 'lint', typecheck: 'typecheck' };
    const script = scriptMap[last.claim] ?? last.claim;
    if (!pkg.scripts?.[script]) return { ok: true, message: `No script "${script}" — skip` };
    // feature-scoped args only for non-recursive-safe single-package scripts — skip under pnpm -r
    const r = runPackageScript(root, script, []);
    actual = r.status ?? 1;
    cmdLabel = r.cmd;
  }

  const claimed = Number(last.exit ?? 0);
  const ok = actual === 0 && claimed === 0;
  if (ok) {
    last.source = 'fox_spot_verify';
    last.spot_verified_at = new Date().toISOString();
    last.spot_command = cmdLabel;
    last.code_fingerprint = computeCodeFingerprint(root);
    data.last = last;
    if (Array.isArray(data.entries) && data.entries.length) {
      data.entries[data.entries.length - 1] = last;
    }
    writeFileSync(p, JSON.stringify(data, null, 2));
  }
  return {
    ok,
    claimed,
    actual,
    claim: last.claim,
    message: ok ? 'Fox spot-check — claim verified' : `Fox spot-check FAIL — claimed exit ${claimed}, actual ${actual}`,
  };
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
  const track = status.text?.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  const fid = status.feature && status.feature !== 'null' ? status.feature : null;
  const subStep = fid ? nextFeatureSubStep(status.text, fid).step : null;
  const pf = buildPreflight(status.phase, fid, findProjectSkill(status.text), subStep, track);
  const patrol = patrolStateRel();
  const worktree =
    autoDispatch && fid ? prepareRobinWorktree(parallel.robin, fid, config) : null;
  const featureLane =
    autoDispatch && parallel.feature_lane
      ? prepareFeatureWorktree(parallel.feature_lane, config)
      : null;
  const worktreeLine = worktree
    ? `WORKTREE: ${worktree.path} — write deliverables here only; Alfred merges on review PASS`
    : null;
  return {
    at: new Date().toISOString(),
    opportunity: parallel,
    auto_dispatch: autoDispatch,
    worktree,
    feature_lane_worktree: featureLane,
    alfred_line: autoDispatch
      ? worktree
        ? `Robin ${parallel.robin} in worktree — ${parallel.task}`
        : `Robin ${parallel.robin} dispatched — ${parallel.task}`
      : `Master Bruce — ${parallel.robin} can ${parallel.task} while we continue the main loop. Proceed in parallel?`,
    robin_task: {
      subagent_type: robinAgents[parallel.robin] ?? 'generalPurpose',
      readonly: parallel.robin === 'tim',
      description: `${parallel.robin} — ${parallel.task}`,
      prompt: [
        'Robin dispatch — Batman ops. Fresh context — do not rely on chat history.',
        `@${patrol}`,
        `FILES: ${pf.map((f) => `@${f}`).join(' ')}`,
        worktreeLine,
        `MISSION: ${parallel.task}`,
        'DELIVERABLE: [path Alfred sets in mission]',
        'STOP WHEN: deliverable exists and lint-clean',
        'DO NOT: edit project-status.yml; no yaml flags; ponytail diff only',
      ]
        .filter(Boolean)
        .join('\n'),
    },
    reviewers: {
      spec: 'Check AC coverage, deliverable path, no extra scope — VERDICT PASS|FAIL',
      quality: 'Check ponytail, secrets, tests — VERDICT PASS|FAIL',
      merge_worktree: worktree ? `On dual PASS run Fox --worktree-merge --robin ${parallel.robin} --feature ${fid}` : null,
    },
  };
}

export function writeReworkCheckpoint(fid, subStep, reason = '') {
  const p = join(root, 'gothamFiles/.gate/rework.json');
  mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
  const payload = { feature: fid, sub_step: subStep, reason, at: new Date().toISOString() };
  writeFileSync(p, JSON.stringify(payload, null, 2));
  return payload;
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

export function orientationCacheValid(maxAgeMs = 120000) {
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
  data.last = data.entries[data.entries.length - 1];
  writeFileSync(p, JSON.stringify(data, null, 2));
}

function readContextFingerprintFromState() {
  const p = PATROL_STATE_PATH();
  if (!existsSync(p)) return null;
  const m = readFileSync(p, 'utf8').match(/Context fingerprint:\*\* `([a-f0-9]+)`/);
  return m ? m[1] : null;
}

export function buildOrientation(status) {
  const mode = detectMode();
  const config = readAlfredConfig();
  if (status && ['discovery', 'prd'].includes(status.phase)) {
    applyAutoGothamLiteTrack(status);
    status = readStatus() ?? status;
  }
  if (!existsSync(join(root, 'gothamFiles/.gate/alfred-lean.md'))) {
    try {
      buildLeanManifest();
    } catch {
      /* optional */
    }
  }
  if (!status) {
    return {
      at: new Date().toISOString(),
      mode,
      phase: null,
      feature: null,
      sub_step: null,
      track: 'gotham',
      complexity: 'standard',
      next: mode === 'RETROFIT' ? 'retrofit survey' : 'discovery',
      gate_verdict: 'PASS',
      bruce_action: 'none',
      fox_tasks: ['orient'],
      config,
    };
  }
  const { text, phase, feature: rawFeature } = status;
  const feature = rawFeature && rawFeature !== 'null' ? rawFeature : null;
  const track = text.match(/^\s+track:\s*(\S+)/m)?.[1] ?? 'gotham';
  const features = parseFeatures(text);
  const complexity = inferComplexity(text, features.length);
  let subStep = null;
  let next = phaseNext(phase, text);
  if (phase === 'feature_loop' && feature) {
    const n = nextFeatureSubStep(text, feature);
    subStep = n.step;
    next = n.label;
  }
  const gate = runGates({ verify: false, light: !featureLoopGateMandatory(config, phase) });
  const parallel = detectParallelOpportunity(text, phase);
  const liteHint = suggestGothamLiteTrack(root, text, features.length);
  const autoRobin = shouldAutoRobin(config, parallel, complexity);
  const robinPayloads = parallel ? buildRobinPayloads(status, { auto_dispatch: autoRobin }) : null;
  const waveOpportunity =
    feature && subStep != null && shouldUseWave(phase, subStep, feature, config, track);
  const pendingWave = feature ? (readFeatureTasks(feature)?.tasks?.filter((t) => !t.passes) ?? []) : [];
  const waveRequired =
    waveOpportunity && pendingWave.length >= 2 && configFlag(config, 'wave_auto_dispatch', true);
  const wavePayloads = waveOpportunity
    ? buildWavePayloads({ text, phase, feature }, subStep, {
        auto_dispatch: shouldAutoWave(config, true, complexity) || waveRequired,
      })
    : null;
  const waveAutoDispatch = (shouldAutoWave(config, waveOpportunity, complexity) || waveRequired) && !!wavePayloads;
  let bruceAction = 'none';
  if (phase === 'feature_loop' && feature && subStep === '5') bruceAction = 'approve';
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
  const intentDebtActive = /intent debt|demo rejected|wrong (feature|product|brief)/i.test(
    rework?.reason ?? ''
  );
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
  const discoveryCap = loopMaxDiscoveryTurns(config);
  if (
    phase === 'discovery' &&
    (session.sub_step_count ?? 0) > discoveryCap &&
    isBatLoop(config)
  ) {
    bruceAction = 'block';
  }
  if (openQuestions.length > 0 && ['prd', 'architecture', 'feature_loop', 'design_system'].includes(phase)) {
    bruceAction = 'block';
  }
  if (
    phase === 'feature_loop' &&
    (!phaseIsDone(text, 'architecture') || phaseField(text, 'architecture', 'cave_inspection') !== 'pass')
  ) {
    bruceAction = 'block';
  }
  if (phase === 'prd' && openQuestions.length > 0 && isBatLoop(config)) {
    bruceAction = 'block';
  }
  const heavySub =
    ['3', '4', '4.5'].includes(String(subStep)) || phase === 'architecture';
  if (contextQuality === 'POOR' && heavySub && isBatLoop(config)) {
    bruceAction = 'block';
  }
  const foundationDetect = feature === 'F1' ? detectExistingFoundation(root) : { ready: false, reasons: [] };
  const foundationSkip = foundationSkipEligible(text, feature, foundationDetect);
  const foxLock = isFoxLockActive(config);
  const receiptValid = validateReceiptEvidence({ context_fingerprint: computeContextFingerprint({ phase, feature, sub_step: subStep, next, gate_verdict: gate.verdict }) });
  const recommendFreshChat = shouldRecommendFreshChat(phase, feature, subStep);
  const freshPatrol = requiresFreshPatrol(phase, subStep, contextQuality, config, contextSignal.signal);
  const autoProceed = shouldAutoProceed(
    {
      phase,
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
  const constraintsText = existsSync(join(root, 'gothamFiles/docs/CONSTRAINTS.md'))
    ? readFileSync(join(root, 'gothamFiles/docs/CONSTRAINTS.md'), 'utf8')
    : '';
  const stackPreset = applyStackPreset(constraintsText);
  const contextBudget = computeContextBudget(
    {
      wave_payloads: wavePayloads,
      recommend_fresh_chat: recommendFreshChat,
      new_chat_required: freshPatrol || recommendFreshChat || contextSignal.signal === 'ROTATE',
      session_sub_step_count: session.sub_step_count,
    },
    config
  );
  const statusPath = join(root, 'project-status.yml');
  const workflowChecklist = writeWorkflowChecklistArtifact(text);
  const skillPlan = writeSkillProcurementPlanArtifact(text);
  const environmentPlan = writeEnvironmentProcurementPlanArtifact(text);
  const kickoffResearch =
    phase === 'discovery' && configFlag(config, 'kickoff_research', true)
      ? writeKickoffResearchBundle(text)
      : null;
  const planCheck =
    phase === 'feature_loop' && feature && yamlBoolInFeature(text, feature, 'tests')
      ? tasksCoverAcceptanceCriteria(feature)
      : null;
  const orientPayload = {
    at: new Date().toISOString(),
    mode,
    phase,
    feature,
    sub_step: subStep,
    track,
    complexity,
    inferred_track: track === 'bat-signal' ? 'bat-signal' : complexity === 'lite' ? 'gotham-lite' : track,
    suggested_track: liteHint.suggest ? liteHint.track : null,
    suggested_track_reasons: liteHint.reasons,
    yaml_parser: hasYamlParser(),
    feature_loop_gate: featureLoopGateMandatory(config, phase) ? 'mandatory' : 'soft',
    next: gate.verdict === 'FAIL' ? 'fix gate' : next,
    gate_verdict: gate.verdict,
    gate_issues: gate.items.slice(0, 5),
    parallel_opportunity: parallel,
    robin_payloads: robinPayloads,
    robin_auto_dispatch: autoRobin && !!parallel,
    wave_opportunity: waveOpportunity,
    wave_required: !!waveRequired,
    wave_payloads: wavePayloads,
    wave_auto_dispatch: waveAutoDispatch,
    rework: readReworkCheckpoint(),
    bruce_action: bruceAction,
    auto_proceed: autoProceed,
    fresh_patrol: freshPatrol,
    new_chat_required: freshPatrol || recommendFreshChat || contextSignal.signal === 'ROTATE',
    fox_tasks: ['orient'],
    config,
    status_mtime: existsSync(statusPath) ? statSync(statusPath).mtimeMs : null,
    session_sub_step_count: session.sub_step_count ?? 0,
    recommend_fresh_chat: recommendFreshChat,
    superpowers_strict: superpowersStrict,
    superpowers_bundle: configFlag(config, 'superpowers_bundle', true),
    superpowers_skills: superSkills,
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
    workflow_profile: workflowChecklist.profile,
    workflow_phase_chain: workflowChecklist.phase_chain,
    workflow_checklist: workflowChecklist.items,
    workflow_pending_required: workflowChecklist.pending_required,
    skill_procurement_plan: skillPlan.layers,
    skill_procurement_preset: skillPlan.preset,
    skill_procurement_plan_path: skillPlan.path,
    skill_procurement_express: skillProcurementExpressEligible(text, config),
    environment_procurement_ready: environmentPlan.ready,
    environment_procurement_plan: environmentPlan.items,
    environment_procurement_plan_path: environmentPlan.path,
    environment_mcp_detected: environmentPlan.mcp_detected,
    environment_manifest_status: yamlNestedVal(text, 'environment_manifest', 'status') ?? 'pending',
    lean_compact: configFlag(config, 'lean_compact', true),
    plan_check_required: configFlag(config, 'plan_check_required', true),
    impeccable_required: impeccableRequired(config, text),
    plan_check: planCheck,
    kickoff_research: kickoffResearch
      ? { path: kickoffResearch.path, lanes: kickoffResearch.payloads.map((p) => p.lane) }
      : null,
    kickoff_research_payloads: kickoffResearch?.payloads ?? null,
    skip_observability: !needsObservabilityStep(text, config),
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
  const norm = String(filePath ?? '').replace(/\\/g, '/');
  return (
    norm.startsWith('gothamFiles/') ||
    norm === 'project-status.yml' ||
    norm.startsWith('.cursor/') ||
    norm.startsWith('.agents/') ||
    norm.startsWith('scripts/alfred-')
  );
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

function foxFastPathBypass(status) {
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

/** Write/StrReplace preToolUse — PRD required; sub-step from nextFeatureSubStep (not yaml lies). */
export function evaluateFoxPreToolLock({ tool, path: filePath, command }) {
  const toolName = String(tool ?? '');
  const isShell = /shell|terminal|run_terminal|bash|powershell/i.test(toolName);
  const isEdit = /Write|StrReplace|EditNotebook/i.test(toolName);
  if (!isShell && !isEdit) return { permission: 'allow' };

  const status = readStatus();
  if (status && foxFastPathBypass(status)) return { permission: 'allow' };

  if (isShell) return evaluateFoxShellLock(command, status);

  const path = String(filePath ?? '').replace(/\\/g, '/');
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
