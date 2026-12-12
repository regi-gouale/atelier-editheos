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
  for (const file of ['0001_manuscript.sql', '0002_auth.sql', '0003_projects.sql', '0004_project_titles.sql', '0005_project_profiles.sql', '0006_chapter_creation.sql', '0007_chapter_plan_updates.sql', '0008_chapter_order.sql']) {
    const statements = readFileSync('migrations/' + file, 'utf8').replace(/^\s*--.*$/gm, '')
      .match(/CREATE TRIGGER[\s\S]*?\nEND;|(?:PRAGMA|CREATE TABLE|CREATE INDEX|CREATE UNIQUE INDEX)[\s\S]*?;/gi)!;
    await env.DB.batch(statements.map(sql => env.DB.prepare(sql)));
  }
  alice = (await signup('project-alice@example.test')).cookie;
  bob = (await signup('project-bob@example.test')).cookie;
}, 30_000);
afterAll(async () => { await platform?.dispose(); rmSync(path, { recursive: true, force: true }); });
let alice: string, bob: string;
const command = () => ({ mutationId: crypto.randomUUID(), title: 'Livre fictif', timeZone: 'Europe/Paris' });
it('requires a verified session and exact origin', async () => {
  expect((await request('/api/v1/projects', command())).status).toBe(401);
  expect((await request('/api/v1/projects', command(), alice, { Origin: 'https://foreign.example' })).status).toBe(403);
});
it('creates once under concurrent replay, persists after restart and hides another author', async () => {
  const c = command();
  const results = await Promise.all([request('/api/v1/projects', c, alice), request('/api/v1/projects', c, alice)]);
  expect(results.map(r => r.status)).toEqual([200, 200]);
  const receipt = await results[0].json();
  expect(await results[1].json()).toEqual(receipt);
  expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM project_creations WHERE mutation_id=?').bind(c.mutationId).first()).toEqual({ n: 1 });
  const route = '/api/v1/projects/' + receipt.spaceId;
  expect((await request(route, undefined, bob)).status).toBe(404);
  expect(await (await request(route, undefined, alice)).json()).toMatchObject({ title: c.title, manuscriptQuota: 2000, bookRevision: 0 });
  expect((await request('/api/v1/projects', { ...c, title: 'Autre' }, alice)).status).toBe(409);
  await platform.dispose(); await open();
  expect(await (await request('/api/v1/projects', c, alice)).json()).toEqual(receipt);
  expect((await request(route, undefined, alice)).status).toBe(200);
  await env.DB.prepare('UPDATE spaces SET owner_id=? WHERE id=?').bind('revoked', receipt.spaceId).run();
  expect((await request('/api/v1/projects', c, alice)).status).toBe(404);
}, 30_000);
it('rejects injected owner, quota, invalid timezone and malformed JSON without writes', async () => {
  for (const extra of [{ ownerId: 'bob' }, { manuscriptQuota: 999999 }, { timeZone: 'invalid' }])
    expect((await request('/api/v1/projects', { ...command(), ...extra }, alice)).status).toBe(400);
  const res = await worker.fetch(new Request(origin + '/api/v1/projects', { method: 'POST',
    headers: { Origin: origin, Cookie: alice, 'x-atelier-service-token': env.SERVICE_TOKEN }, body: '{' }), env);
  expect(res.status).toBe(400);
});
it('preserves empty draft and isolates identical mutation keys by actor', async () => {
  const c = { ...command(), title: '' };
  const a = await (await request('/api/v1/projects', c, alice)).json();
  const b = await (await request('/api/v1/projects', c, bob)).json();
  expect(a.spaceId).not.toBe(b.spaceId);
  expect(await (await request('/api/v1/projects/' + a.spaceId, undefined, alice)).json()).toMatchObject({ title: '' });
});
it('rolls back receipt and space when book creation fails', async () => {
  await env.DB.prepare("CREATE TRIGGER fail_book BEFORE INSERT ON books BEGIN SELECT RAISE(ABORT, 'test failure'); END").run();
  const c = command();
  const before = await env.DB.prepare('SELECT COUNT(*) AS n FROM spaces').first();
  expect((await request('/api/v1/projects', c, alice)).status).toBe(500);
  expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM spaces').first()).toEqual(before);
  expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM project_creations WHERE mutation_id=?').bind(c.mutationId).first()).toEqual({ n: 0 });
  await env.DB.prepare('DROP TRIGGER fail_book').run();
  expect((await request('/api/v1/projects', c, alice)).status).toBe(200);
});
it('lists only the current owner projects, with empty lists and no caching', async () => {
  const fresh = await signup('project-empty@example.test');
  expect(await (await request('/api/v1/projects', undefined, fresh.cookie)).json()).toEqual({ projects: [] });
  expect((await request('/api/v1/projects')).status).toBe(401);
  const a = await (await request('/api/v1/projects', command(), alice)).json();
  const b = await (await request('/api/v1/projects', command(), bob)).json();
  const response = await request('/api/v1/projects', undefined, alice);
  expect(response.headers.get('cache-control')).toBe('no-store');
  const { projects } = await response.json();
  expect(projects.some((p: { spaceId: string }) => p.spaceId === a.spaceId)).toBe(true);
  expect(projects.some((p: { spaceId: string }) => p.spaceId === b.spaceId)).toBe(false);
});
it('renames once, preserves text and activity, rejects stale writers and replays after restart', async () => {
  const project = await (await request('/api/v1/projects', command(), alice)).json();
  const route = '/api/v1/projects/' + project.spaceId;
  await env.DB.prepare('INSERT INTO chapters(space_id,book_id,id,content,word_count) VALUES(?,?,?,?,?)')
    .bind(project.spaceId, project.bookId, 'kept', 'Texte conservé', 2).run();
  const c = { mutationId: crypto.randomUUID(), expectedRevision: 0, title: 'Nouveau titre' };
  expect((await request(route + '/title', c)).status).toBe(401);
  expect((await request(route + '/title', c, bob)).status).toBe(404);
  const results = await Promise.all([request(route + '/title', c, alice), request(route + '/title', c, alice)]);
  expect(results.map(r => r.status)).toEqual([200, 200]);
  const receipt = await results[0].json();
  expect(await results[1].json()).toEqual(receipt);
  expect(receipt).toMatchObject({ title: c.title, bookRevision: 1 });
  expect((await request(route + '/title', { ...c, title: 'Changed' }, alice)).status).toBe(409);
  expect((await request(route + '/title', { ...c, mutationId: crypto.randomUUID() }, alice)).status).toBe(412);
  const alternatives = await Promise.all(['A', 'B'].map(title => request(route + '/title', {
    mutationId: crypto.randomUUID(), expectedRevision: 1, title,
  }, alice)));
  expect(alternatives.map(r => r.status).sort()).toEqual([200, 412]);
  expect(await env.DB.prepare('SELECT content,revision FROM chapters WHERE space_id=?').bind(project.spaceId).first())
    .toEqual({ content: 'Texte conservé', revision: 0 });
  expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM manuscript_events WHERE space_id=?').bind(project.spaceId).first()).toEqual({ n: 0 });
  await platform.dispose(); await open();
  expect(await (await request(route + '/title', c, alice)).json()).toEqual(receipt);
  expect(await (await request(route, undefined, alice)).json()).toMatchObject({ bookRevision: 2 });
  await env.DB.prepare('UPDATE spaces SET owner_id=? WHERE id=?').bind('revoked', project.spaceId).run();
  expect((await request(route + '/title', c, alice)).status).toBe(404);
}, 30_000);
it('validates title mutations and rolls back title, revision and receipt on storage failure', async () => {
  const project = await (await request('/api/v1/projects', command(), alice)).json();
  const route = '/api/v1/projects/' + project.spaceId;
  const c = { mutationId: crypto.randomUUID(), expectedRevision: 0, title: '' };
  for (const extra of [{ title: 'x'.repeat(301) }, { expectedRevision: -1 }, { ownerId: 'bob' }])
    expect((await request(route + '/title', { ...c, ...extra }, alice)).status).toBe(400);
  expect((await request(route + '/title', c, alice, { Origin: 'https://foreign.test' })).status).toBe(403);
  expect((await request(route + '/title', undefined, alice)).status).toBe(405);
  await env.DB.prepare("CREATE TRIGGER fail_title BEFORE UPDATE ON books BEGIN SELECT RAISE(ABORT,'test failure'); END").run();
  try {
    expect((await request(route + '/title', c, alice)).status).toBe(500);
    expect(await (await request(route, undefined, alice)).json()).toMatchObject({ title: 'Livre fictif', bookRevision: 0 });
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM project_title_mutations WHERE space_id=?').bind(project.spaceId).first()).toEqual({ n: 0 });
  } finally { await env.DB.prepare('DROP TRIGGER fail_title').run(); }
  expect((await request(route + '/title', c, alice)).status).toBe(200);
  expect(await (await request(route, undefined, alice)).json()).toMatchObject({ title: '', bookRevision: 1 });
});

