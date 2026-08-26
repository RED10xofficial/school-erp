#!/usr/bin/env node
/**
 * Codebase Memory MCP (CBM) — install, detect, scan for Alfred consumer projects.
 * Fox: --cbm-install | --cbm-scan
 */
import {
  chmodSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'fs';
import { createHash } from 'crypto';
import { dirname, join } from 'path';
import { spawnSync } from 'child_process';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';

export const CBM_RULE_REL = '.cursor/rules/codebase-memory.mdc';
export const CBM_MCP_REL = '.cursor/mcp.json';
export const CBM_BIN_DIR_REL = '.cursor/bin/cbm';
export const CBM_LAUNCHER_REL = 'scripts/alfred-cbm-launch.mjs';
export const CBM_MCP_SERVER_ID = 'codebase-memory-mcp';
export const CBM_COMMIT_HINT = [
  'alfred.toml',
  '.cursor/mcp.json',
  '.cursor/rules/codebase-memory.mdc',
  '.gitignore',
];
export const CBM_TEAM_NOTE =
  'CBM binary is not in git — each developer runs node scripts/alfred-fox.mjs --cbm-install once per machine.';
export const CBM_INSTALL_RETRY = 'node scripts/alfred-fox.mjs --cbm-install';
export const CBM_GITHUB_REPO = 'DeusData/codebase-memory-mcp';
export const CBM_DOCS_URL =
  'https://github.com/DeusData/codebase-memory-mcp?tab=readme-ov-file';

export function cbmPlatformArch() {
  const platform =
    process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'darwin' : 'linux';
  const arch = process.arch === 'arm64' ? 'arm64' : 'amd64';
  return { platform, arch };
}

export function cbmBinaryFileName(platform = cbmPlatformArch().platform) {
  return platform === 'windows' ? 'codebase-memory-mcp.exe' : 'codebase-memory-mcp';
}

export function cbmAssetName(platform, arch) {
  const ext = platform === 'windows' ? 'zip' : 'tar.gz';
  return `codebase-memory-mcp-${platform}-${arch}.${ext}`;
}

export function cbmPaths(root) {
  const binDir = join(root, CBM_BIN_DIR_REL);
  const { platform } = cbmPlatformArch();
  const binary = join(binDir, cbmBinaryFileName(platform));
  return { binDir, binary, mcpPath: join(root, CBM_MCP_REL), rulePath: join(root, CBM_RULE_REL) };
}

function readJsonSafe(path, fallback = null) {
  if (!existsSync(path)) return fallback;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return fallback;
  }
}

function sha256File(path) {
  const hash = createHash('sha256');
  hash.update(readFileSync(path));
  return hash.digest('hex');
}

async function downloadUrl(url, dest) {
  const res = await fetch(url, {
    headers: { Accept: 'application/octet-stream', 'User-Agent': 'alfred-cbm-install/1.0' },
    redirect: 'follow',
  });
  if (!res.ok) throw new Error(`download failed (${res.status}) ${url}`);
  mkdirSync(dirname(dest), { recursive: true });
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
}

async function fetchLatestRelease() {
  const res = await fetch(`https://api.github.com/repos/${CBM_GITHUB_REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'alfred-cbm-install/1.0' },
  });
  if (!res.ok) throw new Error(`GitHub release lookup failed (${res.status})`);
  return res.json();
}

function parseChecksums(text, assetName) {
  for (const line of text.split('\n')) {
    const m = line.trim().match(/^([a-f0-9]{64})\s+(.+)$/i);
    if (!m) continue;
    const name = m[2].trim();
    if (name === assetName || name.endsWith(`/${assetName}`)) return m[1].toLowerCase();
  }
  return null;
}

function extractArchive(archivePath, destDir, platform) {
  mkdirSync(destDir, { recursive: true });
  if (platform === 'windows') {
    const ps = spawnSync(
      'powershell',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-Command',
        `Expand-Archive -LiteralPath '${archivePath.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force`,
      ],
      { encoding: 'utf8', timeout: 180000 }
    );
    return ps.status === 0;
  }
  const tar = spawnSync('tar', ['xzf', archivePath, '-C', destDir], { encoding: 'utf8', timeout: 180000 });
  return tar.status === 0;
}

