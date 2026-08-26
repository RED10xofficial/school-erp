#!/usr/bin/env node
/**
 * CBM MCP launcher — cross-platform entry in .cursor/mcp.json (committed, OS-neutral).
 * Spawns the platform binary from .cursor/bin/cbm/ (gitignored, per developer).
 */
import { existsSync } from 'fs';
import { join } from 'path';
import { spawn } from 'child_process';

function cbmBinaryFileName() {
  return process.platform === 'win32' ? 'codebase-memory-mcp.exe' : 'codebase-memory-mcp';
}

const root = process.cwd();
const binary = join(root, '.cursor', 'bin', 'cbm', cbmBinaryFileName());

if (!existsSync(binary)) {
  process.stderr.write(
    'CBM binary missing on this machine. Run: node scripts/alfred-fox.mjs --cbm-install\n'
  );
  process.exit(1);
}

const child = spawn(binary, process.argv.slice(2), {
  cwd: root,
  stdio: 'inherit',
  windowsHide: true,
});

child.on('error', (err) => {
  process.stderr.write(`CBM launch failed: ${err.message}\n`);
  process.exit(1);
});

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  process.exit(code ?? 1);
});
