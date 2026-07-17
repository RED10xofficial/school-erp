#!/usr/bin/env node
/**
 * Rebuild alfred/ deploy bundle from skills/ source (Alfred making workspace).
 *
 * Deletes the old alfred/ folder, copies all project skills, and adds deploy docs.
 *
 * Usage (from repo root):
 *   node scripts/alfred-build-bundle.mjs
 *   node scripts/alfred-build-bundle.mjs --check
 */
import { createHash } from 'crypto';
import { existsSync, mkdirSync, copyFileSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'fs';
import { join, dirname, relative } from 'path';
import { fileURLToPath } from 'url';

const SYNC_FLAG = 'bundle-sync.json';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const bundleRoot = join(repoRoot, 'alfred');
const checkOnly = process.argv.includes('--check');

const SKILL_ROOTS = ['skills/.cursor/skills', 'skills/.agents/skills'];

function copyDir(src, dest) {
  mkdirSync(dest, { recursive: true });
  for (const name of readdirSync(src)) {
    const from = join(src, name);
    const to = join(dest, name);
    if (statSync(from).isDirectory()) copyDir(from, to);
    else {
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(from, to);
    }
  }
}

function copyFile(src, dest) {
  mkdirSync(dirname(dest), { recursive: true });
  copyFileSync(src, dest);
}

/** Sync live scripts/hooks into skill vendor before bundling (portable install source of truth). */
function syncVendorPayload() {
  const skillVendor = join(repoRoot, 'skills', '.cursor', 'skills', 'alfred', 'vendor');
  const scriptSrc = join(repoRoot, 'scripts');
  const scriptDest = join(skillVendor, 'scripts');
  const hookSrc = join(repoRoot, 'hooks');
  const hookDest = join(skillVendor, 'hooks');

  if (existsSync(scriptSrc)) {
    mkdirSync(scriptDest, { recursive: true });
    for (const name of readdirSync(scriptSrc)) {
      if (name.startsWith('alfred-') && name.endsWith('.mjs')) {
        copyFile(join(scriptSrc, name), join(scriptDest, name));
      }
      if (name === 'package.json') copyFile(join(scriptSrc, name), join(scriptDest, name));
    }
  }

  if (existsSync(hookSrc)) {
    mkdirSync(hookDest, { recursive: true });
    for (const name of readdirSync(hookSrc)) {
      if (name.startsWith('alfred-') && name.endsWith('.mjs')) {
        copyFile(join(hookSrc, name), join(hookDest, name));
      }
    }
  }

  const ponytail = join(repoRoot, 'rules', 'ponytail.mdc');
  if (existsSync(ponytail)) copyFile(ponytail, join(skillVendor, 'ponytail.mdc'));

  const tailwind = join(repoRoot, 'rules', 'tailwind-design.mdc');
  if (existsSync(tailwind)) copyFile(tailwind, join(skillVendor, 'tailwind-design.mdc'));

  return skillVendor;
}

/** Discover skill folders that contain SKILL.md under a root like .cursor/skills. */
function discoverSkills(relRoot) {
  const abs = join(repoRoot, relRoot);
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(abs, d.name, 'SKILL.md')))
    .map((d) => `${relRoot.replace(/\\/g, '/')}/${d.name}`);
}

function listBundledSkills() {
  return SKILL_ROOTS.flatMap(discoverSkills);
}

/** Map dev source path (skills/.cursor/...) to consumer/bundle path (.cursor/...). */
function toBundleRel(sourceRel) {
  const norm = sourceRel.replace(/\\/g, '/');
  return norm.startsWith('skills/') ? norm.slice('skills/'.length) : norm;
}

function listConsumerSkillPaths() {
  return listBundledSkills().map(toBundleRel);
}

function walkFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    if (statSync(abs).isDirectory()) walkFiles(abs, out);
    else out.push(abs);
  }
  return out;
}

/** Paths that define the portable bundle fingerprint (post vendor sync). */
function collectSourcePaths() {
  const paths = [];
  for (const rel of listBundledSkills()) {
    paths.push(...walkFiles(join(repoRoot, rel)));
  }
  const deploy = join(repoRoot, 'scripts', 'alfred-deploy.mjs');
  if (existsSync(deploy)) paths.push(deploy);
  return paths.sort((a, b) => a.localeCompare(b));
}