function findExtractedBinary(searchDir, platform) {
  const target = cbmBinaryFileName(platform);
  const direct = join(searchDir, target);
  if (existsSync(direct)) return direct;
  let entries;
  try {
    entries = readdirSync(searchDir, { withFileTypes: true });
  } catch {
    return null;
  }
  for (const e of entries) {
    const p = join(searchDir, e.name);
    if (e.isFile() && e.name === target) return p;
    if (e.isDirectory()) {
      const inner = join(p, target);
      if (existsSync(inner)) return inner;
    }
  }
  return null;
}

function cbmMcpServerEntry(root) {
  const cfg = readJsonSafe(join(root, CBM_MCP_REL));
  if (!cfg?.mcpServers) return null;
  const key = Object.keys(cfg.mcpServers).find((k) => /codebase-memory|cbm/i.test(k));
  return key ? cfg.mcpServers[key] : null;
}

export function cbmMcpEntryPresent(root) {
  return cbmMcpServerEntry(root) != null;
}

export function cbmMcpUsesLauncher(root) {
  const entry = cbmMcpServerEntry(root);
  if (!entry) return false;
  const cmd = String(entry.command ?? '').toLowerCase();
  const args = Array.isArray(entry.args) ? entry.args.map(String).join(' ') : '';
  const blob = `${cmd} ${args} ${String(entry.command ?? '')}`;
  return /alfred-cbm-launch\.mjs/i.test(blob);
}

export function cbmLegacyDirectBinaryEntry(root) {
  const entry = cbmMcpServerEntry(root);
  if (!entry || cbmMcpUsesLauncher(root)) return false;
  const cmd = String(entry.command ?? '');
  return /\.cursor\/bin\/cbm\/codebase-memory-mcp/i.test(cmd.replace(/\\/g, '/'));
}

export function cbmBinaryMissingLocal(root, config = null) {
  const state = detectCbmState(root, config);
  if (state.skipped) return false;
  return (state.enabled || state.mcp_configured) && !state.binary_present;
}

function cbmInstallFailurePayload(error, message) {
  return {
    ok: false,
    error,
    message: String(message ?? '').slice(0, 400),
    docs_url: CBM_DOCS_URL,
    reload_required: false,
    retry: CBM_INSTALL_RETRY,
    team_note: 'alfred.toml unchanged on failure — retry install or use custom.user.toml to opt out locally.',
  };
}

function cbmInstallSuccessExtras(state) {
  return {
    commit_hint: CBM_COMMIT_HINT,
    team_note: CBM_TEAM_NOTE,
    reload_required: !state.ready,
    index_required: !state.indexed,
    retry: CBM_INSTALL_RETRY,
  };
}

export function cbmBinaryPresent(root) {
  const { binary } = cbmPaths(root);
  return existsSync(binary) && statSync(binary).size > 0;
}

export function cbmLauncherPresent(root) {
  return existsSync(join(root, CBM_LAUNCHER_REL));
}

