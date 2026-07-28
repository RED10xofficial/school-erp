#!/usr/bin/env node
/**
 * F1 foundation scaffold — gated; only after discovery → prd → architecture → cave PASS.
 * Usage: node scripts/alfred-scaffold.mjs --preset react-hono-drizzle-tailwind4 [--dry-run]
 */
import { existsSync, mkdirSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { assertScaffoldAllowed } from './alfred-lib.mjs';

const root = process.cwd();
const args = process.argv.slice(2);
const preset = args.includes('--preset') ? args[args.indexOf('--preset') + 1] : null;
const dryRun = args.includes('--dry-run');
const force = args.includes('--force');

if (!force) {
  const gate = assertScaffoldAllowed();
  if (!gate.ok) {
    console.error('alfred-scaffold: blocked — planning incomplete');
    for (const e of gate.errors) console.error(`  - ${e}`);
    console.error('Complete discovery → prd → architecture → cave PASS, set current_feature: F1, then retry.');
    console.error('Override (emergency only): --force');
    process.exit(1);
  }
}

function write(rel, content) {
  const p = join(root, rel);
  if (existsSync(p)) return { rel, action: 'skip' };
  if (dryRun) return { rel, action: 'would-write' };
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
  return { rel, action: 'written' };
}

const PRESETS = {
  'react-hono-drizzle-tailwind4': () => {
    const actions = [];
    actions.push(
      write(
        'package.json',
        JSON.stringify(
          {
            name: 'gotham-app',
            private: true,
            workspaces: ['apps/*', 'packages/*'],
            scripts: {
              dev: 'yarn workspace @gotham/web dev',
              lint: 'yarn workspaces foreach -A run lint',
              typecheck: 'yarn workspaces foreach -A run typecheck',
              test: 'yarn workspaces foreach -A run test',
            },
          },
          null,
          2
        ) + '\n'
      )
    );
    actions.push(
      write(
        'apps/api/package.json',
        JSON.stringify(
          {
            name: '@gotham/api',
            type: 'module',
            scripts: { dev: 'tsx watch src/index.ts', lint: 'eslint src', typecheck: 'tsc --noEmit', test: 'vitest run' },
            dependencies: { hono: '^4.0.0' },
            devDependencies: { tsx: '^4.0.0', typescript: '^5.0.0', vitest: '^2.0.0', eslint: '^9.0.0' },
          },
          null,
          2
        ) + '\n'
      )
    );
    actions.push(
      write(
        'apps/api/src/index.ts',
        `import { Hono } from 'hono';

const app = new Hono();
app.get('/health', (c) => c.json({ status: 'ok', db: 'ok', uptime_s: Math.floor(process.uptime()) }));
export default app;
`
      )
    );
    actions.push(
      write(
        'apps/web/package.json',
        JSON.stringify(
          {
            name: '@gotham/web',
            type: 'module',
            scripts: { dev: 'vite', build: 'vite build', lint: 'eslint src', typecheck: 'tsc --noEmit', test: 'vitest run' },
            dependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' },
            devDependencies: {
              vite: '^6.0.0',
              '@vitejs/plugin-react': '^4.0.0',
              typescript: '^5.0.0',
              vitest: '^2.0.0',
              eslint: '^9.0.0',
              tailwindcss: '^4.0.0',
              '@tailwindcss/vite': '^4.0.0',
            },
          },
          null,
          2
        ) + '\n'
      )
    );
    actions.push(
      write(
        'apps/web/src/index.css',
        `@import "tailwindcss";

@theme {
  --color-primary: oklch(0.55 0.2 250);
  --font-sans: system-ui, sans-serif;
}
`
      )
    );
    actions.push(
      write(
        'apps/web/src/main.tsx',
        `import { createRoot } from 'react-dom/client';
import './index.css';

function App() {
  return <main className="min-h-screen bg-primary text-white p-8 font-sans">Gotham</main>;
}

createRoot(document.getElementById('root')!).render(<App />);
`
      )
    );
    actions.push(write('apps/web/index.html', '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>\n'));
    // Drizzle ORM layer
    actions.push(
      write(
        'packages/db/package.json',
        JSON.stringify(
          {
            name: '@gotham/db',
            type: 'module',
            scripts: { typecheck: 'tsc --noEmit', generate: 'drizzle-kit generate', migrate: 'drizzle-kit migrate' },
            dependencies: { 'drizzle-orm': '^0.41.0', '@libsql/client': '^0.14.0' },
            devDependencies: { 'drizzle-kit': '^0.30.0', typescript: '^5.0.0' },
          },
          null,
          2
        ) + '\n'
      )
    );
    actions.push(
      write(
        'packages/db/src/client.ts',
        `import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';

const url = process.env.DATABASE_URL ?? 'file:local.db';
const authToken = process.env.DATABASE_AUTH_TOKEN;

export const client = createClient({ url, authToken });
export const db = drizzle(client);
`
      )
    );
    actions.push(
      write(
        'packages/db/src/schema/user.ts',
        `import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  email: text('email').notNull().unique(),
  createdAt: integer('created_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),
});
`
      )
    );
    actions.push(write('packages/db/src/schema/index.ts', "export * from './user';\n"));
    actions.push(
      write(
        'packages/db/drizzle.config.ts',
        `import type { Config } from 'drizzle-kit';

export default {
  schema: './src/schema/*.ts',
  out: './migrations',
  dialect: 'sqlite',
  dbCredentials: { url: process.env.DATABASE_URL ?? 'file:local.db' },
} satisfies Config;
`
      )
    );
    actions.push(
      write(
        'apps/api/src/db.ts',
        `export { db } from '@gotham/db/src/client';
export * from '@gotham/db/src/schema/index';
`
      )
    );

    actions.push(write('.env.example', 'PORT=3000\nDATABASE_URL=file:local.db\nDATABASE_AUTH_TOKEN=\n'));
    return actions;
  },
};

if (!preset || !PRESETS[preset]) {
  console.error(`Usage: node scripts/alfred-scaffold.mjs --preset <preset>`);
  console.error(`Available presets: ${Object.keys(PRESETS).join(', ')}`);
  process.exit(1);
}

const results = PRESETS[preset]();
console.log(JSON.stringify({ preset, dryRun, force, results }, null, 2));
process.exit(0);