function computeFingerprint(paths) {
  const hash = createHash('sha256');
  for (const abs of paths) {
    const rel = relative(repoRoot, abs).replace(/\\/g, '/');
    hash.update(rel);
    hash.update('\0');
    hash.update(readFileSync(abs));
    hash.update('\0');
  }
  return hash.digest('hex');
}

function readSyncFlag() {
  const flagPath = join(bundleRoot, SYNC_FLAG);
  if (!existsSync(flagPath)) return null;
  try {
    return JSON.parse(readFileSync(flagPath, 'utf8'));
  } catch {
    return null;
  }
}

function writeSyncFlag(fingerprint, skillPaths) {
  const payload = {
    synced: true,
    built_at: new Date().toISOString(),
    source_fingerprint: fingerprint,
    skills: skillPaths.map((p) => p.replace(/\\/g, '/')),
    file_count: collectSourcePaths().length,
    check: 'node scripts/alfred-build-bundle.mjs --check',
  };
  writeFileSync(join(bundleRoot, SYNC_FLAG), `${JSON.stringify(payload, null, 2)}\n`);
  return payload;
}

function checkBundleSync() {
  syncVendorPayload();
  const paths = collectSourcePaths();
  const fingerprint = computeFingerprint(paths);
  const flag = readSyncFlag();

  if (!flag) {
    console.error(`\n--check: ${SYNC_FLAG} missing — run without --check to rebuild alfred/`);
    process.exit(1);
  }

  if (flag.source_fingerprint !== fingerprint) {
    console.error('\n--check: portable alfred/ is OUT OF SYNC with skills/ source');
    console.error(`  expected : ${fingerprint}`);
    console.error(`  bundle   : ${flag.source_fingerprint}`);
    console.error(`  built_at : ${flag.built_at ?? '(unknown)'}`);
    console.error('\n  fix: node scripts/alfred-build-bundle.mjs');
    process.exit(1);
  }

  console.log(`\n--check: portable alfred/ in sync (${flag.file_count ?? paths.length} files, built ${flag.built_at})`);
  process.exit(0);
}

