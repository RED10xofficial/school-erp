#!/usr/bin/env node
/**
 * Rendered-quality gate smoke tests — no browser dependency required.
 */
import {
  copyFileSync,
  mkdirSync,
  rmSync,
  writeFileSync,
} from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const repoRoot = join(fileURLToPath(import.meta.url), '..', '..');
const project = join(tmpdir(), `alfred-quality-smoke-${Date.now()}`);
mkdirSync(join(project, 'scripts'), { recursive: true });
for (const name of ['alfred-core.mjs', 'alfred-lib.mjs', 'alfred-fox.mjs', 'package.json']) {
  copyFileSync(join(repoRoot, 'scripts', name), join(project, 'scripts', name));
}
mkdirSync(join(project, 'src'), { recursive: true });
mkdirSync(join(project, 'gothamFiles', 'docs'), { recursive: true });
mkdirSync(join(project, 'gothamFiles', '.gate'), { recursive: true });
mkdirSync(join(project, 'gothamFiles', '.alfred'), { recursive: true });

writeFileSync(
  join(project, 'project-status.yml'),
  `version: 3
project:
  type: web-app
  track: gotham
current_phase: feature_loop
current_feature: F2
features:
  - id: F2
    risk: low
    design: true
    frontend: true
    demo_approved: false
`
);
writeFileSync(join(project, 'gothamFiles', 'docs', 'DESIGN.md'), '# Design\nTone: precise\n');
writeFileSync(
  join(project, 'gothamFiles', '.gate', 'F2-design-critique.json'),
  `${JSON.stringify({ feature: 'F2', verdict: 'PASS' }, null, 2)}\n`
);
writeFileSync(
  join(project, 'gothamFiles', '.alfred', 'custom.toml'),
  'rendered_quality_required = true\n'
);
writeFileSync(
  join(project, 'src', 'App.tsx'),
  'export function App() { return <main className="bg-surface text-foreground">Ready</main>; }\n'
);
writeFileSync(
  join(project, 'package.json'),
  `${JSON.stringify({ type: 'module', scripts: { test: 'node test-ok.mjs' } }, null, 2)}\n`
);
writeFileSync(join(project, 'package-lock.json'), '{"lockfileVersion":3}\n');
writeFileSync(join(project, 'test-ok.mjs'), 'process.exit(0);\n');
writeFileSync(join(project, 'quality-report.json'), '{"runner":"quality-smoke","exit":0}\n');
writeFileSync(join(project, 'smoke.png'), 'smoke screenshot fixture\n');
writeFileSync(
  join(project, 'rendered.json'),
  `${JSON.stringify(
    {
      source: 'quality-smoke',
      raw_artifacts: ['quality-report.json'],
      journeys: { passed: 2, total: 2 },
      accessibility: { serious: 0, critical: 0 },
      visual: { verdict: 'PASS', changed: 1, reviewed: true },
    },
    null,
    2
  )}\n`
);
writeFileSync(
  join(project, 'smoke.json'),
  `${JSON.stringify(
    { status: 'pass', ac_paths: ['AC-1'], screenshots: ['smoke.png'], source: 'quality-smoke' },
    null,
    2
  )}\n`
);

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    if (!fn()) throw new Error('assertion failed');
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  FAIL  ${name} — ${error.message}`);
  }
}

function fox(extra) {
  return spawnSync(process.execPath, ['scripts/alfred-fox.mjs', ...extra], {
    cwd: project,
    encoding: 'utf8',
    timeout: 30000,
  });
}

function libCall(expression) {
  const result = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', `import('./scripts/alfred-lib.mjs').then(m => console.log(JSON.stringify(${expression})))`],
    { cwd: project, encoding: 'utf8', timeout: 30000 }
  );
  return result.status === 0 ? JSON.parse(result.stdout) : null;
}

test('rendered evidence is accepted', () => {
  const result = fox(['--rendered-quality', '--feature', 'F2', '--input', 'rendered.json', '--json']);
  return result.status === 0 && JSON.parse(result.stdout).ok === true;
});

test('design gate accepts fresh rendered proof', () => {
  const result = fox(['--design-gate', '--feature', 'F2', '--json']);
  return result.status === 0 && JSON.parse(result.stdout).verdict === 'PASS';
});

test('smoke evidence is stamped and accepted', () => {
  const result = fox(['--smoke', '--feature', 'F2', '--input', 'smoke.json', '--json']);
  const validation = libCall(`m.validateSmokeEvidence('F2')`);
  return result.status === 0 && validation?.ok === true;
});

test('agent-reported verify requires independent spot check', () => {
  const recorded = fox([
    '--verify-evidence',
    '--feature',
    'F2',
    '--claim',
    'tests',
    '--exit',
    '0',
    '--summary',
    'pass',
  ]);
  const before = libCall('m.validateReceiptEvidence()');
  const spotted = fox(['--spot-verify', '--json']);
  const after = libCall('m.validateReceiptEvidence()');
  const ok = recorded.status === 0 && before?.ok === false && spotted.status === 0 && after?.ok === true;
  if (!ok) {
    throw new Error(
      JSON.stringify({
        recorded: recorded.status,
        before,
        spotted: { status: spotted.status, stdout: spotted.stdout, stderr: spotted.stderr },
        after,
      })
    );
  }
  return true;
});

test('fresh TDD red-green evidence is recognized', () => {
  const recorded = fox([
    '--verify-evidence',
    '--feature',
    'F2',
    '--claim',
    'tests',
    '--exit',
    '0',
    '--summary',
    'red then green',
    '--source',
    'script',
    '--tdd',
  ]);
  return recorded.status === 0 && libCall(`m.hasFreshTddEvidence('F2')`) === true;
});

test('source change invalidates rendered and smoke proof', () => {
  writeFileSync(
    join(project, 'src', 'App.tsx'),
    'export function App() { return <main className="bg-surface text-foreground">Changed</main>; }\n'
  );
  const result = fox(['--design-gate', '--feature', 'F2', '--json']);
  const smoke = libCall(`m.validateSmokeEvidence('F2')`);
  return result.status === 1 && JSON.parse(result.stdout).verdict === 'FAIL' && smoke?.ok === false;
});

rmSync(project, { recursive: true, force: true });
console.log('');
console.log(`Quality smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
