#!/usr/bin/env node
/**
 * Alfred bundle deploy — run from inside the alfred/ folder.
 */
import { existsSync, mkdirSync, copyFileSync, readdirSync, statSync, rmSync } from 'fs';
import { join, dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';
import process from 'node:process';
import { printBatSignal, printSignalLost } from './.cursor/skills/alfred/vendor/bat-signal.mjs';

const bundleRoot = dirname(fileURLToPath(import.meta.url));
const defaultTarget = dirname(bundleRoot);

const args = process.argv.slice(2);
const copyOnly = args.includes('--copy-only');
const acknowledgeIncomplete = args.includes('--acknowledge-incomplete');
const checkOnly = args.includes('--check');
const keepBundle = args.includes('--keep-bundle');
const jsonOut = args.includes('--json');
const targetIdx = args.indexOf('--target');
const projectRoot = resolve(
  targetIdx !== -1 && args[targetIdx + 1] ? args[targetIdx + 1] : defaultTarget,
);

const PAYLOAD_ROOTS = ['.cursor/skills', '.agents/skills'];
const installScript = join(projectRoot, '.cursor', 'skills', 'alfred', 'install.mjs');
const SOURCE_MARKER = 'scripts/alfred-build-bundle.mjs';

function isAlfredSourceProject(root) {
  return existsSync(join(root, SOURCE_MARKER));
}

function shouldRemoveBundle() {
  if (keepBundle) return false;
  if (isAlfredSourceProject(projectRoot)) return false;
  return true;
}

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

function fail(msg) {
  printSignalLost(msg);
  process.exit(1);
}

function listSkillFolders(relRoot) {
  const abs = join(bundleRoot, relRoot);
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => join(relRoot, d.name));
}

function removeBundle() {
  if (!shouldRemoveBundle()) {
    if (!jsonOut && isAlfredSourceProject(projectRoot)) {
      console.log('  Source manor — alfred/ satchel kept for other cities.');
    } else if (!jsonOut && keepBundle) {
      console.log('  Satchel left in place (--keep-bundle).');
    }
    return;
  }

  if (!existsSync(bundleRoot)) return;

  if (!jsonOut) console.log('  Satchel     · deploy bundle removed from the manor');

  try {
    process.chdir(projectRoot);
  } catch {
    /* ignore */
  }

  try {
    rmSync(bundleRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  } catch (err) {
    fail(`Could not remove alfred/ — delete manually: ${bundleRoot} (${err.message})`);
  }
}

function main() {
  const bundledSkills = PAYLOAD_ROOTS.flatMap(listSkillFolders);
  if (!bundledSkills.some((p) => p.endsWith('/alfred') || p.endsWith('\\alfred'))) {
    fail('Alfred skill pack missing — rebuild: node scripts/alfred-build-bundle.mjs');
  }

  if (!existsSync(projectRoot)) {
    fail(`Target manor not found: ${projectRoot}`);
  }

  if (checkOnly) {
    if (jsonOut) {
      console.log(
        JSON.stringify({ bundle: bundleRoot, target: projectRoot, skills: bundledSkills }, null, 2),
      );
    } else {
      printBatSignal('RECON ONLY');
      console.log(`  Satchel  · ${bundleRoot}`);
      console.log(`  Target   · ${projectRoot}`);
      console.log('  No changes made (--check).');
    }
    process.exit(0);
  }

  if (copyOnly && !acknowledgeIncomplete) {
    fail(
      '--copy-only omits required rules, hooks, runtime scripts, and dependencies. ' +
        'Use normal deploy, or repeat with --acknowledge-incomplete and then run install.mjs --install.',
    );
  }

  if (!jsonOut) {
    printBatSignal('DEPLOY SIGNAL');
    console.log('  Descending skills into the cave...');
  }

  for (const relRoot of PAYLOAD_ROOTS) {
    const src = join(bundleRoot, relRoot);
    if (!existsSync(src)) continue;
    const dest = join(projectRoot, relRoot);
    copyDir(src, dest);
  }

  if (copyOnly) {
    if (!jsonOut) {
      console.log('  Skills copied only; Alfred is NOT installed yet.');
      console.log('  Required rules, hooks, runtime scripts, and dependencies are still missing.');
      console.log('  Run install from the project root:');
      console.log(`  node .cursor/skills/alfred/install.mjs --install`);
    } else {
      console.log(
        JSON.stringify({
          ok: true,
          complete: false,
          copied: bundledSkills,
          missing_until_install: ['rules', 'hooks', 'runtime scripts', 'dependencies'],
          next: 'node .cursor/skills/alfred/install.mjs --install',
        }),
      );
    }
    process.exit(0);
  }

  if (!existsSync(installScript)) {
    fail(`install.mjs not found after copy: ${installScript}`);
  }

  const installArgs = ['--install'];
  if (shouldRemoveBundle()) installArgs.push('--prune-bundle');

  if (!jsonOut) console.log('');

  const result = spawnSync(process.execPath, [installScript, ...installArgs], {
    cwd: projectRoot,
    stdio: jsonOut ? 'pipe' : 'inherit',
  });

  if (result.status !== 0) {
    if (jsonOut) {
      console.log(
        JSON.stringify({
          ok: false,
          error: 'install failed',
          exit_code: result.status ?? 1,
          stdout: result.stdout?.toString().trim() ?? '',
          stderr: result.stderr?.toString().trim() ?? '',
        })
      );
    }
    process.exit(result.status ?? 1);
  }

  removeBundle();

  if (!jsonOut) {
    console.log('');
    console.log('  Deploy complete. Reload Cursor — then say: Alfred ready');
  }
}

main();
