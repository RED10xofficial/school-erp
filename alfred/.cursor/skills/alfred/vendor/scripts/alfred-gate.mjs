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
 *   node scripts/alfred-gate.mjs --graph-check [--feature F2]
 *   node scripts/alfred-gate.mjs --strict  # exit 1 on CONCERNS or FAIL
 *   node scripts/alfred-gate.mjs --json
 */
import { writeFileSync } from 'fs';
import {
  runGates,
  runCaveInspection,
  readStatus,
  formatGateReport,
  spotVerifyEvidence,
  writeGateArtifact,
  runGraphCheck,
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
const graphOnly = flags.has('--graph-check');
const strict = flags.has('--strict');
const json = flags.has('--json');
const writeCave = flags.has('--write-cave');
const fullCave = flags.has('--full-cave');
const featureArg = getArg('feature');

let result;
if (graphOnly) {
  const status = readStatus();
  if (!status) {
    result = { verdict: 'FAIL', items: [{ level: 'fail', message: 'project-status.yml missing' }], scope: 'graph' };
  } else {
    const fid = featureArg ?? status.feature;
    if (!fid) {
      result = { verdict: 'FAIL', items: [{ level: 'fail', message: 'No feature — set current_feature or pass --feature F2' }], scope: 'graph' };
    } else {
      result = runGraphCheck(fid, status.text, { preDemo: true });
      writeGateArtifact('graph-check', fid, result);
    }
  }
} else if (spotVerify) {
  const spot = spotVerifyEvidence(featureArg ?? readStatus()?.feature ?? null);
  const skipped = spot.status === 'SKIP';
  result = {
    verdict: spot.ok ? 'PASS' : skipped ? 'CONCERNS' : 'FAIL',
    items: [{ level: spot.ok ? 'info' : skipped ? 'concern' : 'fail', message: spot.message }],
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
      writeGateArtifact('cave-last', null, {
        verdict: result.verdict,
        yaml_fingerprint: result.yaml_fingerprint,
        items: result.items,
        cached: result.cached ?? false,
      });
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
    } else if (convergeOnly) {
      const spot = spotVerifyEvidence(fid);
      const skipped = spot.status === 'SKIP';
      const converge = spot.ok
        ? runGates({ verify: false, convergeOnly: true, feature: fid })
        : {
            verdict: skipped ? 'CONCERNS' : 'FAIL',
            items: [{ level: skipped ? 'concern' : 'fail', message: spot.message }],
            scope: 'converge',
            feature: fid,
          };
      const graph = runGraphCheck(fid, status.text, { preDemo: true });
      writeGateArtifact('graph-check', fid, graph);
      if (!graph.pre_demo_ready) {
        const worse =
          graph.verdict === 'FAIL' || converge.verdict === 'FAIL'
            ? 'FAIL'
            : 'CONCERNS';
        result = {
          verdict: worse,
          items: [...(graph.items ?? []), ...(converge.items ?? [])].slice(0, 12),
          scope: 'converge+graph',
          feature: fid,
          converge: converge.verdict,
          graph: graph.verdict,
          pre_demo_ready: false,
        };
      } else {
        result = { ...converge, graph: graph.verdict, pre_demo_ready: true };
      }
    } else {
      result = runGates({
        verify: false,
        analyzeOnly,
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

const explicitVerification = spotVerify || convergeOnly || graphOnly;
const exitCode =
  result.verdict === 'FAIL' ||
  ((strict || explicitVerification) && result.verdict === 'CONCERNS')
    ? 1
    : 0;
process.exit(exitCode);