it('saves incomplete and oversized profile drafts once, preserving quota and activity across restart', async () => {
  const { emptyProfile } = await import('../src/server/projects');
  const project = await (await request('/api/v1/projects', command(), alice)).json();
  const route = '/api/v1/projects/' + project.spaceId;
  expect(await (await request(route, undefined, alice)).json()).toMatchObject({ profile: emptyProfile });
  const profile = { ...emptyProfile, subject: 'sujet '.repeat(2001), targetReader: 'lecteur '.repeat(1001), targetWords: 45000 };
  const c = { mutationId: crypto.randomUUID(), expectedRevision: 0, profile };
  expect((await request(route + '/profile', c)).status).toBe(401);
  expect((await request(route + '/profile', c, bob)).status).toBe(404);
  const results = await Promise.all([request(route + '/profile', c, alice), request(route + '/profile', c, alice)]);
  expect(results.map(r => r.status)).toEqual([200, 200]);
  const receipt = await results[0].json();
  expect(await results[1].json()).toEqual(receipt);
  expect(receipt).toMatchObject({ profile, bookRevision: 1, counts: { subjectWords: 2001, targetReaderWords: 1001 } });
  expect((await request(route + '/profile', { ...c, profile: emptyProfile }, alice)).status).toBe(409);
  const race = await Promise.all([
    request(route + '/profile', { ...c, mutationId: crypto.randomUUID(), expectedRevision: 1 }, alice),
    request(route + '/title', { mutationId: crypto.randomUUID(), expectedRevision: 1, title: 'Concurrent' }, alice),
  ]);
  expect(race.map(r => r.status).sort()).toEqual([200, 412]);
  await platform.dispose(); await open();
  expect(await (await request(route + '/profile', c, alice)).json()).toEqual(receipt);
  expect(await (await request(route, undefined, alice)).json()).toMatchObject({ profile, bookRevision: 2, manuscriptQuota: 2000 });
  expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM manuscript_events WHERE space_id=?').bind(project.spaceId).first()).toEqual({ n: 0 });
  await env.DB.prepare('UPDATE spaces SET owner_id=? WHERE id=?').bind('revoked', project.spaceId).run();
  expect((await request(route + '/profile', c, alice)).status).toBe(404);
}, 30_000);
it('rejects invalid profile commands and rolls back profile, revision and receipt on failure', async () => {
  const { emptyProfile } = await import('../src/server/projects');
  const project = await (await request('/api/v1/projects', command(), alice)).json();
  const route = '/api/v1/projects/' + project.spaceId;
  const c = { mutationId: crypto.randomUUID(), expectedRevision: 0, profile: emptyProfile };
  for (const extra of [{ targetWords: -1 }, { targetDate: '2027-02-30' }, { ownerId: 'bob' }])
    expect((await request(route + '/profile', { ...c, profile: { ...emptyProfile, ...extra } }, alice)).status).toBe(400);
  expect((await request(route + '/profile', c, alice, { Origin: 'https://foreign.test' })).status).toBe(403);
  expect((await request(route + '/profile', undefined, alice)).status).toBe(405);
  expect((await request(route + '/profile', { ...c, padding: 'x'.repeat(524288) }, alice)).status).toBe(413);
  await env.DB.prepare("CREATE TRIGGER fail_profile BEFORE UPDATE ON books BEGIN SELECT RAISE(ABORT,'test failure'); END").run();
  try {
    expect((await request(route + '/profile', c, alice)).status).toBe(500);
    expect(await (await request(route, undefined, alice)).json()).toMatchObject({ bookRevision: 0, profile: emptyProfile });
    for (const table of ['project_profiles', 'project_profile_mutations'])
      expect(await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE space_id=?`).bind(project.spaceId).first()).toEqual({ n: 0 });
  } finally { await env.DB.prepare('DROP TRIGGER fail_profile').run(); }
  expect((await request(route + '/profile', c, alice)).status).toBe(200);
});

const chapterCommand = (expectedRevision = 0) => ({ mutationId: crypto.randomUUID(), expectedRevision,
  title: '', objective: '', ideas: [], targetWords: null });
it('creates incomplete chapter plans once, isolates owners, and persists replay after restart', async () => {
  const project = await (await request('/api/v1/projects', command(), alice)).json();
  const route = '/api/v1/projects/' + project.spaceId + '/chapters';
  const c = chapterCommand();
  expect((await request(route, c)).status).toBe(401);
  expect((await request(route, c, bob)).status).toBe(404);
  expect((await request(route, undefined, bob)).status).toBe(404);
  expect(await (await request(route, undefined, alice)).json()).toEqual({ bookRevision: 0, chapters: [] });
  const results = await Promise.all([request(route, c, alice), request(route, c, alice)]);
  expect(results.map(r => r.status)).toEqual([200, 200]);
  const receipt = await results[0].json();
  expect(await results[1].json()).toEqual(receipt);
  expect((await request(route, { ...c, title: 'Changed' }, alice)).status).toBe(409);
  expect((await request(route, chapterCommand(), alice)).status).toBe(412);
  const rich = { ...chapterCommand(1), title: 'Chapitre fictif', objective: 'Objectif', ideas: ['A', 'B', 'C', 'D'], targetWords: 12000 };
  expect((await request(route, rich, alice)).status).toBe(200);
  const list = await (await request(route, undefined, alice)).json();
  expect(list.bookRevision).toBe(2);
  expect(list.chapters).toHaveLength(2);
  expect(list.chapters[0]).toMatchObject({ chapterId: receipt.chapterId, position: 1, title: '', revision: 0, wordCount: 0 });
  expect(list.chapters[1]).toMatchObject({ position: 2, ideas: rich.ideas, targetWords: 12000 });
  expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM manuscript_events WHERE space_id=?').bind(project.spaceId).first()).toEqual({ n: 0 });
  await platform.dispose(); await open();
  expect(await (await request(route, c, alice)).json()).toEqual(receipt);
  expect(await (await request(route, undefined, alice)).json()).toEqual(list);
  await env.DB.prepare('UPDATE spaces SET owner_id=? WHERE id=?').bind('revoked', project.spaceId).run();
  expect((await request(route, c, alice)).status).toBe(404);
}, 30_000);
it('rolls back chapter creation entirely and serializes concurrent plan additions', async () => {
  const project = await (await request('/api/v1/projects', command(), alice)).json();
  const route = '/api/v1/projects/' + project.spaceId + '/chapters';
  const c = chapterCommand();
  await env.DB.prepare("CREATE TRIGGER fail_plan BEFORE INSERT ON chapter_plans BEGIN SELECT RAISE(ABORT,'test failure'); END").run();
  try {
    expect((await request(route, c, alice)).status).toBe(500);
    expect(await (await request(route, undefined, alice)).json()).toEqual({ bookRevision: 0, chapters: [] });
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM chapter_creations WHERE space_id=?').bind(project.spaceId).first()).toEqual({ n: 0 });
  } finally { await env.DB.prepare('DROP TRIGGER fail_plan').run(); }
  const race = await Promise.all([request(route, c, alice), request(route, chapterCommand(), alice)]);
  expect(race.map(r => r.status).sort()).toEqual([200, 412]);
});
it('exposes private chapter text with durable replay, optimistic concurrency and shared quota', async () => {
  const project = await (await request('/api/v1/projects', command(), alice)).json();
  const base = '/api/v1/projects/' + project.spaceId + '/chapters';
  const chapter = await (await request(base, chapterCommand(), alice)).json();
  const other = await (await request(base, chapterCommand(1), alice)).json();
  const route = base + '/' + chapter.chapterId;
  const c = { mutationId: crypto.randomUUID(), expectedRevision: 0, content: 'mot '.repeat(1999) };
  expect((await request(route, c)).status).toBe(401);
  expect((await request(route, c, bob)).status).toBe(404);
  expect((await request(route, undefined, bob)).status).toBe(404);
  expect((await request(route, c, alice, { Origin: 'https://foreign.test' })).status).toBe(403);
  expect((await request(route, { ...c, actorId: 'bob' }, alice)).status).toBe(400);
  expect((await request(route, { ...c, chapterId: other.chapterId }, alice)).status).toBe(400);
  const receipt = await (await request(route, c, alice)).json();
  expect(receipt).toMatchObject({ revision: 1, bookRevision: 3, wordCount: 1999 });
  expect((await request(base + '/' + other.chapterId, { ...c, mutationId: crypto.randomUUID(), content: 'deux mots' }, alice)).status).toBe(422);
  expect((await request(route, { ...c, content: 'autre' }, alice)).status).toBe(409);
  expect((await request(route, { ...c, mutationId: crypto.randomUUID() }, alice)).status).toBe(412);
  const read = await request(route, undefined, alice);
  expect(read.headers.get('cache-control')).toBe('no-store');
  expect(await read.json()).toMatchObject({ content: c.content, revision: 1 });
  await platform.dispose(); await open();
  expect(await (await request(route, c, alice)).json()).toEqual(receipt);
  expect(await (await request(route, undefined, alice)).json()).toMatchObject({ content: c.content });
  await env.DB.prepare('UPDATE spaces SET owner_id=? WHERE id=?').bind('revoked', project.spaceId).run();
  expect((await request(route, c, alice)).status).toBe(404);
}, 30_000);
it('rejects invalid chapter plans and malformed or oversized text without writes', async () => {
  const project = await (await request('/api/v1/projects', command(), alice)).json();
  const base = '/api/v1/projects/' + project.spaceId + '/chapters';
  for (const extra of [{ targetWords: -1 }, { title: 'x'.repeat(301) }, { ownerId: 'bob' }])
    expect((await request(base, { ...chapterCommand(), ...extra }, alice)).status).toBe(400);
  const chapter = await (await request(base, chapterCommand(), alice)).json();
  const route = base + '/' + chapter.chapterId;
  for (const content of ['x'.repeat(500001), null])
    expect((await request(route, { mutationId: crypto.randomUUID(), expectedRevision: 0, content }, alice)).status).toBe(400);
  expect((await request(route, { padding: 'x'.repeat(2097152) }, alice)).status).toBe(413);
  const malformed = new Request(origin + route, { method: 'POST', headers: {
    Origin: origin, Cookie: alice, 'x-atelier-service-token': env.SERVICE_TOKEN }, body: '{' });
  expect((await worker.fetch(malformed, env)).status).toBe(400);
  expect(await (await request(route, undefined, alice)).json()).toMatchObject({ content: '', revision: 0 });
});

it('updates a plan once without changing manuscript, persists replay and rechecks ownership', async () => {
  const project = await (await request('/api/v1/projects', command(), alice)).json();
  const base = '/api/v1/projects/' + project.spaceId + '/chapters';
  const chapter = await (await request(base, chapterCommand(), alice)).json();
  const textRoute = base + '/' + chapter.chapterId;
  await request(textRoute, { mutationId: crypto.randomUUID(), expectedRevision: 0, content: 'Texte conservé' }, alice);
  const route = textRoute + '/plan';
  const c = { ...chapterCommand(2), title: 'Nouveau titre', objective: 'But', ideas: ['A', 'B'], targetWords: 12000 };
  expect((await request(route, c)).status).toBe(401);
  expect((await request(route, c, bob)).status).toBe(404);
  expect((await request(route, c, alice, { Origin: 'https://foreign.test' })).status).toBe(403);
  expect((await request(route, { ...c, ownerId: 'bob' }, alice)).status).toBe(400);
  const responses = await Promise.all([request(route, c, alice), request(route, c, alice)]);
  expect(responses.map(r => r.status)).toEqual([200, 200]);
  const receipt = await responses[0].json();
  expect(await responses[1].json()).toEqual(receipt);
  expect(receipt).toMatchObject({ title: c.title, ideas: c.ideas, bookRevision: 3 });
  expect((await request(route, { ...c, title: 'autre' }, alice)).status).toBe(409);
  expect((await request(route, { ...c, mutationId: crypto.randomUUID() }, alice)).status).toBe(412);
  expect(await (await request(textRoute, undefined, alice)).json()).toMatchObject({ content: 'Texte conservé', revision: 1, wordCount: 2 });
  expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM manuscript_events WHERE space_id=?').bind(project.spaceId).first()).toEqual({ n: 1 });
  await platform.dispose(); await open();
  expect(await (await request(route, c, alice)).json()).toEqual(receipt);
  expect((await (await request(base, undefined, alice)).json()).chapters[0]).toMatchObject({ title: c.title, objective: c.objective, ideas: c.ideas, targetWords: c.targetWords });
  await env.DB.prepare('UPDATE spaces SET owner_id=? WHERE id=?').bind('revoked', project.spaceId).run();
  expect((await request(route, c, alice)).status).toBe(404);
}, 30_000);
it('rolls back plan changes and serializes plan versus text writes', async () => {
  const project = await (await request('/api/v1/projects', command(), alice)).json();
  const base = '/api/v1/projects/' + project.spaceId + '/chapters';
  const chapter = await (await request(base, chapterCommand(), alice)).json();
  const route = base + '/' + chapter.chapterId + '/plan';
  const c = { ...chapterCommand(1), title: 'Après' };
  await env.DB.prepare("CREATE TRIGGER fail_plan_update BEFORE UPDATE ON books BEGIN SELECT RAISE(ABORT,'test failure'); END").run();
  try {
    expect((await request(route, c, alice)).status).toBe(500);
    expect((await (await request(base, undefined, alice)).json()).chapters[0].title).toBe('');
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM chapter_plan_mutations WHERE space_id=?').bind(project.spaceId).first()).toEqual({ n: 0 });
  } finally { await env.DB.prepare('DROP TRIGGER fail_plan_update').run(); }
  const race = await Promise.all([request(route, c, alice), request(route, { ...c, mutationId: crypto.randomUUID(), title: 'Concurrent' }, alice)]);
  expect(race.map(r => r.status).sort()).toEqual([200, 412]);
  await request(base + '/' + chapter.chapterId, { mutationId: crypto.randomUUID(), expectedRevision: 0, content: 'Texte' }, alice);
  expect((await request(route, { ...chapterCommand(2) }, alice)).status).toBe(412);
  expect((await request(route, { ...chapterCommand(3) }, alice)).status).toBe(200);
  expect((await request(route, undefined, alice)).status).toBe(405);
});
it('reorders complete plans atomically with authorized durable replay and no text activity', async () => {
  const project = await (await request('/api/v1/projects', command(), alice)).json();
  const base = '/api/v1/projects/' + project.spaceId + '/chapters';
  const ids: string[] = [];
  for (let i = 0; i < 3; i++) ids.push((await (await request(base, { ...chapterCommand(i), title: 'Chapitre ' + i }, alice)).json()).chapterId);
  await request(base + '/' + ids[0], { mutationId: crypto.randomUUID(), expectedRevision: 0, content: 'Texte conservé' }, alice);
  const textBefore = await (await request(base + '/' + ids[0], undefined, alice)).json();
  const activityBefore = await env.DB.prepare('SELECT * FROM manuscript_events WHERE space_id=?').bind(project.spaceId).all();
  const c = { mutationId: crypto.randomUUID(), expectedRevision: 4, chapterIds: [...ids].reverse() };
  const route = base + '/order';
  expect((await request(route, c)).status).toBe(401);
  expect((await request(route, c, bob)).status).toBe(404);
  expect((await request(route, c, alice, { Origin: 'https://foreign.example' })).status).toBe(403);
  expect((await request(route, { ...c, ownerId: 'injected' }, alice)).status).toBe(400);
  for (const chapterIds of [ids.slice(1), [ids[0], ids[0], ids[2]], [ids[0], ids[1], crypto.randomUUID()]])
    expect((await request(route, { ...c, chapterIds }, alice)).status).toBe(400);
  const results = await Promise.all([request(route, c, alice), request(route, c, alice)]);
  expect(results.map(r => r.status)).toEqual([200, 200]);
  const receipt = await results[0].json();
  expect(await results[1].json()).toEqual(receipt);
  expect(receipt).toMatchObject({ bookRevision: 5, chapterIds: c.chapterIds });
  const listed = await (await request(base, undefined, alice)).json();
  expect(listed.chapters.map((x: { chapterId: string }) => x.chapterId)).toEqual(c.chapterIds);
  expect(listed.chapters.map((x: { position: number }) => x.position)).toEqual([1, 2, 3]);
  expect(await (await request(base + '/' + ids[0], undefined, alice)).json()).toEqual(textBefore);
  expect((await env.DB.prepare('SELECT * FROM manuscript_events WHERE space_id=?').bind(project.spaceId).all()).results).toEqual(activityBefore.results);
  expect((await request(route, { ...c, chapterIds: ids }, alice)).status).toBe(409);
  expect((await request(route, { ...c, mutationId: crypto.randomUUID() }, alice)).status).toBe(412);
  await platform.dispose(); await open();
  expect(await (await request(route, c, alice)).json()).toEqual(receipt);
  expect((await (await request(base, undefined, alice)).json()).chapters.map((x: { chapterId: string }) => x.chapterId)).toEqual(c.chapterIds);
  await env.DB.prepare('UPDATE spaces SET owner_id=? WHERE id=?').bind('revoked', project.spaceId).run();
  expect((await request(route, c, alice)).status).toBe(404);
}, 30_000);
it('rolls back intermediate ranks and receipt on failure, serializes competing order and creation', async () => {
  const project = await (await request('/api/v1/projects', command(), alice)).json();
  const base = '/api/v1/projects/' + project.spaceId + '/chapters';
  const a = await (await request(base, chapterCommand(), alice)).json();
  const b = await (await request(base, chapterCommand(1), alice)).json();
  const c = { mutationId: crypto.randomUUID(), expectedRevision: 2, chapterIds: [b.chapterId, a.chapterId] };
  await env.DB.prepare("CREATE TRIGGER fail_order BEFORE UPDATE ON books BEGIN SELECT RAISE(ABORT,'test failure'); END").run();
  try {
    expect((await request(base + '/order', c, alice)).status).toBe(500);
    const listed = await (await request(base, undefined, alice)).json();
    expect(listed.bookRevision).toBe(2);
    expect(listed.chapters.map((x: { position: number }) => x.position)).toEqual([1, 2]);
    expect(listed.chapters.map((x: { chapterId: string }) => x.chapterId)).toEqual([a.chapterId, b.chapterId]);
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM chapter_order_mutations WHERE space_id=?').bind(project.spaceId).first()).toEqual({ n: 0 });
  } finally { await env.DB.prepare('DROP TRIGGER fail_order').run(); }
  const race = await Promise.all([request(base + '/order', c, alice), request(base, chapterCommand(2), alice)]);
  expect(race.map(r => r.status).sort()).toEqual([200, 412]);
  const listed = await (await request(base, undefined, alice)).json();
  expect(listed.bookRevision).toBe(3);
  expect(listed.chapters.map((x: { position: number }) => x.position)).toEqual(listed.chapters.map((_: unknown, i: number) => i + 1));
  expect((await request(base + '/order', undefined, alice)).status).toBe(405);
});
