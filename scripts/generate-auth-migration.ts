import type { D1Database } from '@cloudflare/workers-types';
// Run only against an empty, disposable local D1 database.
import { getPlatformProxy } from 'wrangler';
import { getMigrations } from 'better-auth/db/migration';
import { createAuth } from '../src/worker/auth.ts';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const path = mkdtempSync(join(tmpdir(), 'atelier-auth-schema-'));
const platform = await getPlatformProxy<{ DB: D1Database }>({ persist: { path } });
try {
  const auth = createAuth({ DB: platform.env.DB, PUBLIC_ORIGIN: 'http://localhost:3000',
    BETTER_AUTH_SECRET: 'migration-only-placeholder-000000000000000',
    SERVICE_TOKEN: 'migration-only-placeholder-111111111111111' });
  const migrations = await getMigrations(auth.options);
  writeFileSync('migrations/0002_auth.sql', '-- Generated from Better Auth 1.7.30; no runtime migrations.\n' + await migrations.compileMigrations());
} finally { await platform.dispose(); rmSync(path, { recursive: true, force: true }); }
