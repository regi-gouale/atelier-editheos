import { afterAll, beforeAll, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { D1Database } from '@cloudflare/workers-types';
import worker from '../src/worker/index';
import type { Env } from '../src/worker/auth';
const path = mkdtempSync(join(tmpdir(), 'atelier-auth-test-'));
let platform: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
let env: Env;
const origin = 'http://localhost:3000';
async function open() {
  platform = await getPlatformProxy<{ DB: D1Database }>({ persist: { path } });
  env = { DB: platform.env.DB, PUBLIC_ORIGIN: origin,
    BETTER_AUTH_SECRET: 'test-only-fictitious-secret-00000000000000000',
    SERVICE_TOKEN: 'test-only-fictitious-service-11111111111111111' };
}
function request(path: string, body?: unknown, cookie?: string, headers: Record<string,string> = {}) {
  return worker.fetch(new Request(origin + path, { method: body === undefined ? 'GET' : 'POST',
    headers: { 'x-atelier-service-token': env.SERVICE_TOKEN, Origin: origin,
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(cookie ? { Cookie: cookie } : {}), ...headers },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), env);
}
async function signup(email: string) {
  const res = await request('/api/auth/sign-up/email', { email, password: 'Fictitious-password-123!', name: 'Auteur fictif' });
  expect(res.status, await res.clone().text()).toBe(200);
  return { cookie: res.headers.get('set-cookie')!.split(';')[0], data: await res.json() };
}
beforeAll(async () => {
  await open();
  const sql = readFileSync('migrations/0002_auth.sql', 'utf8').replace(/^--.*$/gm, '');
  await env.DB.batch(sql.split(';').filter(s => s.trim()).map(s => env.DB.prepare(s)));
}, 30_000);
afterAll(async () => { await platform?.dispose(); rmSync(path, { recursive: true, force: true }); });
it('requires service credential independently from session and ignores injected identity', async () => {
  expect((await request('/api/v1/me', undefined, undefined, { 'x-atelier-service-token': '' })).status).toBe(401);
  expect((await request('/api/v1/me', undefined, undefined, { 'x-user-id': 'alice' })).status).toBe(401);
});
it('creates a persistent account with hashed password and non-cacheable private response', async () => {
  const { cookie, data } = await signup('alice@example.test');
  expect(cookie).toContain('better-auth.session_token');
  const response = await request('/api/v1/me', undefined, cookie);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(await response.json()).toMatchObject({ userId: data.user.id, emailVerified: false });
  const account = await env.DB.prepare('SELECT password FROM account WHERE userId=?').bind(data.user.id).first<{password:string}>();
  expect(account!.password).not.toContain('Fictitious-password');
  await platform.dispose(); await open();
  expect((await request('/api/v1/me', undefined, cookie)).status).toBe(200);
}, 30_000);
it('rejects invalid password, logs in, and revokes the session immediately on logout', async () => {
  expect((await request('/api/auth/sign-in/email', { email: 'alice@example.test', password: 'wrong-password' })).status).toBe(401);
  const login = await request('/api/auth/sign-in/email', { email: 'alice@example.test', password: 'Fictitious-password-123!' });
  expect(login.status).toBe(200);
  const cookie = login.headers.get('set-cookie')!.split(';')[0];
  expect((await request('/api/auth/sign-out', {}, cookie)).status).toBe(200);
  expect((await request('/api/v1/me', undefined, cookie)).status).toBe(401);
});
it('rejects foreign origin mutations and altered cookies', async () => {
  const { cookie } = await signup('bob@example.test');
  expect((await request('/api/auth/sign-out', {}, cookie, { Origin: 'https://foreign.example' })).status).toBe(403);
  expect((await request('/api/v1/me', undefined, cookie + 'corrupt')).status).toBe(401);
  expect((await request('/api/v1/me', undefined, cookie)).status).toBe(200);
});
it('checks expiration in D1 without a cookie cache', async () => {
  const { cookie, data } = await signup('expired@example.test');
  await env.DB.prepare('UPDATE session SET expiresAt=? WHERE userId=?').bind(0, data.user.id).run();
  expect((await request('/api/v1/me', undefined, cookie)).status).toBe(401);
});
it('keeps manuscript mutation endpoints unexposed and fails closed on configuration error', async () => {
  expect((await request('/api/v1/chapters/save', {})).status).toBe(404);
  const res = await worker.fetch(new Request(origin + '/api/v1/me'), { ...env, BETTER_AUTH_SECRET: '' });
  expect(res.status).toBe(500);
  expect(await res.json()).toEqual({ error: 'INTERNAL_ERROR' });
});
