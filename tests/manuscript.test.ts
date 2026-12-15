import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { ManuscriptStore, type ManuscriptDatabase } from '../src/server/manuscript';

// Real local D1 binding (workerd/Miniflare), not an in-memory repository mock.
const persistence = mkdtempSync(join(tmpdir(), 'atelier-d1-'));
let platform: Awaited<ReturnType<typeof getPlatformProxy<{ DB: any }>>>;
let db: any;
let store: ManuscriptStore;
const migrations = (readFileSync('migrations/0001_manuscript.sql', 'utf8')+'\n'+readFileSync('migrations/0015_rich_document.sql','utf8'))
  .replace(/^\s*--.*$/gm, '').match(/CREATE TRIGGER[\s\S]*?\nEND;|(?:PRAGMA|CREATE TABLE|ALTER TABLE|DROP TRIGGER)[\s\S]*?;/g)!;
async function open() {
  platform = await getPlatformProxy<{ DB: any }>({ configPath: 'wrangler.jsonc',
    persist: { path: persistence } });
  db = platform.env.DB;
  store = new ManuscriptStore(db as ManuscriptDatabase);
}
async function seed(quota = 2000) {
  const space = randomUUID(), chapter = randomUUID(), book = randomUUID();
  await db.batch([
    db.prepare('INSERT INTO spaces VALUES(?,?,?,?)').bind(space, 'alice', 'Europe/Paris', quota),
    db.prepare('INSERT INTO books(space_id,id) VALUES(?,?)').bind(space, book),
    db.prepare('INSERT INTO chapters(space_id,book_id,id) VALUES(?,?,?)').bind(space, book, chapter),
  ]);
  return { space, chapter, book };
}
const command = (chapterId: string, content = 'Bonjour le monde', expectedRevision = 0) =>
  ({ mutationId: randomUUID(), chapterId, content, expectedRevision });