function renderHowToInstall(skills) {
  const norm = (p) => p.replace(/\\/g, '/');
  const cursorSkills = skills.filter((p) => norm(p).startsWith('.cursor/skills/'));
  const agentSkills = skills.filter((p) => norm(p).startsWith('.agents/skills/'));

  const skillRows = [
    ...cursorSkills.map((p) => `| \`${norm(p)}/\` | \`${norm(p)}/\` |`),
    ...agentSkills.map((p) => `| \`${norm(p)}/\` | \`${norm(p)}/\` |`),
  ].join('\n');

  return `# How to install Alfred

Copy the \`alfred/\` folder into any project root, run deploy once, reload Cursor — Gotham is ready.

## Quick start

1. Drop this folder at the project root:

   \`\`\`
   your-project/
     alfred/          ← this bundle (removed automatically after deploy)
   \`\`\`

2. From inside \`alfred/\`:

   \`\`\`bash
   node deploy.mjs
   \`\`\`

3. **Reload Cursor** once (Settings → reload window, or restart Cursor).

4. In Agent, say:

   \`\`\`
   Alfred ready
   \`\`\`

## What \`node deploy.mjs\` does (no flags)

| Step | Action |
|------|--------|
| 1 | **Target** = parent folder (the project that contains \`alfred/\`) |
| 2 | **Copy all skills** — every bundled skill into the workspace |
| 3 | **Run install** — \`install.mjs --install\` wires rules, hooks, scripts, \`gothamFiles/\` |
| 4 | **Delete bundle** — \`alfred/\` removed in target workspaces only (kept in Alfred source project) |
| 5 | **Reload Cursor** — then say *Alfred ready* |

### Skills copied

| Bundle path | Installed to |
|-------------|--------------|
${skillRows}

### What install wires up

- Ponytail + Tailwind v4 rules → \`.cursor/rules/\`
- Session hooks → \`.cursor/hooks.json\` + \`.cursor/hooks/\`
- Bat-computer scripts → \`scripts/alfred-*.mjs\`
- \`gothamFiles/\` directory tree (if missing)
- \`project-status.yml\` (if missing)
- Impeccable slop hook (if not already present)

## Deploy options

| Flag | Effect |
|------|--------|
| *(none)* | Target = parent of \`alfred/\`; install; **remove** \`alfred/\` |
| \`--target <path>\` | Install into a different project root |
| \`--copy-only\` | Copy skills only; skip install; **keep** bundle |
| \`--keep-bundle\` | Install but **leave** \`alfred/\` in place |
| \`--check\` | Print paths; no changes |

### Examples

\`\`\`bash
# Install into parent project (default)
node deploy.mjs

# Preview only — no changes
node deploy.mjs --check

# Install here but keep the bundle folder
node deploy.mjs --keep-bundle

# Install into another project
node deploy.mjs --target /path/to/other-project
\`\`\`

## What persists after deploy

| Location | Purpose |
|----------|---------|
| \`.cursor/skills/alfred/\` | Skill, playbooks, \`install.mjs\`, \`vendor/\` |
| \`.cursor/skills/impeccable/\` | Slop detector + pre-edit hook |
| \`.cursor/skills/production-readiness/\` | Solstice production-readiness skill |
| \`.agents/skills/caveman/\` | Token-efficient communication mode |
| \`.cursor/rules/\` | Ponytail + Tailwind design rules |
| \`.cursor/hooks/\` | Session hooks |
| \`scripts/alfred-*.mjs\` | Bat-computer, Fox, gates |
| \`gothamFiles/\` | Docs, gates, approvals |
| \`project-status.yml\` | Loop state |

The root \`alfred/\` folder does **not** persist in target workspaces — that is intentional. In the **Alfred source project** (has \`scripts/alfred-build-bundle.mjs\`), \`alfred/\` is kept for copying to other repos.

## Verify install

\`\`\`bash
node .cursor/skills/alfred/install.mjs --check
\`\`\`

## Manual install (no deploy bundle)

Copy only \`.cursor/skills/alfred/\` into the project, then:

\`\`\`bash
node .cursor/skills/alfred/install.mjs --install
\`\`\`

Or say **Alfred ready** in Agent — Alfred runs install for you.

## Rebuild this bundle (source repo only)

When Alfred skills change in the source repo:

\`\`\`bash
node scripts/alfred-build-bundle.mjs
\`\`\`

## More docs

- [README.md](./README.md) — bundle overview
- \`.cursor/skills/alfred/INSTALL.md\` — install reference (after deploy)
- \`.cursor/skills/alfred/HOW-TO-USE.md\` — day-to-day guide (after deploy)
- \`.cursor/skills/alfred/COOKBOOK.md\` — full cookbook: cast, greenfield, brownfield, Bat-Loop (after deploy)
`;
}

