#!/usr/bin/env node
/**
 * Smoke audit — Fox Lock: PRD before code, nextFeatureSubStep, shell scaffold block.
 */
import { existsSync, mkdirSync, writeFileSync, rmSync, copyFileSync } from 'fs';
import { join } from 'path';
import { spawnSync } from 'child_process';
import { tmpdir } from 'os';
import { fileURLToPath } from 'url';

const repoRoot = join(fileURLToPath(import.meta.url), '..', '..');
const hook = join(repoRoot, 'hooks', 'alfred-pre-source.mjs');

const base = join(tmpdir(), `alfred-audit-${Date.now()}`);
mkdirSync(base, { recursive: true });

let passed = 0;
let failed = 0;

function assert(name, ok, detail = '') {
  if (ok) {
    passed++;
    console.log(`  PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

function installScripts(dir) {
  const dest = join(dir, 'scripts');
  mkdirSync(dest, { recursive: true });
  for (const name of ['alfred-lib.mjs', 'alfred-core.mjs']) {
    copyFileSync(join(repoRoot, 'scripts', name), join(dest, name));
  }
  const pkg = join(repoRoot, 'scripts', 'package.json');
  if (existsSync(pkg)) copyFileSync(pkg, join(dest, 'package.json'));
}

function runHook(cwd, payload) {
  const r = spawnSync(process.execPath, [hook], {
    cwd,
    input: JSON.stringify(payload),
    encoding: 'utf8',
    timeout: 15000,
  });
  try {
    return JSON.parse(r.stdout?.trim() || '{}').permission ?? r.stdout;
  } catch {
    return r.stdout || r.stderr;
  }
}

function writeStatus(dir, yaml) {
  writeFileSync(join(dir, 'project-status.yml'), yaml);
}

function scenario(name, setup, payload, expect) {
  const dir = join(base, name);
  mkdirSync(dir, { recursive: true });
  installScripts(dir);
  setup(dir);
  const perm = runHook(dir, payload);
  assert(name, perm === expect, `got ${perm}`);
  rmSync(dir, { recursive: true, force: true });
}

const discoveryYaml = `version: 3
project:
  track: gotham
current_phase: discovery
current_feature: null
features: []
`;

const payload = { tool_name: 'Write', tool_input: { path: 'src/a.ts' } };

scenario('planning-deny', (d) => writeStatus(d, discoveryYaml), payload, 'deny');

scenario(
  'prd-phase-deny-tests',
  (d) => writeStatus(d, discoveryYaml.replace('discovery', 'prd')),
  { tool_name: 'Write', tool_input: { path: 'src/foo.test.ts' } },
  'deny'
);

scenario(
  'bat-signal-allow',
  (d) =>
    writeStatus(
      d,
      discoveryYaml.replace('track: gotham', 'track: bat-signal')
    ),
  payload,
  'allow'
);

scenario(
  'nano-track-allow',
  (d) => writeStatus(d, discoveryYaml.replace('track: gotham', 'track: nano')),
  payload,
  'allow'
);

scenario(
  'F2-before-backend-deny',
  (d) => {
    writeStatus(
      d,
      `version: 3
project:
  track: gotham
phases:
  discovery:
    status: done
  prd:
    status: done
  architecture:
    status: done
    cave_inspection: pass
current_phase: feature_loop
current_feature: F2
features:
  - id: F2
    design: true
    openapi: true
    tests: false
`
    );
    mkdirSync(join(d, 'gothamFiles/docs/features'), { recursive: true });
    writeFileSync(join(d, 'gothamFiles/docs/features/F2-auth.md'), '# F2 PRD\n');
    writeFileSync(join(d, 'gothamFiles/docs/FEATURE_LIST.md'), '# Features\nF2 auth\n');
  },
  payload,
  'deny'
);

scenario(
  'yaml-lie-backend-deny',
  (d) => {
    writeStatus(
      d,
      `version: 3
project:
  track: gotham
phases:
  discovery:
    status: done
  prd:
    status: done
  architecture:
    status: done
    cave_inspection: pass
current_phase: feature_loop
current_feature: F2
features:
  - id: F2
    design: true
    openapi: true
    tests: false
    backend: true
`
    );
    mkdirSync(join(d, 'gothamFiles/docs/features'), { recursive: true });
    writeFileSync(join(d, 'gothamFiles/docs/features/F2-auth.md'), '# F2 PRD\n');
    writeFileSync(join(d, 'gothamFiles/docs/FEATURE_LIST.md'), '# Features\nF2\n');
    mkdirSync(join(d, 'gothamFiles/openapi'), { recursive: true });
    writeFileSync(join(d, 'gothamFiles/openapi/f2.yaml'), 'openapi: "3.0.0"\npaths: {}\n');
  },
  payload,
  'deny'
);

scenario(
  'shell-scaffold-during-prd-deny',
  (d) => writeStatus(d, discoveryYaml.replace('discovery', 'prd')),
  { tool_name: 'Shell', tool_input: { command: 'npm create vite@latest apps/web' } },
  'deny'
);

scenario(
  'gotham-docs-allow',
  (d) => writeStatus(d, discoveryYaml),
  { tool_name: 'Write', tool_input: { path: 'gothamFiles/docs/x.md' } },
  'allow'
);

scenario(
  'F1-pre-scaffold-deny',
  (d) => {
    writeStatus(
      d,
      `version: 3
project:
  track: gotham
phases:
  discovery:
    status: done
  prd:
    status: done
  architecture:
    status: done
    cave_inspection: pass
current_phase: feature_loop
current_feature: F1
features:
  - id: F1
    openapi: false
    tests: false
`
    );
    mkdirSync(join(d, 'gothamFiles/docs/features'), { recursive: true });
    writeFileSync(join(d, 'gothamFiles/docs/features/F1-foundation.md'), '# F1\n');
    writeFileSync(join(d, 'gothamFiles/docs/FEATURE_LIST.md'), '# F1 foundation\n');
  },
  { tool_name: 'Write', tool_input: { path: 'package.json' } },
  'deny'
);

rmSync(base, { recursive: true, force: true });

console.log('');
console.log(`Audit smoke: ${passed} passed, ${failed} failed`);
process.exit(failed > 0 ? 1 : 0);
