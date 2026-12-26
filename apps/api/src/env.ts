import { z } from 'zod';

export const envSchema = z.object({
  ENVIRONMENT: z.enum(['dev', 'staging', 'production']).default('dev'),
  // ponytail: optional wrangler var — upgrade to typed binding when seed strategy locks
  SEED_DEV_ROSTER: z.string().optional(),
  /** F61 — encrypts the school's AI service key. A wrangler secret in staging and production. */
  AI_KEY_SECRET: z.string().min(16).optional(),
  /** F44 — map pictures with {z}/{x}/{y}, and who to credit. OpenStreetMap's own server when unset. */
  MAP_TILE_URL: z.string().url().optional(),
  MAP_CREDIT: z.string().optional(),
});

export type Env = z.infer<typeof envSchema> & {
  DB: D1Database;
  KV: KVNamespace;
  R2: R2Bucket;
};

export function parseEnv(raw: Record<string, unknown>): Env {
  envSchema.parse(raw);
  return raw as Env;
}
