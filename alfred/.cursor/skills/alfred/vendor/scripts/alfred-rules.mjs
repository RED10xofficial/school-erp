#!/usr/bin/env node
/**
 * Alfred rule harness — manifest-driven install, dynamic alfred-project.mdc, prune stale rules.
 * Used by install.mjs (vendor copy) and alfred-lib writeIdeRules().
 */
import { existsSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync } from 'fs';
import { join, dirname } from 'path';

const NON_UI_PROFILES = new Set([
  'api',
  'cli',
  'library',
  'firm-lite',
  'express-api',
  'fastapi-api',
]);
const UI_PROFILES = new Set(['web', 'mobile', 'saas', 'nextjs-saas', 'react-native-mobile']);

/** Managed rule filenames under .cursor/rules/ — prune anything else Alfred-owned. */
export const MANAGED_RULE_FILES = new Set([
  'ponytail.mdc',
  'alfred-voice.mdc',
  'code-structure.mdc',
  'secrets-safety.mdc',
  'gate-honesty.mdc',
  'alfred-project.mdc',
  'tailwind-design.mdc',
  'react-patterns.mdc',
  'api-contracts.mdc',
  'graphify.mdc',
]);

export const ALWAYS_RULES = [
  { id: 'ponytail', file: 'ponytail.mdc' },
  { id: 'alfred_voice', file: 'alfred-voice.mdc' },
  { id: 'code_structure', file: 'code-structure.mdc' },
  { id: 'secrets_safety', file: 'secrets-safety.mdc' },
  { id: 'gate_honesty', file: 'gate-honesty.mdc' },
];

export const CONDITIONAL_RULES = [
  {
    id: 'tailwind_design',
    file: 'tailwind-design.mdc',
    when: (ctx) => ctx.wantsTailwind,
  },
  {
    id: 'react_patterns',
    file: 'react-patterns.mdc',
    when: (ctx) => ctx.wantsReact,
  },
  {
    id: 'api_contracts',
    file: 'api-contracts.mdc',
    when: (ctx) => ctx.wantsApiContracts,
  },
  {
    id: 'graphify',
    file: 'graphify.mdc',
    template: 'graphify.mdc.stub',
    when: (ctx) => ctx.graphifyEnabled,
  },
];

function readText(root, rel) {
  const p = join(root, rel);
  return existsSync(p) ? readFileSync(p, 'utf8') : '';
}

function readTomlFlag(root, key) {
  const text = readText(root, 'alfred.toml');
  const m = text.match(new RegExp(`^\\s*${key}\\s*=\\s*(true|false)`, 'im'));
  return m ? m[1].toLowerCase() === 'true' : null;
}

function estateLooksLikeTailwind(root) {
  if (
    ['tailwind.config.js', 'tailwind.config.ts', 'tailwind.config.mjs'].some((f) =>
      existsSync(join(root, f))
    )
  ) {
    return true;
  }
  const pkgPath = join(root, 'package.json');
  if (!existsSync(pkgPath)) return false;
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    return Boolean(pkg.dependencies?.tailwindcss || pkg.devDependencies?.tailwindcss);
  } catch {
    return false;
  }
}

function corpusMentions(corpus, pattern) {
  return new RegExp(pattern, 'i').test(corpus);
}

function profileSkipsTailwind(profile) {
  if (!profile) return false;
  return NON_UI_PROFILES.has(profile);
}

function profileWantsUi(profile) {
  if (!profile) return false;
  return UI_PROFILES.has(profile);
}

function detectReact(root, corpus) {
  if (corpusMentions(corpus, '\\b(react|next\\.?js|react-native|expo|jsx|tsx)\\b')) return true;
  const pkgPath = join(root, 'package.json');
  if (!existsSync(pkgPath)) return false;
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };
    return Boolean(deps.react || deps['react-dom'] || deps.next || deps['react-native'] || deps.expo);
  } catch {
    return false;
  }
}

function detectApiStack(corpus, profile) {
  if (profile && (NON_UI_PROFILES.has(profile) || profile.includes('api'))) return true;
  return corpusMentions(
    corpus,
    '\\b(express|fastapi|openapi|rest\\s+api|graphql|nestjs|spring\\s+boot|gin\\b|fiber\\b)\\b'
  );
}