async function counts(space: string) {
  const tables = ['manuscript_mutations', 'chapter_revisions', 'manuscript_events', 'manuscript_outbox'];
  return Promise.all(tables.map(async (table) =>
    (await db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE space_id=?`).bind(space).first()).n));
}

beforeAll(async () => {
  await open();
  await db.batch(migrations.map((sql) => db.prepare(sql)));
}, 30_000);
afterAll(async () => { await platform?.dispose(); rmSync(persistence, { recursive: true, force: true }); });

describe('D1 local transactional manuscript persistence', () => {
  it('persists rich structure atomically and rejects a different format under the same key', async () => {
    const {space, chapter} = await seed();
    const richDocument = {version:1, doc:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Bonjour',marks:[{type:'bold'}]}]}]}};
    const c = {...command(chapter, 'Bonjour'), richDocument};
    const receipt = await store.save(space, 'alice', c);
    expect(await store.chapter(space, 'alice', chapter)).toMatchObject({content:'Bonjour',richDocument,revision:1,wordCount:1});
    expect(await store.save(space, 'alice', c)).toEqual(receipt);
    await expect(store.save(space,'bob',command(chapter,'probe',1))).rejects.toMatchObject({status:404});
    await expect(store.save(space, 'alice', {...c,richDocument:{...richDocument,doc:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Bonjour'}]}]}}})).rejects.toMatchObject({status:409});
  });
  it('keeps legacy text and old receipts, rejects plain overwrites and checks canonical text', async()=>{
    const {space,chapter}=await seed();const legacy=command(chapter,'  Été 🌍\r\n\n# Titre\t  ');
    const oldReceipt=await store.save(space,'alice',legacy);
    const richDocument={version:1,doc:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:legacy.content,marks:[{type:'bold'}]}]}]}};
    await store.save(space,'alice',{...command(chapter,legacy.content,1),richDocument});
    expect(await store.save(space,'alice',legacy)).toEqual(oldReceipt);
    await expect(store.save(space,'alice',command(chapter,'perte',2))).rejects.toMatchObject({status:409});
    await expect(store.save(space,'alice',{...command(chapter,'faux compteur',2),richDocument})).rejects.toMatchObject({status:400});
    const history=await db.prepare('SELECT content,rich_document FROM chapter_revisions WHERE space_id=? ORDER BY revision').bind(space).all();
    expect(history.results.map((r:any)=>r.content)).toEqual([legacy.content,legacy.content]);
    expect(history.results[0].rich_document).toBeNull();
    expect(JSON.parse(history.results[1].rich_document)).toEqual(richDocument);
    const events=await db.prepare('SELECT qualifies_activity FROM manuscript_events WHERE space_id=? ORDER BY rowid').bind(space).all();
    expect(events.results.map((r:any)=>r.qualifies_activity)).toEqual([1,0]);
  });
  it('saves text, revision, receipt, activity and outbox once after lost response', async () => {
    const { space, chapter } = await seed(); const c = command(chapter);
    const first = await store.save(space, 'alice', c);
    expect(first).toMatchObject({ revision: 1, bookRevision: 1, wordCount: 3 });
    await store.save(space, 'alice', command(chapter, 'Texte suivant', 1));
    expect(await store.save(space, 'alice', c)).toEqual(first);
    expect(await store.chapter(space, 'alice', chapter)).toMatchObject({ content: 'Texte suivant', revision: 2 });
    expect(await counts(space)).toEqual([2, 2, 2, 2]);
  });
  it('rejects changed payload under same mutation key without changing history', async () => {
    const { space, chapter } = await seed(); const c = command(chapter);
    await store.save(space, 'alice', c);
    await expect(store.save(space, 'alice', { ...c, content: 'autre' })).rejects.toMatchObject({ status: 409 });
    expect(await counts(space)).toEqual([1, 1, 1, 1]);
  });
  it('hides other authors and checks ownership again before replay', async () => {
    const { space, chapter } = await seed(); const c = command(chapter);
    await store.save(space, 'alice', c);
    await expect(store.chapter(space, 'bob', chapter)).rejects.toMatchObject({ status: 404 });
    await expect(store.save(space, 'bob', command(chapter))).rejects.toMatchObject({ status: 404 });
    expect(await store.receipt(space, 'bob', c.mutationId)).toBeNull();
    await db.prepare('UPDATE spaces SET owner_id=? WHERE id=?').bind('bob', space).run();
    await expect(store.save(space, 'alice', c)).rejects.toMatchObject({ status: 404 });
    expect(await store.receipt(space, 'alice', c.mutationId)).toBeNull();
  });
  it('allows exactly one of two concurrent writes to the same revision', async () => {
    const { space, chapter } = await seed();
    const outcomes = await Promise.allSettled([
      store.save(space, 'alice', command(chapter, 'premier')),
      store.save(space, 'alice', command(chapter, 'second')),
    ]);
    expect(outcomes.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(outcomes.find((r) => r.status === 'rejected')).toMatchObject({ reason: { status: 412 } });
    expect(await counts(space)).toEqual([1, 1, 1, 1]);
  });
  it('deduplicates concurrent deliveries of the same intention', async () => {
    const { space, chapter } = await seed(); const c = command(chapter);
    const [a, b] = await Promise.all([store.save(space, 'alice', c), store.save(space, 'alice', c)]);
    expect(a).toEqual(b); expect(await counts(space)).toEqual([1, 1, 1, 1]);
  });
  it('enforces quota across chapters under concurrent saves with no truncation', async () => {
    const { space, chapter, book } = await seed(3); const other = randomUUID();
    await db.prepare('INSERT INTO chapters(space_id,book_id,id) VALUES(?,?,?)').bind(space, book, other).run();
    const results = await Promise.allSettled([
      store.save(space, 'alice', command(chapter, 'un deux')),
      store.save(space, 'alice', command(other, 'trois quatre')),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { status: 422 } });
    const rows = await Promise.all([store.chapter(space, 'alice', chapter), store.chapter(space, 'alice', other)]);
    expect(rows.map((r) => r.wordCount).sort()).toEqual([0, 2]);
    expect(await counts(space)).toEqual([1, 1, 1, 1]);
  });
  it('rolls back every effect if the final outbox insert fails', async () => {
    const { space, chapter } = await seed();
    await db.prepare(`CREATE TRIGGER fail_outbox BEFORE INSERT ON manuscript_outbox
      BEGIN SELECT RAISE(ABORT, 'INJECTED_STORAGE_FAILURE'); END`).run();
    try {
      await expect(store.save(space, 'alice', command(chapter))).rejects.toThrow('INJECTED_STORAGE_FAILURE');
      expect(await counts(space)).toEqual([0, 0, 0, 0]);
      expect(await store.chapter(space, 'alice', chapter)).toMatchObject({ content: '', revision: 0 });
    } finally { await db.prepare('DROP TRIGGER fail_outbox').run(); }
  });
  it('counts textual correction and deletion but not an identical save', async () => {
    const { space, chapter } = await seed();
    await store.save(space, 'alice', command(chapter, 'un deux'));
    await store.save(space, 'alice', command(chapter, 'un deux', 1));
    await store.save(space, 'alice', command(chapter, 'un trois', 2));
    await store.save(space, 'alice', command(chapter, '', 3));
    const rows = await db.prepare(`SELECT e.* FROM manuscript_events e JOIN manuscript_mutations m
      USING(space_id,actor_id,mutation_id) WHERE e.space_id=? ORDER BY m.expected_revision`).bind(space).all();
    expect(rows.results.map((r: any) => r.qualifies_activity)).toEqual([1, 0, 1, 1]);
    expect(rows.results.every((r: any) => r.time_zone === 'Europe/Paris' && r.committed_at.endsWith('Z'))).toBe(true);
  });
  it('rejects client supplied authority, origin and counters', async () => {
    const { space, chapter } = await seed();
    for (const extra of [{ actorId: 'alice' }, { origin: 'import' }, { wordCount: 0 }]) {
      await expect(store.save(space, 'alice', { ...command(chapter), ...extra })).rejects.toMatchObject({ status: 400 });
    }
    expect(await counts(space)).toEqual([0, 0, 0, 0]);
  });
  it('retains manuscript and original receipt after stopping and restarting D1 local', async () => {
    const { space, chapter } = await seed(); const c = command(chapter);
    const receipt = await store.save(space, 'alice', c);
    await platform.dispose(); await open();
    expect(await store.chapter(space, 'alice', chapter)).toMatchObject({ content: c.content, revision: 1 });
    expect(await store.save(space, 'alice', c)).toEqual(receipt);
    expect(await counts(space)).toEqual([1, 1, 1, 1]);
  }, 30_000);
});
