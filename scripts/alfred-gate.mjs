#!/usr/bin/env node
/**
 * Gatekeeper — hard enforcement for Alfred phases and feature sub-steps.
 * Usage:
 *   node scripts/alfred-gate.mjs           # full gate check
 *   node scripts/alfred-gate.mjs --cave    # cave inspection only (incremental)
 *   node scripts/alfred-gate.mjs --cave --full-cave  # force full cave patrol
 *   node scripts/alfred-gate.mjs --verify [--feature F2]  # scoped verify
 *   node scripts/alfred-gate.mjs --spot-verify  # re-run last verify claim
 *   node scripts/alfred-gate.mjs --analyze [--feature F2]
 *   node scripts/alfred-gate.mjs --converge [--feature F2]
 *   node scripts/alfred-gate.mjs --strict  # exit 1 on CONCERNS or FAIL
 *   node scripts/alfred-gate.mjs --json
 */
import { writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';
import {
  runGates,
  runCaveInspection,
  readStatus,
  formatGateReport,
  root,
  spotVerifyEvidence,
} from './alfred-lib.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const getArg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
};

const caveOnly = flags.has('--cave');
const verify = flags.has('--verify');
const spotVerify = flags.has('--spot-verify');
const analyzeOnly = flags.has('--analyze');
const convergeOnly = flags.has('--converge');
const strict = flags.has('--strict');
const json = flags.has('--json');
const writeCave = flags.has('--write-cave');
const fullCave = flags.has('--full-cave');
const featureArg = getArg('feature');

let result;
if (spotVerify) {
  const spot = spotVerifyEvidence();
  result = {
    verdict: spot.ok ? 'PASS' : 'FAIL',
    items: [{ level: spot.ok ? 'info' : 'fail', message: spot.message }],
    scope: 'spot-verify',
  };
} else if (caveOnly || writeCave) {
  const status = readStatus();
  if (!status) {
    result = { verdict: 'FAIL', items: [{ level: 'fail', message: 'project-status.yml missing' }], scope: 'cave' };
  } else {
    result = runCaveInspection(status, { full: fullCave });
    if (writeCave && status.path) {
      const verdict = result.verdict === 'PASS' ? 'pass' : result.verdict === 'CONCERNS' ? 'concerns' : 'fail';
      let text = status.text;
      if (/cave_inspection:\s*\S+/m.test(text)) {
        text = text.replace(/cave_inspection:\s*\S+/m, `cave_inspection: ${verdict}`);
      }
      writeFileSync(status.path, text);
      mkdirSync(join(root, 'gothamFiles/.gate'), { recursive: true });
      writeFileSync(
        join(root, 'gothamFiles/.gate/cave-last.json'),
        JSON.stringify(
          {
            verdict: result.verdict,
            at: new Date().toISOString(),
            yaml_fingerprint: result.yaml_fingerprint,
            items: result.items,
            cached: result.cached ?? false,
          },
          null,
          2
        )
      );
    }
  }
} else if (analyzeOnly || convergeOnly) {
  const status = readStatus();
  if (!status) {
    result = { verdict: 'FAIL', items: [{ level: 'fail', message: 'project-status.yml missing' }], scope: analyzeOnly ? 'analyze' : 'converge' };
  } else {
    const fid = featureArg ?? status.feature;
    if (!fid) {
      result = { verdict: 'FAIL', items: [{ level: 'fail', message: 'No feature — set current_feature or pass --feature F2' }], scope: analyzeOnly ? 'analyze' : 'converge' };
    } else {
      result = runGates({
        verify: false,
        analyzeOnly,
        convergeOnly,
        feature: fid,
      });
    }
  }
} else {
  result = runGates({ verify, verifyFeature: featureArg ?? undefined });
}

if (json) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(formatGateReport(result));
}

const exitCode = result.verdict === 'FAIL' || (strict && result.verdict === 'CONCERNS') ? 1 : 0;
process.exit(exitCode);
