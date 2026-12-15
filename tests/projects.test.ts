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
  for (const file of ['0001_manuscript.sql', '0002_auth.sql', '0003_projects.sql', '0004_project_titles.sql', '0005_project_profiles.sql', '0006_chapter_creation.sql', '0007_chapter_plan_updates.sql', '0008_chapter_order.sql', '0009_project_dossiers.sql', '0010_editorial.sql','0011_writing_calendar.sql','0012_editorial_outbox.sql','0013_editorial_reconciliation.sql','0014_editorial_history.sql','0015_rich_document.sql']) {
    const statements = readFileSync('migrations/' + file, 'utf8').replace(/^\s*--.*$/gm, '')
      .match(/CREATE TRIGGER[\s\S]*?\nEND;|(?:PRAGMA|ALTER TABLE|DROP TRIGGER|CREATE TABLE|CREATE INDEX|CREATE UNIQUE INDEX)[\s\S]*?;/gi)!;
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
it('saves incomplete dossiers, rejects submission, retains immutable reader snapshot and durable replay', async () => {
  const {spaceId}=await (await request('/api/v1/projects',command(),alice)).json();
  const route=`/api/v1/projects/${spaceId}/dossier`;
  expect((await request(route)).status).toBe(401);
  expect((await request(route,undefined,bob)).status).toBe(404);
  const answers={experience:'',motivation:'',origin:'',existingBooks:'',difference:'',message:''};
  const draft={mutationId:crypto.randomUUID(),expectedRevision:0,answers};
  const saved=await request(route+'/draft',draft,alice); expect(saved.status).toBe(200);
  const receipt=await saved.json();
  expect((await request(route+'/submit',{mutationId:crypto.randomUUID(),expectedRevision:1},alice)).status).toBe(422);
  expect((await request(route+'/draft',{...draft,answers:{...answers,motivation:'autre'}},alice)).status).toBe(409);
  const profile=(await (await request(`/api/v1/projects/${spaceId}`,undefined,alice)).json()).profile;
  expect((await request(`/api/v1/projects/${spaceId}/profile`,{mutationId:crypto.randomUUID(),expectedRevision:1,profile:{...profile,subject:'Sujet fictif',targetReader:'Lecteur initial'}},alice)).status).toBe(200);
  const complete=Object.fromEntries(Object.keys(answers).map(k=>[k,'Réponse fictive']));
  expect((await request(route+'/draft',{mutationId:crypto.randomUUID(),expectedRevision:2,answers:complete},alice)).status).toBe(200);
  const submission={mutationId:crypto.randomUUID(),expectedRevision:3};
  const responses=await Promise.all([request(route+'/submit',submission,alice),request(route+'/submit',submission,alice)]);
  expect(responses.map(r=>r.status)).toEqual([200,200]); const snapshot=await responses[0].json(); expect(await responses[1].json()).toEqual(snapshot);
  expect(snapshot.snapshot.reader).toBe('Lecteur initial');
  expect((await request(`/api/v1/projects/${spaceId}/profile`,{mutationId:crypto.randomUUID(),expectedRevision:4,profile:{...profile,subject:'Sujet modifié',targetReader:'Nouveau lecteur'}},alice)).status).toBe(200);
  expect(await (await request(route+'/submit',submission,alice)).json()).toEqual(snapshot);
  expect(await (await request(route+'/draft',draft,alice)).json()).toEqual(receipt);
  const history=await (await request(route,undefined,alice)).json();expect(history.history[0].snapshot.reader).toBe('Lecteur initial');
  await platform.dispose();await open();expect(await (await request(route+'/submit',submission,alice)).json()).toEqual(snapshot);
  await env.DB.prepare('UPDATE spaces SET owner_id=? WHERE id=?').bind('revoked',spaceId).run();
  expect((await request(route+'/submit',submission,alice)).status).toBe(404);
},30000);
it('checks plan completeness, exact count, revision and rolls back dossier failures',async()=>{
  const {spaceId}=await (await request('/api/v1/projects',command(),alice)).json();const root=`/api/v1/projects/${spaceId}`;
  expect((await request(root+'/dossier/plan',{mutationId:crypto.randomUUID(),expectedRevision:0,chapterCount:1},alice)).status).toBe(422);
  const create={mutationId:crypto.randomUUID(),expectedRevision:0,title:'Départ',objective:'Objectif',ideas:['Un','Deux'],targetWords:1000};
  expect((await request(root+'/chapters',create,alice)).status).toBe(200);
  const c={mutationId:crypto.randomUUID(),expectedRevision:1,chapterCount:1};
  expect((await request(root+'/dossier/plan',{...c,chapterCount:2},alice)).status).toBe(422);
  expect((await request(root+'/dossier/plan',{...c,expectedRevision:0},alice)).status).toBe(412);
  const result=await request(root+'/dossier/plan',c,alice);expect(result.status).toBe(200);
  expect((await result.json()).snapshot.totalTargetWords).toBe(1000);
  await env.DB.prepare("CREATE TRIGGER dossier_test_fail BEFORE UPDATE ON books BEGIN SELECT RAISE(ABORT,'test failure'); END").run();
  const fail={mutationId:crypto.randomUUID(),expectedRevision:2,chapterCount:1};
  expect((await request(root+'/dossier/plan',fail,alice)).status).toBe(500);
  await env.DB.prepare('DROP TRIGGER dossier_test_fail').run();
  expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM dossier_mutations WHERE mutation_id=?').bind(fail.mutationId).first()).toEqual({n:0});
  expect((await (await request(root+'/dossier',undefined,alice)).json()).bookRevision).toBe(2);
});
it('keeps over-limit subject and reader drafts, permits exact limits and rejects identity injection',async()=>{
 const {spaceId}=await (await request('/api/v1/projects',command(),alice)).json();const root=`/api/v1/projects/${spaceId}`;
 const answers={experience:'Expérience',motivation:'Motivation',origin:'Origine',existingBooks:'Livres',difference:'Différence',message:'Message'};
 expect((await request(root+'/dossier/draft',{mutationId:crypto.randomUUID(),expectedRevision:0,answers,actorId:'forged'},alice)).status).toBe(400);
 expect((await request(root+'/dossier/draft',{mutationId:crypto.randomUUID(),expectedRevision:0,answers},alice,{Origin:'https://evil.test'})).status).toBe(403);
 expect((await request(root+'/dossier/draft',{mutationId:crypto.randomUUID(),expectedRevision:0,answers},alice)).status).toBe(200);
 const profile=(await (await request(root,undefined,alice)).json()).profile;
 let revision=1;
 for(const [subjectWords,readerWords,status] of [[2001,1000,422],[2000,1001,422],[2000,1000,200]]){
  const p={...profile,subject:Array(subjectWords).fill('été').join(' '),targetReader:Array(readerWords).fill('lecteur').join(' ')};
  expect((await request(root+'/profile',{mutationId:crypto.randomUUID(),expectedRevision:revision++,profile:p},alice)).status).toBe(200);
  const submitted=await request(root+'/dossier/submit',{mutationId:crypto.randomUUID(),expectedRevision:revision},alice);expect(submitted.status).toBe(status);
  if(status===200)revision++;
  expect((await (await request(root,undefined,alice)).json()).profile).toEqual(p);
 }
 expect(await env.DB.prepare('SELECT COALESCE(SUM(word_count),0) AS n FROM chapters WHERE space_id=?').bind(spaceId).first()).toEqual({n:0});
});
it('enforces editorial assignments, closed transitions, threads, resubmission and invalidation',async()=>{
 const {spaceId}=await (await request('/api/v1/projects',command(),alice)).json();const root=`/api/v1/projects/${spaceId}`;
 const created=await (await request(root+'/chapters',{mutationId:crypto.randomUUID(),expectedRevision:0,title:'Chapitre',objective:'Objectif',ideas:['Un','Deux'],targetWords:1000},alice)).json();
 const id=created.chapterId,chapter=root+'/chapters/'+id,review=chapter+'/review';
 expect((await request(review,undefined,bob)).status).toBe(404);
 const bobId=(await (await request('/api/v1/me',undefined,bob)).json()).userId;
 await env.DB.prepare('INSERT INTO editorial_assignments(space_id,editor_id,can_decide) VALUES(?,?,1)').bind(spaceId,bobId).run();
 expect((await request('/api/v1/editorial',undefined,bob)).status).toBe(200);
 expect((await (await request('/api/v1/editorial',undefined,bob)).json()).projects.some((p:{spaceId:string})=>p.spaceId===spaceId)).toBe(true);
 expect((await request(chapter,{mutationId:crypto.randomUUID(),expectedRevision:0,content:'Texte fictif à examiner.'},bob)).status).toBe(404);
 await request(chapter,{mutationId:crypto.randomUUID(),expectedRevision:0,content:'Texte fictif à examiner.'},alice);
 const state=async()=>await (await request(review,undefined,alice)).json();
 const mutate=async(action:Record<string,unknown>,cookie=alice,status=200)=>{const s=await state();const c={mutationId:crypto.randomUUID(),expectedRevision:s.revision,expectedVersion:s.version,...action};const r=await request(review,c,cookie);expect(r.status,await r.clone().text()).toBe(status);return {c,result:await r.json()};};
 const transition=(to:string,cookie=alice,reason='Motif fictif',status=200)=>mutate({action:'transition',to,reason},cookie,status);
 await transition('Validé',bob,'',409);
 await transition('Écrit');await transition('À relire par l’auteur');await transition('À analyser par l’éditeur');
 await mutate({action:'thread',kind:'Question',start:0,end:5,quote:'Texte',text:'Question fictive'},bob);
 let s=await state(),t=s.document.threads[0];
 await mutate({action:'close',threadId:t.id,expectedThreadVersion:t.version,text:'Auteur ne clôture pas'},alice,403);
 await mutate({action:'signal',threadId:t.id,expectedThreadVersion:t.version,text:''});
 s=await state();t=s.document.threads[0];expect(t.status).toBe('Ouvert');expect(t.signals).toHaveLength(1);
 await transition('Validé',bob,'',409);await transition('Correction demandée',bob);
 await request(chapter,{mutationId:crypto.randomUUID(),expectedRevision:s.revision,content:'Texte fictif corrigé.'},alice);
 expect((await state()).document.state).toBe('Correction demandée');
 await transition('Corrigé',alice,'',422);await transition('Corrigé',alice,'Traitement global seul',422);s=await state();t=s.document.threads[0];await mutate({action:'signal',threadId:t.id,expectedThreadVersion:t.version,text:''});await transition('Corrigé');await transition('Validé',bob,'',409);await transition('Correction demandée',bob,'Motif',409);
 await transition('À analyser par l’éditeur');s=await state();t=s.document.threads[0];
 await mutate({action:'close',threadId:t.id,expectedThreadVersion:t.version,text:'Résolution examinée'},bob);
 await transition('Validé',bob,'',409);s=await state();t=s.document.threads[0];
 await mutate({action:'verify',threadId:t.id,expectedThreadVersion:t.version,text:'Ancre examinée sur le texte corrigé'},bob);
 const decision=await transition('Validé',bob);await transition('Prêt pour publication',bob);
 const replay=await request(review,decision.c,bob);expect(replay.status).toBe(200);expect(await replay.json()).toEqual(decision.result);
 s=await state();t=s.document.threads[0];await mutate({action:'reopen',threadId:t.id,expectedThreadVersion:t.version,text:'Nouvelle question auteur'});
 expect((await state()).document.state).toBe('Correction demandée');expect((await state()).document.validatedRevision).toBeNull();
 await transition('Corrigé');await transition('En cours');expect((await state()).document.threads[0].signals).toHaveLength(2);
 await env.DB.prepare('DELETE FROM editorial_assignments WHERE space_id=? AND editor_id=?').bind(spaceId,bobId).run();
 expect((await request(review,decision.c,bob)).status).toBe(404);expect((await request(review,undefined,bob)).status).toBe(404);
},30000);
it('connects progression to durable text and prospective calendars without conflating quota or activity',async()=>{
 const {spaceId}=await (await request('/api/v1/projects',command(),alice)).json();const root=`/api/v1/projects/${spaceId}`;
 let project=await (await request(root,undefined,alice)).json();
 await request(root+'/profile',{mutationId:crypto.randomUUID(),expectedRevision:0,profile:{...project.profile,targetWords:1000,format:'A5'}},alice);
 const created=await (await request(root+'/chapters',{mutationId:crypto.randomUUID(),expectedRevision:1,title:'Progression',objective:'Objectif',ideas:['Un','Deux'],targetWords:500},alice)).json();
 const progress=await (await request(root+'/progress',undefined,alice)).json();expect(progress.words).toBe(0);expect(progress.percent).toBe(0);expect(progress.remainingGoal).toBeNull();
 const today=progress.today;const c={mutationId:crypto.randomUUID(),expectedRevision:2,startDate:today,endDate:today,weekdays:[0,1,2,3,4,5,6],wordsPerPage:250,frontPages:2};
 expect((await request(root+'/progress',c,bob)).status).toBe(404);
 const r=await request(root+'/progress',c,alice);expect(r.status,await r.clone().text()).toBe(200);const receipt=await r.json();
 const text={mutationId:crypto.randomUUID(),expectedRevision:0,content:'Un deux trois quatre cinq'};
 expect((await request(root+'/chapters/'+created.chapterId,text,alice)).status).toBe(200);
 const next=await (await request(root+'/progress',undefined,alice)).json();expect(next).toMatchObject({words:5,targetWords:1000,percent:0.5,writtenDays:1,writtenToday:5,estimatedPages:3,remainingScheduledDays:1});expect(next.dayGoal.wordsPerDay).toBe(1000);expect(next.remainingGoal.wordsPerDay).toBe(995);
 expect(await (await request(root+'/progress',c,alice)).json()).toEqual(receipt);
 await request(root+'/chapters/'+created.chapterId,{...text,mutationId:crypto.randomUUID(),expectedRevision:1,content:'Un deux trois quatre six'},alice);
 const correction=await (await request(root+'/progress',undefined,alice)).json();expect(correction.writtenDays).toBe(1);expect(correction.writtenToday).toBe(5);
 const newCalendar={...c,mutationId:crypto.randomUUID(),expectedRevision:correction.bookRevision,weekdays:[]};expect((await request(root+'/progress',newCalendar,alice)).status).toBe(200);
 const future=await (await request(root+'/progress',undefined,alice)).json();expect(future.remainingScheduledDays).toBe(1);expect(future.pendingCalendar.settings.weekdays).toEqual([]);
 const {ProgressStore}=await import('../src/server/progress');const tomorrow=new Date(Date.parse(today)+86400000+12*3600000);const rested=await new ProgressStore(env.DB).read(spaceId,(await (await request('/api/v1/me',undefined,alice)).json()).userId,tomorrow);expect(rested.remainingGoal?.wordsPerDay).toBeNull();expect(rested.remainingGoal?.needsSchedule).toBe(true);
 expect((await request(root+'/progress',undefined,bob)).status).toBe(404);
},30000);
it('rolls back editorial decisions with outbox failure and invalidates validation on a title change',async()=>{
 const {spaceId}=await (await request('/api/v1/projects',command(),alice)).json();const root=`/api/v1/projects/${spaceId}`;
 const created=await (await request(root+'/chapters',{mutationId:crypto.randomUUID(),expectedRevision:0,title:'Original',objective:'Objectif',ideas:['Un','Deux'],targetWords:1000},alice)).json();const chapter=root+'/chapters/'+created.chapterId,review=chapter+'/review';
 await request(chapter,{mutationId:crypto.randomUUID(),expectedRevision:0,content:'Texte fictif'},alice);
 const bobId=(await (await request('/api/v1/me',undefined,bob)).json()).userId;await env.DB.prepare('INSERT INTO editorial_assignments VALUES(?,?,1)').bind(spaceId,bobId).run();
 const state=async()=>await (await request(review,undefined,alice)).json();
 const transition=async(to:string,cookie=alice)=>{const s=await state();const c={mutationId:crypto.randomUUID(),expectedRevision:s.revision,expectedVersion:s.version,action:'transition',to,reason:'Motif'};const r=await request(review,c,cookie);expect(r.status,await r.clone().text()).toBe(200);return c;};
 await transition('Écrit');await transition('À relire par l’auteur');await transition('À analyser par l’éditeur');
 const s=await state(),c={mutationId:crypto.randomUUID(),expectedRevision:s.revision,expectedVersion:s.version,action:'transition',to:'Validé',reason:''};
 await env.DB.prepare("CREATE TRIGGER editorial_fail BEFORE INSERT ON editorial_outbox BEGIN SELECT RAISE(ABORT,'injected failure'); END").run();
 expect((await request(review,c,bob)).status).toBe(500);await env.DB.prepare('DROP TRIGGER editorial_fail').run();
 expect((await state()).document.state).toBe('À analyser par l’éditeur');expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM editorial_mutations WHERE mutation_id=?').bind(c.mutationId).first()).toEqual({n:0});
 const results=await Promise.all([request(review,c,bob),request(review,c,bob)]);expect(results.map(r=>r.status)).toEqual([200,200]);expect(await results[0].json()).toEqual(await results[1].json());
 expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM editorial_outbox WHERE mutation_id=?').bind(c.mutationId).first()).toEqual({n:1});
 const list=await (await request(root+'/chapters',undefined,alice)).json();expect((await request(chapter+'/plan',{mutationId:crypto.randomUUID(),expectedRevision:list.bookRevision,title:'Titre modifié',objective:'Objectif',ideas:['Un','Deux'],targetWords:1000},alice)).status).toBe(200);
 expect((await state()).document).toMatchObject({state:'En cours',validatedRevision:null});
 await platform.dispose();await open();expect((await state()).document.state).toBe('En cours');expect((await state()).document.history.some((h:{action:string})=>h.action==='title_changed')).toBe(true);
},30000);
it('rejects a concurrent assignment revocation at commit without review, receipt or outbox writes',async()=>{
 const {EditorialStore}=await import('../src/server/editorial');
 const {spaceId}=await (await request('/api/v1/projects',command(),alice)).json();const root=`/api/v1/projects/${spaceId}`;
 const {chapterId}=await (await request(root+'/chapters',{mutationId:crypto.randomUUID(),expectedRevision:0,title:'Course',objective:'',ideas:[],targetWords:1000},alice)).json();
 const bobId=(await (await request('/api/v1/me',undefined,bob)).json()).userId;
 await env.DB.prepare('INSERT INTO editorial_assignments VALUES(?,?,1)').bind(spaceId,bobId).run();
 const store=new EditorialStore(env.DB),before=await store.read(spaceId,chapterId,bobId);
 const c={mutationId:crypto.randomUUID(),expectedRevision:before.revision,expectedVersion:before.version,action:'thread',kind:'Question',start:0,end:1,quote:'X',text:'Question'};
 // Seed text before racing the write, then obtain the fresh versions.
 await request(root+'/chapters/'+chapterId,{mutationId:crypto.randomUUID(),expectedRevision:0,content:'X'},alice);
 const s=await store.read(spaceId,chapterId,bobId);c.expectedRevision=s.revision;c.expectedVersion=s.version;
 const racing=new EditorialStore({prepare:sql=>env.DB.prepare(sql),batch:async statements=>{
  await env.DB.prepare('UPDATE editorial_assignments SET can_decide=0 WHERE space_id=?').bind(spaceId).run();return env.DB.batch(statements as Parameters<D1Database['batch']>[0]);
 }});
 await expect(racing.mutate(spaceId,chapterId,bobId,c)).rejects.toMatchObject({status:404});
 const authorId=(await (await request('/api/v1/me',undefined,alice)).json()).userId;
 expect((await store.read(spaceId,chapterId,authorId)).document).toEqual(s.document);
 expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM editorial_mutations WHERE mutation_id=?').bind(c.mutationId).first()).toEqual({n:0});
 expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM editorial_outbox WHERE mutation_id=?').bind(c.mutationId).first()).toEqual({n:0});
});
it('invalidates title anchors and identical-text revisions while preserving history and original receipts',async()=>{
 const {spaceId}=await (await request('/api/v1/projects',command(),alice)).json();const root=`/api/v1/projects/${spaceId}`;
 const {chapterId}=await (await request(root+'/chapters',{mutationId:crypto.randomUUID(),expectedRevision:0,title:'Original',objective:'',ideas:[],targetWords:1000},alice)).json();const path=root+'/chapters/'+chapterId;
 await request(path,{mutationId:crypto.randomUUID(),expectedRevision:0,content:'Bonjour 🌍'},alice);
 const state=async()=>await (await request(path+'/review',undefined,alice)).json();let s=await state();
 const c={mutationId:crypto.randomUUID(),expectedRevision:s.revision,expectedVersion:s.version,action:'thread',kind:'Question',anchorUnit:'codepoint',start:8,end:9,quote:'🌍',text:'Question'};
 const receipt=await (await request(path+'/review',c,alice)).json();
 const project=await (await request(root,undefined,alice)).json();
 expect((await request(path+'/plan',{mutationId:crypto.randomUUID(),expectedRevision:project.bookRevision,title:'Modifié',objective:'',ideas:[],targetWords:1000},alice)).status).toBe(200);
 s=await state();expect(s.document.threads[0].anchorVerifiedRevision).toBeNull();expect(s.document.history.some((h:any)=>h.action==='title_changed')).toBe(true);
 expect(await (await request(path+'/review',c,alice)).json()).toEqual(receipt);
 await request(path,{mutationId:crypto.randomUUID(),expectedRevision:s.revision,content:'Bonjour 🌍'},alice);
 s=await state();expect(s.document.state).toBe('En cours');expect(s.document.history.some((h:any)=>h.action==='revision_changed')).toBe(true);
 await platform.dispose();await open();expect((await state()).document).toEqual(s.document);
},30000);
it('a newly committed discussion prevents a stale validation and conflicting replay stays rejected',async()=>{
 const {spaceId}=await (await request('/api/v1/projects',command(),alice)).json();const root=`/api/v1/projects/${spaceId}`;
 const {chapterId}=await (await request(root+'/chapters',{mutationId:crypto.randomUUID(),expectedRevision:0,title:'Concurrence',objective:'',ideas:[],targetWords:1000},alice)).json();const path=root+'/chapters/'+chapterId;
 await request(path,{mutationId:crypto.randomUUID(),expectedRevision:0,content:'Texte'},alice);
 const bobId=(await (await request('/api/v1/me',undefined,bob)).json()).userId;await env.DB.prepare('INSERT INTO editorial_assignments VALUES(?,?,1)').bind(spaceId,bobId).run();
 const state=async()=>await (await request(path+'/review',undefined,alice)).json();
 for(const to of ['Écrit','À relire par l’auteur','À analyser par l’éditeur']){const s=await state();expect((await request(path+'/review',{mutationId:crypto.randomUUID(),expectedRevision:s.revision,expectedVersion:s.version,action:'transition',to,reason:''},alice)).status).toBe(200);}
 const s=await state(),common={expectedRevision:s.revision,expectedVersion:s.version};
 const validation={...common,mutationId:crypto.randomUUID(),action:'transition',to:'Validé',reason:''};
 const thread={...common,mutationId:crypto.randomUUID(),action:'thread',kind:'Question',start:0,end:5,quote:'Texte',text:'Question concurrente'};
 expect((await request(path+'/review',thread,alice)).status).toBe(200);
 expect((await request(path+'/review',validation,bob)).status).toBe(412);
 expect((await request(path+'/review',{...thread,text:'Autre intention'},alice)).status).toBe(409);
 expect((await state()).document.validatedRevision).toBeNull();
});
it('QA-01 revalidates an identical saved revision; QA-02 attributes events and preserves legacy metadata',async()=>{
 const {spaceId}=await (await request('/api/v1/projects',command(),alice)).json();const root=`/api/v1/projects/${spaceId}`;
 const {chapterId}=await (await request(root+'/chapters',{mutationId:crypto.randomUUID(),expectedRevision:0,title:'Original',objective:'',ideas:[],targetWords:1000},alice)).json();const path=root+'/chapters/'+chapterId,review=path+'/review';
 const aliceId=(await (await request('/api/v1/me',undefined,alice)).json()).userId;
 const bobId=(await (await request('/api/v1/me',undefined,bob)).json()).userId;
 await env.DB.prepare('INSERT INTO editorial_assignments VALUES(?,?,1)').bind(spaceId,bobId).run();
 const state=async()=>await (await request(review,undefined,alice)).json();
 const transition=async(to:string,cookie=alice)=>{const s=await state();const c={mutationId:crypto.randomUUID(),expectedRevision:s.revision,expectedVersion:s.version,action:'transition',to,reason:'Revue fictive'};const r=await request(review,c,cookie);expect(r.status,await r.clone().text()).toBe(200);return c;};
 await request(path,{mutationId:crypto.randomUUID(),expectedRevision:0,content:'Texte'},alice);
 for(const to of ['Écrit','À relire par l’auteur','À analyser par l’éditeur'])await transition(to);
 await transition('Validé',bob);
 const before=(await state()).document.history;
 const save={mutationId:crypto.randomUUID(),expectedRevision:1,content:'Texte'};
 expect((await request(path,save,alice)).status).toBe(200);
 let s=await state();expect(s).toMatchObject({revision:2,document:{state:'En cours',submittedRevision:null,validatedRevision:null}});
 expect(s.document.history.slice(0,-1)).toEqual(before);
 expect(s.document.history.at(-1)).toMatchObject({action:'revision_changed',actor:aliceId,revision:2});
 expect((await (await request('/api/v1/editorial',undefined,bob)).json()).projects.find((p:any)=>p.spaceId===spaceId).chapters[0].state).toBe('En cours');
 await request(path,save,alice);expect((await state()).document.history).toEqual(s.document.history);
 for(const to of ['Écrit','À relire par l’auteur','À analyser par l’éditeur'])await transition(to);
 await transition('Validé',bob);await transition('Prêt pour publication',bob);
 expect((await state()).document).toMatchObject({state:'Prêt pour publication',validatedRevision:2,submittedRevision:2});
 const project=await (await request(root,undefined,alice)).json();
 expect((await request(path+'/plan',{mutationId:crypto.randomUUID(),expectedRevision:project.bookRevision,title:'Titre changé',objective:'',ideas:[],targetWords:1000},alice)).status).toBe(200);
 s=await state();expect(s.document.history.at(-1)).toMatchObject({action:'title_changed',actor:aliceId,revision:2});
 for(const h of s.document.history){expect([aliceId,bobId]).toContain(h.actor);expect(typeof h.revision).toBe('number');expect(Number.isNaN(Date.parse(h.at))).toBe(false);}
 expect((await (await request(review,undefined,bob)).json()).document.history).toEqual(s.document.history);
 expect((await request(review)).status).toBe(401);
 await env.DB.prepare('UPDATE editorial_assignments SET can_decide=0 WHERE space_id=?').bind(spaceId).run();expect((await request(review,undefined,bob)).status).toBe(404);
 // Historical metadata stays absent after applying the additive migration to an existing base.
 const legacy={action:'title_changed',at:'2026-01-01T00:00:00Z'};
 await env.DB.prepare("UPDATE chapter_reviews SET document=json_insert(document,'$.history[#]',json(?)) WHERE space_id=? AND chapter_id=?").bind(JSON.stringify(legacy),spaceId,chapterId).run();
 const preserved=(await state()).document;
 const sql=readFileSync('migrations/0014_editorial_history.sql','utf8').replace(/^\s*--.*$/gm,'').match(/CREATE TRIGGER[\s\S]*?\nEND;|DROP TRIGGER[\s\S]*?;/gi)!;
 await env.DB.batch(sql.map(s=>env.DB.prepare(s)));expect((await state()).document).toEqual(preserved);
 // Direct maintenance has no authenticated command: do not attribute it to the last writer.
 await env.DB.prepare('UPDATE chapter_plans SET title=? WHERE space_id=? AND chapter_id=?').bind('Maintenance',spaceId,chapterId).run();
 expect((await state()).document.history.at(-1)).toMatchObject({action:'title_changed',actor:null,revision:2});
 await platform.dispose();await open();expect((await state()).document.history).toContainEqual(legacy);
},30000);

it('projects durable first milestones once across retries, reopening and database restart',async()=>{
 const {spaceId}=await (await request('/api/v1/projects',command(),alice)).json();const root=`/api/v1/projects/${spaceId}`;
 const {chapterId}=await (await request(root+'/chapters',{mutationId:crypto.randomUUID(),expectedRevision:0,title:'Étapes',objective:'',ideas:[],targetWords:null},alice)).json();
 const chapter=root+'/chapters/'+chapterId;
 const progress=async()=>await (await request(root+'/progress',undefined,alice)).json();
 expect((await progress()).milestones).toEqual({firstTextAt:null,firstChapterAt:null});
 const reviewUrl=chapter+'/review';
 let empty=await (await request(reviewUrl,undefined,alice)).json();
 await request(reviewUrl,{mutationId:crypto.randomUUID(),expectedRevision:empty.revision,expectedVersion:empty.version,action:'transition',to:'En cours',reason:''},alice);
 empty=await (await request(reviewUrl,undefined,alice)).json();
 expect((await request(reviewUrl,{mutationId:crypto.randomUUID(),expectedRevision:empty.revision,expectedVersion:empty.version,action:'transition',to:'Écrit',reason:''},alice)).status).toBe(422);
 const owner=(await (await request('/api/v1/me',undefined,alice)).json()).userId;
 // Exercise the existing durable import/restore origins; the public author API only accepts writing.
 for(const [revision,origin] of ['import','restore'].entries()){
  await env.DB.prepare('INSERT INTO manuscript_mutations(space_id,actor_id,mutation_id,chapter_id,fingerprint,expected_revision,content,word_count,count_version,origin) VALUES(?,?,?,?,?,?,?,?,?,?)').bind(spaceId,owner,crypto.randomUUID(),chapterId,origin,revision,'Texte importé',2,'whitespace-v1',origin).run();
  expect((await progress()).milestones).toEqual({firstTextAt:null,firstChapterAt:null});
 }
 const text={mutationId:crypto.randomUUID(),expectedRevision:2,content:'Texte confirmé'};
 const receipt=await (await request(chapter,text,alice)).json();
 const first=(await progress()).milestones;expect(first).toEqual({firstTextAt:receipt.committedAt,firstChapterAt:null});
 await request(chapter,text,alice);expect((await progress()).milestones).toEqual(first);
 const transition=async(to:string)=>{const s=await (await request(chapter+'/review',undefined,alice)).json();const c={mutationId:crypto.randomUUID(),expectedRevision:s.revision,expectedVersion:s.version,action:'transition',to,reason:'Essai'};const r=await request(chapter+'/review',c,alice);expect(r.status).toBe(200);return c;};
 const written=await transition('Écrit');const achieved=(await progress()).milestones;expect(achieved.firstChapterAt).toEqual(expect.any(String));
 await request(chapter+'/review',written,alice);await transition('En cours');await transition('Écrit');
 expect((await progress()).milestones).toEqual(achieved);
 await request(chapter,{mutationId:crypto.randomUUID(),expectedRevision:3,content:''},alice);
 expect((await progress()).milestones).toEqual(achieved);
 await platform.dispose();await open();expect((await progress()).milestones).toEqual(achieved);
 expect((await request(root+'/progress',undefined,bob)).status).toBe(404);
},30000);
