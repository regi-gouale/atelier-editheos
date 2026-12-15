// Run seed with the rich frontend, then old with frontend 06d471e8 on the same origin.
import {chromium,expect} from '@playwright/test';
import {fillEditor} from './editor-test-utils.mjs';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3024';assert(['localhost','127.0.0.1'].includes(new URL(base).hostname));
const out=process.env.TEST_ROLLBACK_DIR||'../evidence/rollback';await mkdir(out,{recursive:true});
const phase=process.argv[2];assert(['seed','old','restored'].includes(phase));
const browser=await chromium.launch({args:['--no-sandbox']});
const context=await browser.newContext(phase==='seed'?{}:{storageState:`${out}/session.json`});const p=await context.newPage();p.setDefaultTimeout(15000);p.on('dialog',d=>d.accept());
const btn=name=>p.getByRole('button',{name,exact:true});const field=p.getByRole('textbox',{name:'Texte du chapitre',exact:true});
try {
 if(phase==='seed'){
  await p.goto(base+'/compte');await btn('Créer un compte').click();await p.getByLabel('Nom d’auteur').fill('Retour arrière fictif');await p.getByLabel('Adresse e-mail').fill(`rollback-${Date.now()}@example.test`);await p.getByLabel('Mot de passe',{exact:true}).fill('Retour-fictif-2026!');await btn('Créer mon compte').click();await btn('Créer mon livre').click();await p.getByLabel('Titre du livre',{exact:true}).fill('Données fictives retour arrière');await btn('Créer mon projet').click();await btn('Créer mon premier chapitre').click();await p.getByLabel('Titre du chapitre',{exact:true}).fill('Riche');await btn('Créer le chapitre').click();
  await fillEditor(field,'  Été 🌍 é\n\nDeuxième ligne.\t  ');await field.press('ControlOrMeta+a');await btn('Gras').click();await btn('Lien').click();await p.getByLabel('Adresse du lien').fill('https://example.test/retour');await btn('Appliquer le lien').click();
  const response=p.waitForResponse(r=>r.request().method()==='POST'&&/\/chapters\/[^/]+$/.test(r.url()));await btn('Enregistrer').click();const res=await response;assert.equal(res.status(),200);await expect(p.locator('.save-bar:visible')).toContainText('Enregistré en ligne');
  const url=res.url(),command=res.request().postDataJSON(),receipt=await res.json(),snapshot=await (await p.request.get(url)).json();const project=url.replace(/\/chapters\/[^/]+$/,'');const progress=await (await p.request.get(project+'/progress')).json();
  await writeFile(`${out}/fixture.json`,JSON.stringify({pageUrl:p.url(),url,project,command,receipt,snapshot,progress},null,2));await context.storageState({path:`${out}/session.json`});
  console.log('seed: rich Unicode, empty block, bold, link; confirmed revision, receipt and progress saved');
 }else{
  const f=JSON.parse(await readFile(`${out}/fixture.json`,'utf8'));await p.goto(f.pageUrl);await expect(field).toHaveValue(f.snapshot.content);assert.equal(await field.evaluate(el=>el.tagName),'TEXTAREA');assert.deepEqual(await (await p.request.get(f.url)).json(),f.snapshot);
  const progressBefore=await (await p.request.get(f.project+'/progress')).json();
  const retry=await p.request.post(f.url,{headers:{Origin:base},data:f.command});assert.equal(retry.status(),200);assert.deepEqual(await retry.json(),f.receipt);
  await field.fill('Tentative ancienne interface — copie locale à préserver');const event=p.waitForResponse(r=>r.url()===f.url&&r.request().method()==='POST');await btn('Enregistrer').click();const refused=await event;assert.equal(refused.status(),409);assert.equal(refused.request().postDataJSON().richDocument,undefined);await expect(p.locator('.save-bar:visible')).toContainText('Enregistrement refusé');await expect(field).toHaveValue('Tentative ancienne interface — copie locale à préserver');assert.deepEqual(await (await p.request.get(f.url)).json(),f.snapshot);
  const details=p.locator('.manuscript:visible > details');if(await details.getAttribute('open')===null)await details.locator('summary').click();const download=p.waitForEvent('download');await btn('Exporter le texte').click();assert.equal(await readFile(await (await download).path(),'utf8'),'Tentative ancienne interface — copie locale à préserver');
  assert.deepEqual(await (await p.request.get(f.project+'/progress')).json(),progressBefore);
  await p.screenshot({path:`${out}/${phase}-refusal.png`,fullPage:true});
  const manage=p.locator('.chapter-picker:visible > details');if(await manage.getAttribute('open')===null)await manage.locator('summary').click();await btn('+ Ajouter un chapitre').click();await p.getByLabel('Titre du chapitre',{exact:true}).fill(`Simple ${phase}`);await btn('Créer le chapitre').click();await expect(field).toHaveValue('');await field.fill('Chapitre simple toujours modifiable.');const saved=p.waitForResponse(r=>r.request().method()==='POST'&&/\/chapters\/[^/]+$/.test(r.url()));await btn('Enregistrer').click();const s=await saved;assert.equal(s.status(),200);await expect(p.locator('.save-bar:visible')).toContainText('Enregistré en ligne');const plain=await (await p.request.get(s.url())).json();assert.equal(plain.content,'Chapitre simple toujours modifiable.');assert.equal(plain.richDocument,null);
  console.log(`${phase}: old textarea reads exact Unicode; receipt replay unchanged; 409 with explicit UI refusal; draft/export preserved; rich document/revision/progress unchanged; plain chapter writable`);
 }
}finally{await browser.close();}