export function runCbmCli(root, subcommand, flagArgs = [], timeoutMs = 45000) {
  const { binary } = cbmPaths(root);
  if (!existsSync(binary)) return { ok: false, error: 'binary_missing', stdout: '', stderr: '' };
  const args = ['cli', subcommand, ...flagArgs];
  const r = spawnSync(binary, args, { cwd: root, encoding: 'utf8', timeout: timeoutMs });
  if (r.error) return { ok: false, error: r.error.message, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
  if (r.status !== 0) {
    return {
      ok: false,
      error: 'cli_failed',
      stdout: r.stdout ?? '',
      stderr: (r.stderr ?? '').trim().slice(0, 400),
    };
  }
  let data = null;
  const out = `${r.stdout ?? ''}`.trim();
  if (out) {
    try {
      data = JSON.parse(out);
    } catch {
      data = out;
    }
  }
  return { ok: true, data, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

export function cbmProjectIndexed(root) {
  const list = runCbmCli(root, 'list_projects');
  if (!list.ok || !list.data) return { indexed: false, project: null, node_count: 0 };
  const projects = Array.isArray(list.data?.projects)
    ? list.data.projects
    : Array.isArray(list.data?.results)
      ? list.data.results
      : Array.isArray(list.data)
        ? list.data
        : [];
  const rootNorm = root.replace(/\\/g, '/').toLowerCase();
  const base = root.split(/[/\\]/).pop()?.toLowerCase() ?? '';
  for (const p of projects) {
    const path = String(p.repo_path ?? p.path ?? p.root ?? '').replace(/\\/g, '/').toLowerCase();
    const name = String(p.name ?? p.project ?? '').toLowerCase();
    const nodes = Number(p.node_count ?? p.nodes ?? 0);
    const match =
      (path && (path === rootNorm || rootNorm.endsWith(path) || path.endsWith(rootNorm))) ||
      (name && name === base);
    if (match && nodes > 0) {
      return { indexed: true, project: p.name ?? p.project ?? name, node_count: nodes };
    }
  }
  if (projects.length === 1 && Number(projects[0]?.node_count ?? projects[0]?.nodes ?? 0) > 0) {
    return {
      indexed: true,
      project: projects[0].name ?? projects[0].project ?? 'default',
      node_count: Number(projects[0].node_count ?? projects[0].nodes ?? 0),
    };
  }
  return { indexed: false, project: null, node_count: 0 };
}

export function detectCbmState(root, config = null) {
  const readToml = (key, fallback) => {
    if (config && typeof config[key] !== 'undefined') return config[key];
    const tomlPath = join(root, 'alfred.toml');
    if (!existsSync(tomlPath)) return fallback;
    const text = readFileSync(tomlPath, 'utf8');
    const m = text.match(new RegExp(`^\\s*${key}\\s*=\\s*(true|false)`, 'im'));
    if (!m) return fallback;
    return m[1].toLowerCase() === 'true';
  };

  const enabled = readToml('codebase_memory_enabled', false);
  const skipped = readToml('codebase_memory_skipped', false);
  const mcpConfigured = cbmMcpEntryPresent(root);
  const binaryPresent = cbmBinaryPresent(root);
  const indexInfo = binaryPresent ? cbmProjectIndexed(root) : { indexed: false, project: null, node_count: 0 };
  const configured = mcpConfigured && binaryPresent;
  const ready = enabled && configured && indexInfo.indexed;
  const mcpUsesLauncher = cbmMcpUsesLauncher(root);
  const legacyMcpEntry = cbmLegacyDirectBinaryEntry(root);
  const launcherPresent = cbmLauncherPresent(root);
  const binaryMissingLocal = !skipped && (enabled || mcpConfigured) && !binaryPresent;
  const launcherMissingLocal =
    !skipped &&
    (mcpUsesLauncher || legacyMcpEntry || mcpConfigured) &&
    !launcherPresent;

  return {
    enabled,
    skipped,
    mcp_configured: mcpConfigured,
    binary_present: binaryPresent,
    binary_missing_local: binaryMissingLocal,
    launcher_present: launcherPresent,
    launcher_missing_local: launcherMissingLocal,
    mcp_uses_launcher: mcpUsesLauncher,
    legacy_mcp_entry: legacyMcpEntry,
    configured,
    indexed: indexInfo.indexed,
    project: indexInfo.project,
    node_count: indexInfo.node_count,
    ready,
    rule_exists: existsSync(join(root, CBM_RULE_REL)),
    launcher_path: CBM_LAUNCHER_REL,
    query_first:
      readToml('codebase_memory_query_first', true) && configured && enabled && !skipped,
    strict: readToml('codebase_memory_strict', true) && ready && !skipped,
    docs_url: CBM_DOCS_URL,
    mcp_path: CBM_MCP_REL,
    binary_path: join(CBM_BIN_DIR_REL, cbmBinaryFileName()),
  };
}

export function shouldOfferCbm(root, statusText = '', config = null) {
  const readFlag = (key, fallback) => {
    if (config && typeof config[key] !== 'undefined') return config[key];
    const tomlPath = join(root, 'alfred.toml');
    if (!existsSync(tomlPath)) return fallback;
    const text = readFileSync(tomlPath, 'utf8');
    const m = text.match(new RegExp(`^\\s*${key}\\s*=\\s*(true|false)`, 'im'));
    if (!m) return fallback;
    return m[1].toLowerCase() === 'true';
  };

  if (!readFlag('codebase_memory_auto_offer', true)) {
    return { offer: false, reason: 'auto_offer_disabled' };
  }
  const state = detectCbmState(root, config);
  if (state.skipped) return { offer: false, reason: 'bruce_skipped', ...state };
  if (state.ready) return { offer: false, reason: 'already_ready', ...state };
  if (state.launcher_missing_local) {
    return { offer: true, reason: 'launcher_missing_local', ...state };
  }
  if (state.legacy_mcp_entry && !state.mcp_uses_launcher) {
    return { offer: true, reason: 'legacy_mcp_entry', ...state };
  }
  if (state.binary_missing_local) {
    return { offer: true, reason: 'binary_missing_local', ...state };
  }
  if (state.configured && !state.indexed) {
    return { offer: true, reason: 'configured_not_indexed', ...state };
  }
  return { offer: true, reason: 'recommended', ...state };
}

function cbmRuleStubPath(root) {
  const bundled = join(root, '.cursor/skills/alfred/templates/codebase-memory.mdc.stub');
  if (existsSync(bundled)) return bundled;
  return join(root, 'skills/.cursor/skills/alfred/templates/codebase-memory.mdc.stub');
}

export function writeCodebaseMemoryCursorRule(root) {
  const dest = join(root, CBM_RULE_REL);
  mkdirSync(dirname(dest), { recursive: true });
  const stub = cbmRuleStubPath(root);
  if (existsSync(stub)) {
    writeFileSync(dest, readFileSync(stub, 'utf8'));
    return { path: CBM_RULE_REL, source: 'stub' };
  }
  const fallback = `---
description: Codebase Memory MCP — structural queries before broad grep (Alfred-managed)
alwaysApply: true
---

# Codebase Memory (CBM) — context-first

When \`orientation.json → codebase_memory.ready\` or \`alfred.toml → codebase_memory_enabled = true\`:

**Structural questions** (calls, imports, routes, modules, impact):
1. Use CBM MCP: \`get_architecture\`, \`search_graph\`, \`trace_path\`, \`detect_changes\`, \`get_code_snippet\`
2. Do not Grep/Glob across \`src/\`, \`apps/\`, \`packages/\`, \`lib/\`, \`server/\`, \`api/\` for structure
3. Read at most 1–3 files after CBM narrows scope

**Allowed without CBM:** \`gothamFiles/**\`, \`.cursor/**\` (except bin), config/docs, Bruce \`@\` paths, exact literal strings.

When not indexed: say *index this project* once after reload.
`;
  writeFileSync(dest, fallback);
  return { path: CBM_RULE_REL, source: 'fallback' };
}

export function mergeCbmMcpJson(root) {
  const { mcpPath } = cbmPaths(root);
  let config = readJsonSafe(mcpPath, { mcpServers: {} }) ?? { mcpServers: {} };
  if (!config.mcpServers || typeof config.mcpServers !== 'object') config.mcpServers = {};
  config.mcpServers[CBM_MCP_SERVER_ID] = {
    command: 'node',
    args: [`${'${workspaceFolder}'}/${CBM_LAUNCHER_REL}`.replace(/\\/g, '/')],
    env: {
      CBM_LOG_LEVEL: 'warn',
    },
  };
  mkdirSync(dirname(mcpPath), { recursive: true });
  writeFileSync(mcpPath, `${JSON.stringify(config, null, 2)}\n`);
  return {
    path: CBM_MCP_REL,
    launcher: CBM_LAUNCHER_REL,
    uses_launcher: true,
  };
}

export function ensureCbmGitignore(root) {
  const gitignorePath = join(root, '.gitignore');
  const marker = '.cursor/bin/cbm/';
  let text = existsSync(gitignorePath) ? readFileSync(gitignorePath, 'utf8') : '';
  if (text.includes(marker)) return { updated: false, path: '.gitignore' };
  const block = `\n# Alfred CBM local binary (Fox --cbm-install)\n.cursor/bin/cbm/\n`;
  writeFileSync(gitignorePath, `${text.trimEnd()}${text.trim() ? '\n' : ''}${block}`);
  return { updated: true, path: '.gitignore' };
}

export async function installCbm(root, options = {}) {
  const force = options.force === true;
  const { platform, arch } = cbmPlatformArch();
  const { binDir, binary } = cbmPaths(root);
  const assetName = cbmAssetName(platform, arch);

  if (!cbmLauncherPresent(root)) {
    return {
      ok: false,
      error: 'launcher_missing',
      message: `${CBM_LAUNCHER_REL} not found — run node .cursor/skills/alfred/install.mjs --install first.`,
      docs_url: CBM_DOCS_URL,
      reload_required: false,
      retry: 'node .cursor/skills/alfred/install.mjs --install',
      team_note: 'alfred.toml unchanged — deploy Bat-computer scripts before --cbm-install.',
    };
  }

  if (!force && cbmBinaryPresent(root) && cbmMcpEntryPresent(root)) {
    const mcp = mergeCbmMcpJson(root);
    const rule = writeCodebaseMemoryCursorRule(root);
    ensureCbmGitignore(root);
    const state = detectCbmState(root);
    return {
      ok: true,
      skipped_download: true,
      message: state.indexed
        ? 'CBM already installed and indexed — reload Cursor if MCP was just added.'
        : 'CBM binary present — reload Cursor, then say *index this project* once.',
      state,
      mcp,
      rule,
      ...cbmInstallSuccessExtras(state),
    };
  }

  let release;
  try {
    release = await fetchLatestRelease();
  } catch (err) {
    return cbmInstallFailurePayload('release_lookup_failed', err.message ?? err);
  }

  const asset = (release.assets ?? []).find((a) => a.name === assetName);
  if (!asset?.browser_download_url) {
    return cbmInstallFailurePayload(
      'asset_missing',
      `Release ${release.tag_name ?? 'latest'} has no asset ${assetName} for ${platform}/${arch}.`
    );
  }

  const tmpDir = join(root, '.cursor', '.cbm-install-tmp');
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });
  const archivePath = join(tmpDir, assetName);

  try {
    await downloadUrl(asset.browser_download_url, archivePath);
  } catch (err) {
    rmSync(tmpDir, { recursive: true, force: true });
    return cbmInstallFailurePayload('download_failed', err.message ?? err);
  }

  const checksumAsset = (release.assets ?? []).find((a) => a.name === 'checksums.txt');
  if (checksumAsset?.browser_download_url) {
    try {
      const checksumPath = join(tmpDir, 'checksums.txt');
      await downloadUrl(checksumAsset.browser_download_url, checksumPath);
      const expected = parseChecksums(readFileSync(checksumPath, 'utf8'), assetName);
      if (expected) {
        const actual = sha256File(archivePath);
        if (actual !== expected) {
          rmSync(tmpDir, { recursive: true, force: true });
          return cbmInstallFailurePayload(
            'checksum_mismatch',
            'Downloaded CBM archive failed SHA-256 verification.'
          );
        }
      }
    } catch {
      /* checksum optional — continue */
    }
  }

  const extractDir = join(tmpDir, 'extract');
  if (!extractArchive(archivePath, extractDir, platform)) {
    rmSync(tmpDir, { recursive: true, force: true });
    return cbmInstallFailurePayload(
      'extract_failed',
      `Could not extract ${assetName}. Install manually from ${CBM_DOCS_URL}`
    );
  }

  const found = findExtractedBinary(extractDir, platform);
  if (!found) {
    rmSync(tmpDir, { recursive: true, force: true });
    return cbmInstallFailurePayload(
      'binary_not_found',
      `Archive extracted but ${cbmBinaryFileName(platform)} not found.`
    );
  }

  mkdirSync(binDir, { recursive: true });
  writeFileSync(binary, readFileSync(found));
  if (platform !== 'windows') {
    try {
      chmodSync(binary, 0o755);
    } catch {
      /* best effort */
    }
  }

  rmSync(tmpDir, { recursive: true, force: true });

  const mcp = mergeCbmMcpJson(root);
  const rule = writeCodebaseMemoryCursorRule(root);
  ensureCbmGitignore(root);

  const state = detectCbmState(root);
  return {
    ok: true,
    platform,
    arch,
    version: release.tag_name ?? null,
    message:
      'CBM installed — reload Cursor window, then say *index this project* once. Commit policy files (not .cursor/bin/).',
    mcp,
    rule,
    state,
    docs_url: CBM_DOCS_URL,
    ...cbmInstallSuccessExtras(state),
  };
}

export function scanCbm(root, options = {}) {
  const statusText = options.statusText ?? '';
  const offer = shouldOfferCbm(root, statusText, options.config ?? null);
  const state = detectCbmState(root, options.config ?? null);
  return { offer, state };
}