/** Build detection context for rule resolution. */
export function detectRuleContext(root, options = {}) {
  const profile = options.profile?.toLowerCase?.() ?? null;
  const constraints = readText(root, 'gothamFiles/docs/CONSTRAINTS.md');
  const status = readText(root, 'project-status.yml');
  const corpus = `${constraints}\n${status}`.toLowerCase();
  const hasTailwindEstate = estateLooksLikeTailwind(root);
  const tailwindInCorpus = corpusMentions(corpus, '\\b(tailwind|@tailwindcss)\\b');
  const skipTailwind = profileSkipsTailwind(profile);
  const wantsTailwind =
    !skipTailwind && (hasTailwindEstate || tailwindInCorpus || profileWantsUi(profile));
  const graphifyToml = readTomlFlag(root, 'graphify_enabled');
  const graphifyEnabled =
    graphifyToml === true ||
    (graphifyToml !== false && corpusMentions(corpus, '\\bgraphify\\b') && existsSync(join(root, 'graphify-out')));

  return {
    root,
    profile,
    corpus,
    constraints,
    status,
    wantsTailwind,
    wantsReact: detectReact(root, corpus) || profileWantsUi(profile),
    wantsApiContracts: detectApiStack(corpus, profile),
    graphifyEnabled,
  };
}

/** Resolve which conditional rules should be active. */
export function resolveActiveRules(ctx) {
  const always = ALWAYS_RULES.map((r) => r.id);
  const conditional = CONDITIONAL_RULES.filter((r) => r.when(ctx)).map((r) => r.id);
  return { always, conditional, all: [...always, ...conditional, 'alfred_project'] };
}

function ruleSrc(vendorRoot, skillRoot, rule) {
  if (rule.template) {
    return join(skillRoot, 'templates', rule.template);
  }
  return join(vendorRoot, rule.file);
}

function copyRule(src, dest) {
  if (!existsSync(src)) return false;
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(src, dest);
  return true;
}

function phaseSummary(statusText) {
  const phase = statusText.match(/^\s+phase:\s*(\S+)/m)?.[1];
  const feature = statusText.match(/^\s+current_feature:\s*(\S+)/m)?.[1];
  if (phase && feature) return `${phase} · ${feature}`;
  if (phase) return phase;
  return 'discovery — read CONSTRAINTS.md and preflight.json';
}

