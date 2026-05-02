// Cloudflare Env Accessor — used by worker route handlers

export interface Env {
  DB: D1Database;
  STATEMENTS?: R2Bucket;
}

declare global {
  // eslint-disable-next-line no-var
  var __env: Env | undefined;
  // eslint-disable-next-line no-var
  var __origin: string | undefined;
}

export function getEnv(): Env {
  const env = globalThis.__env;
  if (!env) throw new Error('Cloudflare env not available (missing globalThis.__env)');
  return env;
}
