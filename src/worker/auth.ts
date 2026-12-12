import type { D1Database } from '@cloudflare/workers-types';
import { betterAuth } from 'better-auth';

export interface Env {
  DB: D1Database;
  DEMO_MANUSCRIPT_QUOTA?: string;
  BETTER_AUTH_SECRET: string;
  PUBLIC_ORIGIN: string;
  SERVICE_TOKEN: string;
}

export function createAuth(env: Env) {
  if (!env.BETTER_AUTH_SECRET || env.BETTER_AUTH_SECRET.length < 32 ||
      !env.SERVICE_TOKEN || env.SERVICE_TOKEN.length < 32) throw new Error('AUTH_CONFIGURATION');
  const origin = new URL(env.PUBLIC_ORIGIN);
  if (origin.origin !== env.PUBLIC_ORIGIN || (origin.protocol !== 'https:' &&
      !(origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname)))) {
    throw new Error('AUTH_ORIGIN_CONFIGURATION');
  }
  return betterAuth({
    database: env.DB,
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.PUBLIC_ORIGIN,
    trustedOrigins: [env.PUBLIC_ORIGIN],
    // Local demonstration only: no mail provider or verification claim.
    emailAndPassword: { enabled: true, minPasswordLength: 12 },
    session: { cookieCache: { enabled: false } },
    rateLimit: { enabled: true, storage: 'database' },
    advanced: { useSecureCookies: origin.protocol === 'https:' },
  });
}
