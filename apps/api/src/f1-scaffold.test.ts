import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'fs';
import { join } from 'path';
import app from './index';

const root = join(import.meta.dirname, '../../..');

const mockEnv = {
  ENVIRONMENT: 'dev',
  DB: {
    prepare: () => ({
      first: async () => ({ ok: 1 }),
    }),
  },
  KV: {} as KVNamespace,
  R2: {} as R2Bucket,
};

describe('F1 monorepo scaffold', () => {
  it('F1-AC1: root package.json exists with workspace scripts', () => {
    const pkgPath = join(root, 'package.json');
    expect(existsSync(pkgPath)).toBe(true);
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    expect(pkg.scripts?.lint).toBeDefined();
    expect(pkg.scripts?.typecheck).toBeDefined();
  });

  it('F1-AC1: apps/api, apps/admin, apps/mobile package.json exist', () => {
    for (const appName of ['api', 'admin', 'mobile']) {
      expect(existsSync(join(root, 'apps', appName, 'package.json'))).toBe(true);
    }
  });

  it('F1-AC2: wrangler.jsonc declares D1, KV, R2 bindings', () => {
    const wranglerPath = join(root, 'apps/api/wrangler.jsonc');
    expect(existsSync(wranglerPath)).toBe(true);
    const wrangler = readFileSync(wranglerPath, 'utf8');
    expect(wrangler).toMatch(/d1_databases/i);
    expect(wrangler).toMatch(/kv_namespaces/i);
    expect(wrangler).toMatch(/r2_buckets/i);
  });

  it('F1-AC3: shared i18n locales en + ml', () => {
    expect(existsSync(join(root, 'packages/i18n/src/locales/en/common.json'))).toBe(true);
    expect(existsSync(join(root, 'packages/i18n/src/locales/ml/common.json'))).toBe(true);
  });

  it('F1-AC4: CI workflow exists', () => {
    expect(existsSync(join(root, '.github/workflows/ci.yml'))).toBe(true);
  });
});

describe('F1 health API', () => {
  it('F1-AC5: GET /v1/health returns 200 with status ok', async () => {
    const res = await app.request('/v1/health', {}, mockEnv);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ status: 'ok', db: 'ok', uptime_s: expect.any(Number) });
  });
});