function stackSummary(constraints, profile) {
  const stackLine = constraints.match(/^##\s+Stack[^\n]*\n([\s\S]*?)(?=^##|\Z)/im)?.[1]?.trim();
  if (stackLine) {
    const first = stackLine.split('\n').find((l) => l.trim().startsWith('-'));
    if (first) return first.replace(/^\-\s*/, '').slice(0, 120);
  }
  if (profile) return `${profile} (install profile — confirm in CONSTRAINTS.md)`;
  if (constraints.trim().length > 40) return 'see gothamFiles/docs/CONSTRAINTS.md';
  return 'not locked — architecture will declare stack';
}

function graphifyHint(ctx) {
  if (ctx.graphifyEnabled) {
    return 'enabled — read `graphify-out/GRAPH_REPORT.md` before broad grep';
  }
  return 'off — standard file reads';
}

/** Generate alfred-project.mdc from stub + project state. */
export function writeAlfredProjectRule(root, options = {}) {
  const ctx = options.ctx ?? detectRuleContext(root, options);
  const stubCandidates = [
    join(root, '.cursor/skills/alfred/templates/alfred-project.mdc.stub'),
    join(options.skillRoot ?? '', 'templates/alfred-project.mdc.stub'),
  ].filter((p) => p && existsSync(p));

  const stub = stubCandidates.length
    ? readFileSync(stubCandidates[0], 'utf8')
    : `---
description: Alfred project context
alwaysApply: true
---
# Alfred project context
- Read gothamFiles/specs/ and CONSTRAINTS.md before coding.
`;

  const content = stub
    .replace('{{STACK_SUMMARY}}', stackSummary(ctx.constraints, ctx.profile))
    .replace('{{PHASE_SUMMARY}}', phaseSummary(ctx.status))
    .replace('{{GRAPHIFY_HINT}}', graphifyHint(ctx));

  const dest = join(root, '.cursor/rules/alfred-project.mdc');
  mkdirSync(dirname(dest), { recursive: true });
  writeFileSync(dest, content);
  return '.cursor/rules/alfred-project.mdc';
}

/** Remove conditional Alfred rules that are no longer active. */
export function pruneStaleRules(root, activeIds, options = {}) {
  const actions = [];
  const activeFiles = new Set(['alfred-project.mdc']);
  for (const rule of ALWAYS_RULES) activeFiles.add(rule.file);
  for (const rule of CONDITIONAL_RULES) {
    if (activeIds.includes(rule.id)) activeFiles.add(rule.file);
  }

  const rulesDir = join(root, '.cursor/rules');
  if (!existsSync(rulesDir)) return actions;

  for (const name of MANAGED_RULE_FILES) {
    if (activeFiles.has(name)) continue;
    const path = join(rulesDir, name);
    if (!existsSync(path)) continue;
    if (options.dryRun) {
      actions.push({ item: name.replace('.mdc', ''), action: 'would_prune' });
    } else {
      rmSync(path, { force: true });
      actions.push({ item: name.replace('.mdc', ''), action: 'pruned' });
    }
  }
  return actions;
}

/**
 * Install Alfred rule harness into a consumer project.
 * @param {{ root: string, vendorRoot: string, skillRoot: string, profile?: string, prune?: boolean }} opts
 */
export function installAlfredRules(opts) {
  const { root, vendorRoot, skillRoot, profile = null, prune = true } = opts;
  const ctx = detectRuleContext(root, { profile });
  const resolved = resolveActiveRules(ctx);
  const actions = [];

  for (const rule of ALWAYS_RULES) {
    const src = join(vendorRoot, rule.file);
    const dest = join(root, '.cursor/rules', rule.file);
    if (copyRule(src, dest)) {
      actions.push({ item: rule.id, action: 'installed' });
    } else {
      actions.push({ item: rule.id, action: 'skip', reason: `${rule.file} missing in vendor` });
    }
  }

  for (const rule of CONDITIONAL_RULES) {
    const dest = join(root, '.cursor/rules', rule.file);
    if (rule.when(ctx)) {
      const src = ruleSrc(vendorRoot, skillRoot, rule);
      if (copyRule(src, dest)) {
        actions.push({ item: rule.id, action: 'installed' });
      } else {
        actions.push({ item: rule.id, action: 'skip', reason: `${rule.file} stub missing` });
      }
    } else {
      if (existsSync(dest)) {
        rmSync(dest, { force: true });
        actions.push({
          item: rule.id,
          action: 'pruned',
          reason: rule.id === 'tailwind_design' ? 'no Tailwind in stack/estate' : 'not in stack profile',
        });
      } else {
        actions.push({
          item: rule.id,
          action: 'skip',
          reason: rule.id === 'tailwind_design' ? 'no Tailwind in stack/estate' : 'not applicable',
        });
      }
    }
  }

  writeAlfredProjectRule(root, { ctx, skillRoot });
  actions.push({ item: 'alfred_project', action: 'generated' });

  if (prune) {
    actions.push(...pruneStaleRules(root, resolved.all));
  }

  return { ok: true, ctx, resolved, actions };
}

/** Environment procurement items for active + optional rules. */
export function environmentRuleItems(ctx) {
  const items = [
    { id: 'rules.ponytail', name: 'Ponytail rule', required: true, install: 'alfred' },
    { id: 'rules.alfred_voice', name: 'Alfred voice rule', required: true, install: 'alfred' },
    { id: 'rules.code_structure', name: 'Code structure rule', required: true, install: 'alfred' },
    { id: 'rules.secrets_safety', name: 'Secrets safety rule', required: true, install: 'alfred' },
    { id: 'rules.gate_honesty', name: 'Gate honesty rule', required: true, install: 'alfred' },
  ];
  if (ctx.wantsTailwind) {
    items.push({
      id: 'rules.tailwind',
      name: 'Tailwind v4 design rule',
      required: false,
      install: 'alfred',
    });
  }
  if (ctx.wantsReact) {
    items.push({
      id: 'rules.react_patterns',
      name: 'React patterns rule',
      required: false,
      install: 'alfred',
    });
  }
  if (ctx.wantsApiContracts) {
    items.push({
      id: 'rules.api_contracts',
      name: 'API contracts rule',
      required: false,
      install: 'alfred',
    });
  }
  if (ctx.graphifyEnabled) {
    items.push({
      id: 'rules.graphify',
      name: 'Graphify context-first rule',
      required: false,
      install: 'alfred',
    });
  }
  return items;
}
