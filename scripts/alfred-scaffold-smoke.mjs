#!/usr/bin/env node
/**
 * Scaffold smoke tests — verifies every file the preset claims to emit actually appears,
 * TypeScript source files are syntactically parseable, and JSON manifests are valid.
 * No model or network required.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { spawnSync } from 'child_process';

const scaffoldScript = join(process.cwd(), 'scripts', 'alfred-scaffold.mjs');
let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    const value = fn();
    if (value === false) throw new Error('returned false');
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.log(`  FAIL  ${name} — ${err.message}`);
  }
}

function assert(value, message) {
  if (!value) throw new Error(message ?? 'assertion failed');
}

// ── Preset manifest ──────────────────────────────────────────────────────────

const PRESET = 'react-hono-drizzle-tailwind4';

const EXPECTED_FILES = [
  'package.json',
  'apps/api/package.json',
  'apps/api/src/index.ts',
  'apps/web/package.json',
  'apps/web/src/index.css',
  'apps/web/src/main.tsx',
  'apps/web/index.html',
  'packages/db/package.json',
  'packages/db/src/client.ts',
  'packages/db/src/schema.ts',
  'packages/db/drizzle.config.ts',
  'apps/api/src/db.ts',
  '.env.example',
];

// ── dry-run check ────────────────────────────────────────────────────────────

test('dry-run lists all expected files', () => {
  const result = spawnSync(
    process.execPath,
    [scaffoldScript, '--preset', PRESET, '--dry-run', '--force'],
    { encoding: 'utf8', timeout: 30000 }
  );
  assert(result.status === 0, `scaffold exited ${result.status}: ${result.stderr}`);
  const out = JSON.parse(result.stdout);
  const listed = new Set(out.results.map((r) => r.rel));
  for (const file of EXPECTED_FILES) {
    assert(listed.has(file), `dry-run missing: ${file}`);
  }
});

// ── real scaffold to temp dir ────────────────────────────────────────────────

const project = join(tmpdir(), `alfred-scaffold-smoke-${Date.now()}`);
mkdirSync(project, { recursive: true });

// Write a minimal project-status.yml so assertScaffoldAllowed can parse the project.
// We use --force to bypass gate in CI (gate requires full gothamFiles tree).
const scaffoldResult = spawnSync(
  process.execPath,
  [scaffoldScript, '--preset', PRESET, '--force'],
  { cwd: project, encoding: 'utf8', timeout: 30000 }
);

test('scaffold exits 0 with --force', () => {
  assert(scaffoldResult.status === 0, `exit ${scaffoldResult.status}: ${scaffoldResult.stderr?.trim()}`);
});

test('scaffold result JSON is valid', () => {
  const out = JSON.parse(scaffoldResult.stdout);
  assert(out.preset === PRESET, 'preset field wrong');
  assert(Array.isArray(out.results), 'results not array');
});

test('all expected files are written', () => {
  for (const file of EXPECTED_FILES) {
    assert(existsSync(join(project, file)), `missing: ${file}`);
  }
});

test('root package.json is valid JSON with workspaces', () => {
  const pkg = JSON.parse(readFileSync(join(project, 'package.json'), 'utf8'));
  assert(Array.isArray(pkg.workspaces), 'workspaces missing');
  assert(pkg.workspaces.some((w) => w.startsWith('apps/')), 'apps/ workspace missing');
  assert(pkg.workspaces.some((w) => w.startsWith('packages/')), 'packages/ workspace missing');
});

test('api package.json has hono dependency', () => {
  const pkg = JSON.parse(readFileSync(join(project, 'apps/api/package.json'), 'utf8'));
  assert(pkg.dependencies?.hono, 'hono missing from api dependencies');
});

test('web package.json has react + tailwindcss', () => {
  const pkg = JSON.parse(readFileSync(join(project, 'apps/web/package.json'), 'utf8'));
  assert(pkg.dependencies?.react, 'react missing');
  assert(pkg.devDependencies?.tailwindcss, 'tailwindcss missing');
});

test('db package.json has drizzle-orm + drizzle-kit', () => {
  const pkg = JSON.parse(readFileSync(join(project, 'packages/db/package.json'), 'utf8'));
  assert(pkg.dependencies?.['drizzle-orm'], 'drizzle-orm missing');
  assert(pkg.devDependencies?.['drizzle-kit'], 'drizzle-kit missing');
});

test('drizzle.config.ts references schema.ts', () => {
  const src = readFileSync(join(project, 'packages/db/drizzle.config.ts'), 'utf8');
  assert(src.includes('schema.ts'), 'drizzle.config.ts does not reference schema.ts');
  assert(src.includes('sqlite'), 'dialect not set');
});

test('db schema.ts defines at least one table', () => {
  const src = readFileSync(join(project, 'packages/db/src/schema.ts'), 'utf8');
  assert(src.includes('sqliteTable'), 'no sqliteTable call in schema.ts');
  assert(src.includes('export'), 'schema exports nothing');
});

test('db client.ts exports db instance', () => {
  const src = readFileSync(join(project, 'packages/db/src/client.ts'), 'utf8');
  assert(src.includes('export const db'), 'db not exported from client.ts');
  assert(src.includes('DATABASE_URL'), 'DATABASE_URL env var missing');
});

test('.env.example includes DATABASE_URL', () => {
  const env = readFileSync(join(project, '.env.example'), 'utf8');
  assert(env.includes('DATABASE_URL'), 'DATABASE_URL missing from .env.example');
});

test('api health endpoint responds with db status', () => {
  const src = readFileSync(join(project, 'apps/api/src/index.ts'), 'utf8');
  assert(src.includes('/health'), 'health endpoint missing');
  assert(src.includes('db'), 'health endpoint does not mention db');
});

// ── Optional tsc check ───────────────────────────────────────────────────────

test('TypeScript files are structurally valid (tsc --noEmit when available)', () => {
  // Write a minimal tsconfig to the project root for the check.
  writeFileSync(
    join(project, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        target: 'ESNext',
        module: 'ESNext',
        moduleResolution: 'bundler',
        strict: true,
        noEmit: true,
        jsx: 'react-jsx',
        allowImportingTsExtensions: true,
        skipLibCheck: true,
      },
      include: ['apps/**/*.ts', 'apps/**/*.tsx', 'packages/**/*.ts'],
      exclude: ['node_modules'],
    })
  );
  const tsc = spawnSync('npx', ['tsc', '--noEmit', '--skipLibCheck'], {
    cwd: project,
    encoding: 'utf8',
    timeout: 60000,
    shell: true,
  });
  // tsc will fail because node_modules are not installed — that is expected.
  // We only fail if the error is a *syntax* error (TS1005, TS1109, TS1128, etc).
  const syntaxErrors = (tsc.stdout ?? '')
    .split('\n')
    .filter((line) => /error TS1\d{3}:/.test(line));
  assert(syntaxErrors.length === 0, `TypeScript syntax errors:\n${syntaxErrors.slice(0, 5).join('\n')}`);
});

// ── idempotency check ─────────────────────────────────────────────────────────

test('second scaffold run skips existing files (idempotent)', () => {
  const result2 = spawnSync(
    process.execPath,
    [scaffoldScript, '--preset', PRESET, '--force'],
    { cwd: project, encoding: 'utf8', timeout: 30000 }
  );
  assert(result2.status === 0, `second run failed: ${result2.stderr}`);
  const out = JSON.parse(result2.stdout);
  const skipped = out.results.filter((r) => r.action === 'skip');
  assert(skipped.length === EXPECTED_FILES.length, `expected ${EXPECTED_FILES.length} skips, got ${skipped.length}`);
});

// ── cleanup ───────────────────────────────────────────────────────────────────

rmSync(project, { recursive: true, force: true });

console.log('');
console.log(`Scaffold smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
