import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import { expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const base=process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';
const browser=await chromium.launch({headless:true});
mkdirSync('test-results/editorial',{recursive:true});
const results=[];
const post=async(context,path,data)=>{const r=await context.request.post(base+path,{headers:{Origin:base},data});assert.equal(r.status(),200,await r.text());return r.json();};
async function open(page,title){await page.goto(base+'/editorial');await page.getByRole('button',{name:'Ouvrir la revue : '+title,exact:true}).click();await expect(page.getByLabel('Texte enregistré',{exact:true})).toBeVisible();}
async function action(page,name){await page.getByRole('button',{name,exact:true}).click();await expect(page.getByRole('status')).toContainText('Action enregistrée sur le serveur.');}
async function select(page){
 const el=page.getByLabel('Texte enregistré',{exact:true});await el.scrollIntoViewIfNeeded();
 const rect=await el.boundingBox();const metrics=await el.evaluate(e=>{const s=getComputedStyle(e),ctx=document.createElement('canvas').getContext('2d');ctx.font=s.font;return {width:ctx.measureText('Bonjour').width,padding:parseFloat(s.paddingLeft)+parseFloat(s.borderLeftWidth),line:parseFloat(s.fontSize)};});
 const x=rect.x+metrics.padding,y=rect.y+metrics.padding+metrics.line/2;
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+metrics.width+1,y,{steps:10});await page.mouse.up();
 await expect(page.getByText('Passage sélectionné : Bonjour',{exact:true})).toBeVisible();
}
async function noOverflow(page){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow');}
try{
 for(const width of [320,390,1440]){
  await delay(11000); // Respect the existing authentication rate limit between fictitious signups.
  const author=await browser.newContext({viewport:{width,height:950}}),editor=await browser.newContext({viewport:{width,height:950}});
  const suffix=`${width}-${Date.now()}`,title='Le départ '+width;
  const a=await post(author,'/api/auth/sign-up/email',{email:`author-${suffix}@example.test`,password:'Fictitious-password-2026!',name:'Amina fictive'});
  const e=await post(editor,'/api/auth/sign-up/email',{email:`editor-${suffix}@example.test`,password:'Fictitious-password-2026!',name:'Éditeur fictif'});
  const p=await post(author,'/api/v1/projects',{mutationId:crypto.randomUUID(),title:'Livre de démonstration',timeZone:'Europe/Paris'});
  const c=await post(author,`/api/v1/projects/${p.spaceId}/chapters`,{mutationId:crypto.randomUUID(),expectedRevision:0,title,objective:'Raconter le départ',ideas:['Le voyage'],targetWords:1000});
  const url=`/api/v1/projects/${p.spaceId}/chapters/${c.chapterId}`;
  await post(author,url,{mutationId:crypto.randomUUID(),expectedRevision:0,content:'Bonjour le monde. Voici mon départ.'});
  assert.equal((await editor.request.get(base+`/api/v1/chapters/${c.chapterId}/editorial`)).status(),404);
  // Only test-local operational SQL. No HTTP endpoint can grant itself an assignment.
  for(const id of [p.spaceId,e.user.id])assert.match(id,/^[a-zA-Z0-9-]+$/);
  execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','d1','execute','atelier','--local','--command',`INSERT INTO editorial_assignments(space_id,editor_id,active) VALUES('${p.spaceId}','${e.user.id}',1)`],{stdio:'pipe'});
  const ap=await author.newPage(),ep=await editor.newPage();const errors=[];
  for(const page of [ap,ep]){page.setDefaultTimeout(15000);page.on('pageerror',err=>errors.push(err.message));}
  await open(ap,title);await action(ap,'Passer à Écrit');await action(ap,'Passer à À relire par l’auteur');
  // Pending manuscript prevents submission in this tab, without losing the text.
  await ap.evaluate(({uid,space,cid})=>sessionStorage.setItem(`atelier.chapter.${uid}.${space}.${cid}`,JSON.stringify({content:'Mon brouillon local',revision:1,mutationId:null})),{uid:a.user.id,space:p.spaceId,cid:c.chapterId});
  await ap.getByRole('button',{name:'Actualiser le chapitre sans effacer ma saisie'}).click();
  await expect(ap.getByRole('button',{name:'Passer à À analyser par l’éditeur',exact:true})).toBeDisabled();
  await ap.evaluate(({uid,space,cid})=>sessionStorage.removeItem(`atelier.chapter.${uid}.${space}.${cid}`),{uid:a.user.id,space:p.spaceId,cid:c.chapterId});
  await ap.getByRole('button',{name:'Actualiser le chapitre sans effacer ma saisie'}).click();
  await action(ap,'Passer à À analyser par l’éditeur');
  await open(ep,title);await select(ep);await ep.getByLabel('Commentaire ou réponse',{exact:true}).fill('Préciser le départ.');
  await action(ep,'Publier un fil sur la sélection');await ep.getByLabel('Motif, réponse de traitement ou constat').fill('Développer ce passage.');
  await action(ep,'Passer à Correction demandée');
  await post(author,url,{mutationId:crypto.randomUUID(),expectedRevision:1,content:'Bonjour le monde. Je pars demain avec ma famille.'});
  await open(ap,title);
  let original;
  await ap.route('**/api/v1/chapters/*/editorial',async route=>{
   if(route.request().method()!=='POST')return route.continue();
   original=route.request().postDataJSON();assert.equal((await route.fetch()).status(),200);await route.abort();
  });
  await ap.getByRole('button',{name:'Signaler comme traité',exact:true}).click();
  await expect(ap.getByRole('status')).toContainText('Résultat non confirmé');
  await ap.unroute('**/api/v1/chapters/*/editorial');await ap.reload();
  const replay=ap.waitForRequest(r=>r.method()==='POST'&&r.url().endsWith('/editorial'));
  await action(ap,'Reprendre la demande');assert.deepEqual((await replay).postDataJSON(),original);
  const persisted=await (await author.request.get(base+`/api/v1/chapters/${c.chapterId}/editorial`)).json();
  assert.equal(persisted.editorial.threads[0].signals.length,1);assert.equal(persisted.editorial.threads[0].state,'Ouvert');
  await expect(ap.getByRole('button',{name:'Clôturer le fil',exact:true})).toHaveCount(0);
  await ap.getByLabel('Motif, réponse de traitement ou constat').fill('Départ précisé dans le texte.');
  await action(ap,'Passer à Corrigé');await action(ap,'Passer à À analyser par l’éditeur');
  await open(ep,title);await ep.getByLabel('Motif, réponse de traitement ou constat').fill('Correction examinée.');await action(ep,'Clôturer le fil');
  await ep.getByRole('button',{name:'Passer à Validé',exact:true}).click();await expect(ep.getByRole('status')).toContainText('REVIEW_ANCHOR_PENDING');
  await ep.getByLabel('Motif, réponse de traitement ou constat').fill('Ancre examinée sur la nouvelle révision.');await action(ep,'Confirmer l’ancre examinée');
  await action(ep,'Passer à Validé');await action(ep,'Passer à Prêt pour publication');
  await open(ep,title);await expect(ep.getByRole('region',{name:'Revue du chapitre'})).toContainText('Prêt pour publication');
  await noOverflow(ep);await ep.screenshot({path:`test-results/editorial/editor-${width}.png`,fullPage:true});
  await open(ap,title);await ap.getByLabel('Motif, réponse de traitement ou constat').fill('Nouvelle question auteur.');await action(ap,'Rouvrir le fil avec motif');
  await expect(ap.getByRole('region',{name:'Revue du chapitre'})).toContainText('Validation obsolète');
  await noOverflow(ap);await ap.screenshot({path:`test-results/editorial/author-${width}.png`,fullPage:true});
  assert.deepEqual(errors,[]);results.push({width,author:true,editor:true,persistence:true,lostResponseReplay:true,noOverflow:true,pageErrors:errors});
  await author.close();await editor.close();
 }
 writeFileSync('test-results/editorial/browser-results.json',JSON.stringify(results,null,2));
 console.log(JSON.stringify(results,null,2));
}finally{await browser.close();}