function renderReadme(skills) {
  const norm = (p) => p.replace(/\\/g, '/');
  const rows = skills
    .map((p) => {
      const name = norm(p).split('/').pop();
      const label =
        name === 'alfred'
          ? 'Alfred loop butler (main)'
          : name === 'caveman'
            ? 'Token-efficient communication mode'
            : name === 'impeccable'
              ? 'Slop detector + pre-edit hook'
              : name === 'production-readiness'
                ? 'Solstice production-readiness skill'
                : name;
      return `| \`${norm(p)}/\` | ${label} |`;
    })
    .join('\n');

  return `# Alfred — portable install bundle

**Bat-Loop** — loop engineering with the Batman cast. Copy \`alfred/\` into any project, run deploy once, reload Cursor.

Copy the \`alfred/\` folder into any project, run deploy once, reload Cursor — the workspace is Gotham.

## Quick start

1. Drop this folder at the project root:

   \`\`\`
   your-project/
     alfred/          ← this bundle (removed automatically after deploy)
   \`\`\`

2. From inside \`alfred/\`:

   \`\`\`bash
   node deploy.mjs
   \`\`\`

   Deploy will:
   - Copy all bundled skills (\`.cursor/skills/*\`, \`.agents/skills/*\`) into the project
   - Run \`install.mjs --install\` (Ponytail, Tailwind rule, hooks, scripts, \`gothamFiles/\`)
   - **Remove the \`alfred/\` folder** — packaging only; nothing needed stays there

   Other project root:

   \`\`\`bash
   node deploy.mjs --target /path/to/other-project
   \`\`\`

3. Reload Cursor once, then in Agent:

   \`\`\`
   Alfred ready
   \`\`\`

## Bundled skills

| Path | Skill |
|------|-------|
${rows}

## What persists after deploy

| Location | Purpose |
|----------|---------|
| \`.cursor/skills/*\` | All bundled Cursor skills |
| \`.agents/skills/*\` | All bundled agent skills |
| \`.cursor/rules/\` | Ponytail + Tailwind v4 token rules |
| \`.cursor/hooks/\` | Session hooks |
| \`scripts/alfred-*.mjs\` | Bat-computer, Fox, gates |
| \`gothamFiles/\` | Docs, gates, approvals |
| \`project-status.yml\` | Loop state (created if missing) |

The root \`alfred/\` folder does **not** persist in target workspaces — that is intentional. In the **Alfred source project** (has \`scripts/alfred-build-bundle.mjs\`), \`alfred/\` is kept for copying to other repos.

## deploy.mjs options

| Flag | Effect |
|------|--------|
| *(none)* | Target = parent of \`alfred/\`; install; remove bundle in target workspaces |
| \`--target <path>\` | Install into a different project root |
| \`--copy-only\` | Copy skills only; skip install; **keep** bundle |
| \`--keep-bundle\` | Install but leave \`alfred/\` in place |
| \`--check\` | Print paths; no changes |

## Rebuild this bundle (from Alfred source repo)

\`\`\`bash
node scripts/alfred-build-bundle.mjs
\`\`\`

## Manual install (no deploy bundle)

Copy only \`.cursor/skills/alfred/\` into the project, then:

\`\`\`bash
node .cursor/skills/alfred/install.mjs --install
\`\`\`

Or say **Alfred ready** in Agent — Alfred runs install for you. If a leftover \`alfred/\` bundle exists, install removes it.

## Verify

\`\`\`bash
node .cursor/skills/alfred/install.mjs --check
\`\`\`

## Docs

- [HOW-TO-INSTALL.md](./HOW-TO-INSTALL.md) — step-by-step install guide
- Install: \`.cursor/skills/alfred/INSTALL.md\`
- Day-to-day: \`.cursor/skills/alfred/HOW-TO-USE.md\`
- Cookbook: \`.cursor/skills/alfred/COOKBOOK.md\` — cast, greenfield, brownfield, Bat-Loop, Fox
`;
}

function main() {
  const payloads = listBundledSkills();

  if (!payloads.some((p) => p.replace(/\\/g, '/').endsWith('/alfred'))) {
    console.error('alfred-build-bundle: skills/.cursor/skills/alfred/SKILL.md not found in workspace');
    process.exit(1);
  }

  console.log('alfred-build-bundle');
  console.log(`  repo   : ${repoRoot}`);
  console.log(`  bundle : ${bundleRoot}`);
  for (const rel of payloads) console.log(`  copy   : ${rel}`);

  if (checkOnly) {
    checkBundleSync();
    return;
  }

  syncVendorPayload();
  console.log('  synced : vendor/ ← scripts + hooks (Bat-Loop)');

  if (existsSync(bundleRoot)) {
    try {
      rmSync(bundleRoot, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
    } catch (err) {
      console.error(`\n  ✗ could not remove old alfred/ bundle: ${err.message}`);
      console.error('    close any process/editor locking files under alfred/ and retry.');
      process.exit(1);
    }
    console.log('\n  removed old alfred/ bundle');
  }

  mkdirSync(bundleRoot, { recursive: true });

  for (const rel of payloads) {
    const bundleRel = toBundleRel(rel);
    copyDir(join(repoRoot, rel), join(bundleRoot, bundleRel));
    console.log(`  synced : ${rel} → ${bundleRel}`);
  }

  const deploySrc = join(repoRoot, 'scripts', 'alfred-deploy.mjs');
  copyFile(deploySrc, join(bundleRoot, 'deploy.mjs'));
  console.log('  added  : deploy.mjs');

  const consumerPaths = listConsumerSkillPaths();
  writeFileSync(join(bundleRoot, 'HOW-TO-INSTALL.md'), renderHowToInstall(consumerPaths));
  writeFileSync(join(bundleRoot, 'README.md'), renderReadme(consumerPaths));
  console.log('  added  : HOW-TO-INSTALL.md');
  console.log('  added  : README.md');

  const syncFlag = writeSyncFlag(computeFingerprint(collectSourcePaths()), consumerPaths);
  console.log(`  added  : ${SYNC_FLAG} (${syncFlag.source_fingerprint.slice(0, 12)}…)`);

  console.log('\nDone. Copy alfred/ to another project, then: cd alfred && node deploy.mjs');
}

main();
