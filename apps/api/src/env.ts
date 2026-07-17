import { z } from 'zod';

export const envSchema = z.object({
  ENVIRONMENT: z.enum(['dev', 'staging', 'production']).default('dev'),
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
