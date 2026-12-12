import { afterAll, beforeAll, expect, it } from 'vitest';
import { getPlatformProxy } from 'wrangler';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import type { D1Database } from '@cloudflare/workers-types';
import { EditorialStore } from '../src/server/editorial';
import { ManuscriptStore } from '../src/server/manuscript';
import { ChapterStore } from '../src/server/chapters';
import { ProjectStore } from '../src/server/projects';
import { applyEditorial, anchorStatus, statuses, type ChapterSnapshot, type Role, type Status, type Command } from '../src/domain/editorial';
import worker from '../src/worker/index';
const path=mkdtempSync(join(tmpdir(),'editorial-d1-'));
let platform: Awaited<ReturnType<typeof getPlatformProxy<{DB:D1Database}>>>;
let db:D1Database, store:EditorialStore, manuscript:ManuscriptStore;
const uuid=()=>crypto.randomUUID();
async function open(){platform=await getPlatformProxy<{DB:D1Database}>({persist:{path}});db=platform.env.DB;store=new EditorialStore(db);manuscript=new ManuscriptStore(db);}
beforeAll(async()=>{
 await open();
 for(const file of readdirSync('migrations').filter(x=>x.endsWith('.sql')).sort()){
  const statements=readFileSync('migrations/'+file,'utf8').replace(/^\s*--.*$/gm,'').match(/CREATE TRIGGER[\s\S]*?\nEND;|(?:PRAGMA|CREATE TABLE|CREATE INDEX|CREATE UNIQUE INDEX|INSERT INTO)[\s\S]*?;/gi)!;
  await db.batch(statements.map(sql=>db.prepare(sql)));
 }
 for(const id of ['alice','editor','stranger']) await db.prepare('INSERT INTO user(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?,?,?,0,0,0)').bind(id,id,id+'@example.test').run();
},30000);
afterAll(async()=>{await platform?.dispose();rmSync(path,{recursive:true,force:true});});
async function seed(){
 const space=uuid(),book=uuid(),chapter=uuid();
 await db.batch([
 db.prepare('INSERT INTO spaces VALUES(?,?,?,?)').bind(space,'alice','UTC',10000),
 db.prepare('INSERT INTO books(space_id,id,title) VALUES(?,?,?)').bind(space,book,'Livre fictif'),
 db.prepare('INSERT INTO chapters(space_id,book_id,id) VALUES(?,?,?)').bind(space,book,chapter),
 db.prepare('INSERT INTO chapter_plans(space_id,chapter_id,position,title,objective,ideas,target_words) VALUES(?,?,0,?,?,?,?)').bind(space,chapter,'Titre','','[]',1000),
 db.prepare('INSERT INTO editorial_assignments VALUES(?,?,1)').bind(space,'editor')]);
 await manuscript.save(space,'alice',{mutationId:uuid(),chapterId:chapter,expectedRevision:0,content:'Bonjour 🌍 le monde'});
 return {space,chapter};
}
async function cmd(chapter:string,actor:string,extra:Record<string,unknown>,thread=false){
 const s=await store.read(chapter,actor);
 return {mutationId:uuid(),expectedRevision:s.revision,expectedStateVersion:s.editorial.stateVersion,expectedReviewVersion:s.editorial.reviewVersion,
 ...(thread?{threadId:s.editorial.threads[0].id,expectedThreadVersion:s.editorial.threads[0].version}:{}),...extra};
}
async function act(chapter:string,actor:string,extra:Record<string,unknown>,thread=false){return store.execute(chapter,actor,await cmd(chapter,actor,extra,thread));}
async function transition(chapter:string,to:Status,actor='alice',reason='Motif explicite'){return act(chapter,actor,{action:'transition',to,reason});}
async function submit(chapter:string){for(const to of ['Écrit','À relire par l’auteur','À analyser par l’éditeur'] as Status[])await transition(chapter,to);}
async function thread(chapter:string,actor='editor'){return act(chapter,actor,{action:'create-thread',kind:'Question',text:'Préciser ce passage',anchor:{start:0,end:7,quote:'Bonjour'}});}
it('exhaustive closed transition matrix: 162 role/source/destination combinations',()=>{
 const authorPairs=['0:1','1:2','2:3','3:4','5:6','6:4','2:1','3:1','4:1','6:1','7:1','8:1'];
 const editorPairs=['4:5','4:7','7:8','7:5','8:5'];
 for(const role of ['author','editor'] as Role[])for(let from=0;from<9;from++)for(let to=0;to<9;to++){
  const chapter:ChapterSnapshot={chapterId:'x',spaceId:'s',title:'',content:'Texte',revision:4,role,editorial:{status:statuses[from],stateVersion:0,reviewVersion:0,submittedRevision:4,validation:{actorId:'editor',at:'now',revision:4,obsolete:false},threads:[]}};
  const c={action:'transition',to:statuses[to],reason:'Motif',mutationId:uuid(),expectedRevision:4,expectedStateVersion:0,expectedReviewVersion:0} as Command;
  const allowed=(role==='author'?authorPairs:editorPairs).includes(`${from}:${to}`);
  try {applyEditorial(chapter,c,role,'now');expect(allowed).toBe(true);}
  catch(e){if(!allowed) expect(e).toMatchObject({code:'TRANSITION_NOT_ALLOWED'});else expect(e).toMatchObject({code:'PUBLISHED_FEEDBACK_REQUIRED'});}
 }
});
it('persists revision validation, requires resubmission from Corrigé, separates signal and closure',async()=>{
 const {space,chapter}=await seed();await submit(chapter);await thread(chapter);
 await transition(chapter,'Correction demandée','editor');
 await manuscript.save(space,'alice',{mutationId:uuid(),chapterId:chapter,expectedRevision:1,content:'Bonjour 🌍 le monde corrigé'});
 expect((await store.read(chapter,'alice')).editorial.status).toBe('Correction demandée');
 await expect(transition(chapter,'Corrigé')).rejects.toMatchObject({code:'TREATMENT_REQUIRED'});
 await act(chapter,'alice',{action:'signal-treated'},true);
 expect((await store.read(chapter,'alice')).editorial.threads[0].state).toBe('Ouvert');
 await expect(act(chapter,'alice',{action:'close',reason:'non'},true)).rejects.toMatchObject({status:403});
 await transition(chapter,'Corrigé');
 for(const to of ['Validé','Correction demandée'] as Status[])await expect(transition(chapter,to,'editor')).rejects.toMatchObject({code:'TRANSITION_NOT_ALLOWED'});
 await transition(chapter,'À analyser par l’éditeur');
 await expect(transition(chapter,'Validé','editor')).rejects.toMatchObject({code:'REVIEW_THREADS_PENDING'});
 await act(chapter,'editor',{action:'close',reason:'Examiné'},true);
 await expect(transition(chapter,'Validé','editor')).rejects.toMatchObject({code:'REVIEW_ANCHOR_PENDING'});
 await act(chapter,'editor',{action:'verify-anchor',reason:'Passage revu'},true);
 await transition(chapter,'Validé','editor');await transition(chapter,'Prêt pour publication','editor');
 expect((await store.read(chapter,'alice')).editorial.validation).toMatchObject({revision:2,obsolete:false,actorId:'editor'});
 await platform.dispose();await open();
 expect((await store.read(chapter,'editor')).editorial.status).toBe('Prêt pour publication');
},30000);
it.each(['Validé','Prêt pour publication'] as Status[])('new thread and reopening invalidate %s for either actor',async(status)=>{
 for(const actor of ['alice','editor'])for(const action of ['new','reopen']){
 const {chapter}=await seed();await submit(chapter);
 if(action==='reopen'){await thread(chapter);await act(chapter,'editor',{action:'close',reason:'Résolu'},true);}
 await transition(chapter,'Validé','editor');if(status==='Prêt pour publication')await transition(chapter,status,'editor');
 if(action==='new')await thread(chapter,actor);else await act(chapter,actor,{action:'reopen',reason:'À reprendre'},true);
 const s=await store.read(chapter,actor);expect(s.editorial).toMatchObject({status:'Correction demandée',validation:{obsolete:true}});
 expect((await store.history(chapter,actor)).some((h:any)=>h.editorial.status==='Validé')).toBe(true);
 }
});
it('text/title changes invalidate validation atomically; book title does not',async()=>{
 for(const change of ['text','title','book']){
 const {space,chapter}=await seed();await submit(chapter);await transition(chapter,'Validé','editor');
 if(change==='text')await manuscript.save(space,'alice',{mutationId:uuid(),chapterId:chapter,expectedRevision:1,content:'Texte changé'});
 else {
 const b=await db.prepare('SELECT revision FROM books WHERE space_id=?').bind(space).first<{revision:number}>();
 if(change==='title')await new ChapterStore(db).updatePlan(space,'alice',chapter,{mutationId:uuid(),expectedRevision:b!.revision,title:'Nouveau titre',objective:'',ideas:[],targetWords:1000});
 else await new ProjectStore(db).rename(space,'alice',{mutationId:uuid(),expectedRevision:b!.revision,title:'Nouveau livre'});
 }
 expect((await store.read(chapter,'alice')).editorial.validation?.obsolete).toBe(change!=='book');
 }
});
it('anchors survive deletion and duplicate passages without silent relocation; signals retain old revision',async()=>{
 const {space,chapter}=await seed();await thread(chapter);await act(chapter,'alice',{action:'signal-treated'},true);
 await manuscript.save(space,'alice',{mutationId:uuid(),chapterId:chapter,expectedRevision:1,content:'Autre. Bonjour'});
 let s=await store.read(chapter,'alice');expect(anchorStatus(s.editorial.threads[0],s)).toContain('Orphelin');
 expect(s.editorial.threads[0].anchor.start).toBe(0);expect(s.editorial.threads[0].signals[0].revision).toBe(1);
 await act(chapter,'editor',{action:'verify-anchor',reason:'Nouvelle cible choisie',anchor:{start:7,end:14,quote:'Bonjour'}},true);
 s=await store.read(chapter,'editor');expect(anchorStatus(s.editorial.threads[0],s)).toBe('Ancre confirmée');
 await manuscript.save(space,'alice',{mutationId:uuid(),chapterId:chapter,expectedRevision:2,content:''});
 s=await store.read(chapter,'editor');expect(anchorStatus(s.editorial.threads[0],s)).toContain('Orphelin');
 expect(s.editorial.threads[0].state).toBe('Ouvert');
});
it('access isolation, forged identity, revocation and receipt reauthorization',async()=>{
 const {space,chapter}=await seed();const c=await cmd(chapter,'editor',{action:'create-thread',kind:'Question',text:'Pourquoi ?',anchor:{start:0,end:7,quote:'Bonjour'}});
 await store.execute(chapter,'editor',c);
 await expect(store.read(chapter,'stranger')).rejects.toMatchObject({status:404});
 await expect(store.execute(chapter,'alice',{...c,actorId:'editor'})).rejects.toMatchObject({status:400});
 expect((await store.dashboard('stranger')).projects).toEqual([]);
 await db.prepare('UPDATE editorial_assignments SET active=0 WHERE space_id=?').bind(space).run();
 await expect(store.execute(chapter,'editor',c)).rejects.toMatchObject({status:404});
});
it('rechecks assignment inside commit, even if revoked after authorized read',async()=>{
 const {space,chapter}=await seed();const c=await cmd(chapter,'editor',{action:'create-thread',kind:'Question',text:'Pourquoi ?',anchor:{start:0,end:7,quote:'Bonjour'}});
 const racingStore=new EditorialStore({prepare:sql=>db.prepare(sql),batch:async statements=>{
 await db.prepare('UPDATE editorial_assignments SET active=0 WHERE space_id=?').bind(space).run();return db.batch(statements as any);
 }});
 await expect(racingStore.execute(chapter,'editor',c)).rejects.toMatchObject({status:404});
 expect((await store.read(chapter,'alice')).editorial.threads).toHaveLength(0);
});
it('lost response replay returns original result once; changed body conflicts; concurrent writers preserve winner',async()=>{
 const {chapter}=await seed();const c=await cmd(chapter,'alice',{action:'transition',to:'Écrit',reason:''});
 const receipts=await Promise.all([store.execute(chapter,'alice',c),store.execute(chapter,'alice',c)]);
 expect(receipts[0]).toEqual(receipts[1]);await transition(chapter,'À relire par l’auteur');
 expect(await store.execute(chapter,'alice',c)).toEqual(receipts[0]);
 await expect(store.execute(chapter,'alice',{...c,to:'En cours'})).rejects.toMatchObject({status:409});
 const a=await cmd(chapter,'alice',{action:'transition',to:'En cours',reason:'retirer'}),b={...a,mutationId:uuid(),to:'À analyser par l’éditeur'};
 const results=await Promise.allSettled([store.execute(chapter,'alice',a),store.execute(chapter,'alice',b)]);
 expect(results.filter(x=>x.status==='fulfilled')).toHaveLength(1);
 expect((results.find(x=>x.status==='rejected') as PromiseRejectedResult).reason).toMatchObject({status:412});
});
it('review CAS prevents validation racing a new thread',async()=>{
 const {chapter}=await seed();await submit(chapter);
 const validate=await cmd(chapter,'editor',{action:'transition',to:'Validé',reason:''});
 await thread(chapter,'alice');await expect(store.execute(chapter,'editor',validate)).rejects.toMatchObject({status:412});
 expect((await store.read(chapter,'editor')).editorial.validation).toBeNull();
});
it('failed outbox rolls back document, receipt and audit',async()=>{
 const {chapter}=await seed();const before=await store.read(chapter,'alice');
 await db.prepare("CREATE TRIGGER editorial_fail BEFORE INSERT ON editorial_outbox BEGIN SELECT RAISE(ABORT,'test failure'); END").run();
 await expect(transition(chapter,'Écrit')).rejects.toThrow('test failure');
 expect(await store.read(chapter,'alice')).toEqual(before);
 await db.prepare('DROP TRIGGER editorial_fail').run();
});
it('HTTP uses session, origin, private cache and rejects unassigned editor',async()=>{
 const env={DB:db,PUBLIC_ORIGIN:'http://localhost:3000',SERVICE_TOKEN:'test-only-service-111111111111111111111111',BETTER_AUTH_SECRET:'test-only-auth-0000000000000000000000000'};
 const request=(path:string,body?:unknown,cookie?:string)=>worker.fetch(new Request(env.PUBLIC_ORIGIN+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Origin:env.PUBLIC_ORIGIN,'x-atelier-service-token':env.SERVICE_TOKEN,...(cookie?{Cookie:cookie}:{})},...(body?{body:JSON.stringify(body)}:{})}),env);
 const signup=await request('/api/auth/sign-up/email',{email:uuid()+'@example.test',password:'Fictitious-password-123!',name:'Fictif'});
 expect(signup.status).toBe(200);const cookie=signup.headers.get('set-cookie')!.split(';')[0];
 const {chapter}=await seed();
 expect((await request(`/api/v1/chapters/${chapter}/editorial`)).status).toBe(401);
 const forbidden=await request(`/api/v1/chapters/${chapter}/editorial`,undefined,cookie);
 expect(forbidden.status).toBe(404);expect(forbidden.headers.get('cache-control')).toBe('no-store');
 const dashboard=await request('/api/v1/editorial',undefined,cookie);expect(await dashboard.json()).toEqual({projects:[]});
});
it('both approval destinations reject unresolved threads, anchors and stale submitted revision',async()=>{
 const {chapter}=await seed();await thread(chapter);const snapshot=await store.read(chapter,'editor');
 for(const to of ['Validé','Prêt pour publication'] as Status[]){
  const s=structuredClone(snapshot);s.editorial.status=to==='Validé'?'À analyser par l’éditeur':'Validé';
  s.editorial.submittedRevision=s.revision;s.editorial.validation={actorId:'editor',at:'now',revision:s.revision,obsolete:false};
  const c={action:'transition',to,reason:'',mutationId:uuid(),expectedRevision:s.revision,expectedStateVersion:s.editorial.stateVersion,expectedReviewVersion:s.editorial.reviewVersion} as Command;
  for(const state of ['Ouvert','Répondu'] as const){s.editorial.threads[0].state=state;expect(()=>applyEditorial(s,c,'editor','now')).toThrow('REVIEW_THREADS_PENDING');}
  s.editorial.threads[0].state='Traité';s.editorial.threads[0].anchor.state='pending';
  expect(()=>applyEditorial(s,c,'editor','now')).toThrow('REVIEW_ANCHOR_PENDING');
  s.editorial.threads[0].anchor.state='current';s.editorial.submittedRevision=0;
  expect(()=>applyEditorial(s,c,'editor','now')).toThrow('STALE_SUBMISSION');
 }
});
it('thread versions, empty submissions, motifs and Unicode anchors are checked',async()=>{
 const {chapter}=await seed();
 await act(chapter,'alice',{action:'create-thread',kind:'Question',text:'Emoji',anchor:{start:8,end:9,quote:'🌍'}});
 const old=await cmd(chapter,'alice',{action:'signal-treated'},true);
 await act(chapter,'alice',{action:'reply',text:'Réponse auteur'},true);
 expect((await store.read(chapter,'alice')).editorial.threads[0].state).toBe('Répondu');
 await expect(store.execute(chapter,'alice',old)).rejects.toMatchObject({status:412});
 const fresh=await cmd(chapter,'alice',{action:'signal-treated'},true);
 await expect(store.execute(chapter,'alice',{...fresh,expectedThreadVersion:0})).rejects.toMatchObject({status:412});
 await expect(act(chapter,'editor',{action:'close',reason:' '},true)).rejects.toMatchObject({status:400});
 const empty=await store.read(chapter,'alice');empty.content='';
 const c={action:'transition',to:'Écrit',reason:'',mutationId:uuid(),expectedRevision:empty.revision,expectedStateVersion:empty.editorial.stateVersion,expectedReviewVersion:empty.editorial.reviewVersion} as Command;
 expect(()=>applyEditorial(empty,c,'alice','now')).toThrow('EMPTY_CHAPTER');
});
it('an editor reply is published feedback; no direct manuscript edit or automatic reformulation',async()=>{
 const {chapter}=await seed();await submit(chapter);await thread(chapter,'alice');
 await act(chapter,'editor',{action:'reply',text:'Retour éditorial : préciser le passage.'},true);
 await transition(chapter,'Correction demandée','editor');
 expect((await store.read(chapter,'alice')).content).toBe('Bonjour 🌍 le monde');
});
