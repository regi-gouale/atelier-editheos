import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const vars = Object.fromEntries(readFileSync('.dev.vars', 'utf8').trim().split('\n').map(l => { const i = l.indexOf('='); return [l.slice(0,i), l.slice(i+1)]; }));
const call = (path, body, cookie, extra = {}) => fetch('http://127.0.0.1:8787' + path, {
  method: body === undefined ? 'GET' : 'POST', headers: { Origin: vars.PUBLIC_ORIGIN,
    'x-atelier-service-token': vars.SERVICE_TOKEN, 'Content-Type': 'application/json',
    ...(cookie ? { Cookie: cookie } : {}), ...extra },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
assert.equal((await call('/api/v1/me')).status, 401);
const res = await call('/api/auth/sign-up/email', { email: `${randomUUID()}@example.test`, name: 'Fictif HTTP', password: 'Local-fictitious-123!' });
assert.equal(res.status, 200, await res.clone().text());
const cookie = res.headers.get('set-cookie').split(';')[0];
assert.match(res.headers.get('set-cookie'), /httponly/i);
assert.match(res.headers.get('set-cookie'), /samesite=lax/i);
assert.equal((await call('/api/v1/me', undefined, cookie)).status, 200);
assert.equal((await call('/api/v1/me', undefined, cookie, { 'x-atelier-service-token': '' })).status, 401);
assert.equal((await call('/api/auth/sign-out', {}, cookie, { Origin: 'https://foreign.example' })).status, 403);
assert.equal((await call('/api/auth/sign-out', {}, cookie, { Origin: '' })).status, 403);
assert.equal((await call('/api/auth/sign-out', {}, cookie)).status, 200);
assert.equal((await call('/api/v1/me', undefined, cookie)).status, 401);
console.log('10 assertions HTTP Worker local réussies');
