import {expectEditorText,fillEditor} from './editor-test-utils.mjs';
import {chromium, expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Catch a late receipt overwriting another tab's draft; all API writes reach local D1.
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3011';
assert(['127.0.0.1','localhost'].includes(new URL(base).hostname),'Local test only');
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const context=await browser.newContext();
const a=await context.newPage();
context.on('page',p=>p.on('dialog',d=>d.accept()));
a.on('dialog',d=>d.accept());
context.setDefaultTimeout(15000);
const field=p=>p.getByRole('textbox',{name:'Texte du chapitre',exact:true});
const save=p=>p.getByRole('button',{name:'Enregistrer',exact:true});
const local=p=>expect(p.getByText('Brouillon sur cet appareil — à enregistrer',{exact:true})).toBeVisible();
let release;
try {
 await a.goto(base+'/compte');
 await a.getByRole('button',{name:'Créer un compte',exact:true}).click();
 await a.getByLabel('Nom d’auteur').fill('Test fictif deux onglets');
 await a.getByLabel('Adresse e-mail').fill(`tabs-${Date.now()}@example.test`);
 await a.getByLabel('Mot de passe',{exact:true}).fill('Fictitious-tabs-2026!');
 await a.getByRole('button',{name:'Créer mon compte',exact:true}).click();
 await a.getByRole('button',{name:'Créer mon livre',exact:true}).click();
 await a.getByLabel('Titre du livre',{exact:true}).fill('Brouillons fictifs IGG111');
 await a.getByRole('button',{name:'Créer mon projet',exact:true}).click();
 await a.getByRole('button',{name:'Créer mon premier chapitre',exact:true}).click();
 await a.getByLabel('Titre du chapitre',{exact:true}).fill('Deux onglets');
 await a.getByRole('button',{name:'Créer le chapitre',exact:true}).click();
 await expectEditorText(field(a),'');
 const b=await context.newPage();await b.goto(a.url());await expectEditorText(field(b),'');
 const sent='Été.\n\nTexte envoyé par A.';
 const draftA=sent+'\nSuite récente de A.';
 const draftB='Formulation distincte de B.\n\nÉléphant — fin.  ';
 let command,url,receipt;
 const ready=Promise.withResolvers();const gate=Promise.withResolvers();release=gate.resolve;
 await a.route('**/api/v1/projects/*/chapters/*',async route=>{
  if(route.request().method()!=='POST')return route.continue();
  command=route.request().postDataJSON();url=route.request().url();
  const response=await route.fetch();receipt=await response.json();
  ready.resolve(response.status());await gate.promise;await route.fulfill({response});
 });
 await fillEditor(field(a),sent);await save(a).click();assert.equal(await ready.promise,200);
 await fillEditor(field(a),draftA);await fillEditor(field(b),draftB);
 assert.equal((await (await a.request.get(url)).json()).content,sent);
 release();await local(a);await expectEditorText(field(b),draftB);
 console.log('PASS real HTTP 200 held after commit; server contains sent A only');
 await a.unrouteAll({behavior:'wait'});
 for(const pages of [[b,a],[a,b]]){
  for(const p of pages)await p.reload();
  await expectEditorText(field(a),draftA);await expectEditorText(field(b),draftB);
 }
 console.log('PASS exact A and B drafts after reloads in both orders');
 for(const [p,text] of [[a,draftA],[b,draftB]]){
  await p.getByText('Copies et aide à la sauvegarde',{exact:true}).click();
  const download=p.waitForEvent('download');await p.getByRole('button',{name:'Exporter le texte',exact:true}).click();
  assert.equal(await readFile(await (await download).path(),'utf8'),text);
 }
 console.log('PASS exports preserve exact accents, blank lines and trailing spaces');
 expect(await (await a.request.get(url)).json()).toMatchObject({content:sent,revision:receipt.revision,wordCount:5});
 // B's old revision must not silently overwrite A on the server.
 await save(b).click();await expect(b.getByText(/Enregistrement refusé ou version périmée/)).toBeVisible();
 await b.reload();await expectEditorText(field(b),draftB);
 assert.equal((await (await a.request.get(url)).json()).content,sent);
 console.log('PASS stale B save refused; draft retained; server unchanged');
 // Drop a genuine success, reload, then resend the identical command.
 const commands=[];let lostReceipt;
 await a.route(url,async route=>{
  if(route.request().method()!=='POST')return route.continue();
  commands.push(route.request().postDataJSON());const response=await route.fetch();assert.equal(response.status(),200);
  if(commands.length===1){lostReceipt=await response.json();return route.abort();}
  await route.fulfill({response});
 });
 await save(a).click();await expect(a.getByText('Confirmation de l’enregistrement indisponible. Votre saisie est conservée.',{exact:true})).toBeVisible();
 const newer=draftA+'\nAprès réponse perdue.';await fillEditor(field(a),newer);await a.reload();await expectEditorText(field(a),newer);
 await a.getByRole('button',{name:'Reprendre la sauvegarde',exact:true}).click();await local(a);
 assert.equal(commands.length,2);assert.deepEqual(commands[0],commands[1]);
 expect(await (await a.request.get(url)).json()).toMatchObject({content:draftA,revision:lostReceipt.revision,wordCount:9});
 await b.reload();await expectEditorText(field(b),draftB);
 console.log('PASS lost real 200 resumed with identical command; no extra revision; B retained');
 await a.unrouteAll({behavior:'wait'});
 // Existing storage formats must remain readable, including the former session fallback.
 const user=(await (await a.request.get(base+'/api/v1/me')).json()).userId;
 const parts=new URL(url).pathname.split('/');const key=`atelier.chapter.${user}.${parts[4]}.${parts[6]}`;
 for(const storage of ['localStorage','sessionStorage']){
  const old='Ancien brouillon '+storage+'\n\nété.';
  await a.evaluate(({key,old,storage,revision})=>{localStorage.removeItem(key);sessionStorage.removeItem(key);window[storage].setItem(key,JSON.stringify({content:old,revision,mutationId:null}));},{key,old,storage,revision:lostReceipt.revision});
  await a.reload();await expectEditorText(field(a),old);
 }
 console.log('PASS existing local and session drafts without pendingContent');
 const legacy='Ancienne commande en attente.\n\nÉté.';
 await a.evaluate(({key,legacy,revision})=>{sessionStorage.removeItem(key);localStorage.setItem(key,JSON.stringify({content:legacy,revision,mutationId:crypto.randomUUID()}));},{key,legacy,revision:lostReceipt.revision});
 await a.reload();await expectEditorText(field(a),legacy);
 await a.getByRole('button',{name:'Reprendre la sauvegarde',exact:true}).click();
 await expect(a.getByText(/Enregistrement refusé ou version périmée/)).toBeVisible();
 await a.reload();await expectEditorText(field(a),legacy);
 assert.notEqual((await (await a.request.get(url)).json()).content,legacy);
 assert.notEqual(await a.evaluate(key=>sessionStorage.getItem(key),key),null);
 await b.reload();await expectEditorText(field(b),draftB);
 console.log('PASS legacy unsent plain command refused on rich chapter; both drafts retained; old committed receipt replays covered by D1 tests');
 assert.equal(command.content,sent);
 const incompatible=JSON.stringify({content:'Copie future intacte',revision:lostReceipt.revision,mutationId:null,richDocument:{version:99,doc:{type:'doc',content:[]}}});
 await a.evaluate(({key,incompatible})=>sessionStorage.setItem(key,incompatible),{key,incompatible});await a.reload();
 await expect(a.getByText('Brouillon incompatible. Exportez la copie de récupération avant de choisir la version enregistrée.',{exact:true})).toBeVisible();await expect(field(a)).toHaveAttribute('contenteditable','false');
 const copy=a.waitForEvent('download');await a.getByRole('button',{name:'Exporter la copie de récupération',exact:true}).click();assert.equal(await readFile(await (await copy).path(),'utf8'),incompatible);
 console.log('PASS incompatible recovery blocks editing and exports original bytes');
} finally {release?.();await browser.close();}
