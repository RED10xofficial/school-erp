#!/usr/bin/env node
/**
 * Alfred spec query — machine-readable spec access (Fox/CI; Bruce never runs this).
 * Usage:
 *   node scripts/alfred-spec.mjs list [--json]
 *   node scripts/alfred-spec.mjs domain auth [--json]
 *   node scripts/alfred-spec.mjs query --feature F2 [--open-ac] [--json]
 */
import { existsSync, readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import {
  root,
  readStatus,
  findPrdPath,
  parsePrdAcIds,
  featureNum,
  openapiPath,
} from './alfred-lib.mjs';

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const cmd = args.find((a) => !a.startsWith('--')) ?? 'list';
const jsonOut = flags.has('--json');

function getArg(name) {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
}

function listDomains() {
  const specsDir = join(root, 'gothamFiles/specs');
  if (!existsSync(specsDir)) return { domains: [], features: [] };
  const domains = readdirSync(specsDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name);
  const features = readdirSync(specsDir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => f.replace(/\.md$/, ''));
  return { domains, features };
}

function readDomainSpec(domain) {
  const p = join(root, 'gothamFiles/specs', domain, 'spec.md');
  if (!existsSync(p)) return null;
  return { path: `gothamFiles/specs/${domain}/spec.md`, content: readFileSync(p, 'utf8') };
}

function queryFeature(fid) {
  const prd = findPrdPath(fid);
  const oa = openapiPath(fid);
  const acs = prd ? parsePrdAcIds(prd) : [];
  const open = flags.has('--open-ac') ? acs.filter((a) => !a.done) : acs;
  const tracePath = join(root, 'gothamFiles/docs/TRACEABILITY.md');
  let traceRows = [];
  if (existsSync(tracePath)) {
    traceRows = readFileSync(tracePath, 'utf8')
      .split('\n')
      .filter((l) => l.includes(`| ${fid} `) || l.includes(`|${fid}|`));
  }
  return {
    feature: fid,
    prd: prd ? prd.replace(root, '').replace(/^[/\\]/, '') : null,
    openapi: oa ? oa.replace(root, '').replace(/^[/\\]/, '') : null,
    acceptance_criteria: open.map((a) => ({ id: a.num, text: a.text })),
    traceability_rows: traceRows.slice(0, 20),
  };
}

function main() {
  let result;
  if (cmd === 'list') {
    result = listDomains();
  } else if (cmd === 'domain') {
    const domain = getArg('domain') ?? args[1];
    if (!domain || domain.startsWith('--')) {
      result = { error: 'pass domain name: node scripts/alfred-spec.mjs domain auth' };
    } else {
      const spec = readDomainSpec(domain);
      result = spec ?? { error: `no spec at gothamFiles/specs/${domain}/spec.md` };
    }
  } else if (cmd === 'query') {
    const fid = getArg('feature') ?? readStatus()?.feature;
    if (!fid) result = { error: 'pass --feature F2' };
    else result = queryFeature(fid);
  } else {
    result = { error: `unknown command ${cmd}`, usage: ['list', 'domain <name>', 'query --feature F2'] };
  }
  if (jsonOut) console.log(JSON.stringify(result, null, 2));
  else {
    if (result.error) console.error(result.error);
    else if (result.domains) console.log(`Domains: ${result.domains.join(', ') || 'none'}`);
    else if (result.content) console.log(result.content.slice(0, 2000));
    else console.log(JSON.stringify(result, null, 2));
  }
  process.exit(result?.error ? 1 : 0);
}

main();
