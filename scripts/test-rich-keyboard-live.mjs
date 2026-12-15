import {chromium,expect} from '@playwright/test';
import {fillEditor,expectEditorText} from './editor-test-utils.mjs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3024';
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname),'Local only');
const out=process.env.TEST_SCREENSHOTS_DIR||'../evidence/keyboard';await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:['--no-sandbox']});
const p=await browser.newPage({viewport:{width:1440,height:1000}});p.setDefaultTimeout(5000);p.on('dialog',d=>d.accept());
const results=[],errors=[];p.on('pageerror',e=>errors.push(e.message));
const field=p.getByRole('textbox',{name:'Texte du chapitre',exact:true});
const btn=name=>p.getByRole('button',{name,exact:true});
const select=async()=>{await field.focus();await field.press('ControlOrMeta+a');};
const exported=async()=>{const d=p.locator('.manuscript:visible > details');if(await d.getAttribute('open')===null)await d.locator('summary').click();const dl=p.waitForEvent('download');await btn('Exporter le document riche').click();return JSON.parse(await readFile(await (await dl).path(),'utf8'));};
const run=async(name,fn)=>{try{await fn();results.push({name,pass:true});}catch(e){results.push({name,pass:false,error:e.message});await p.screenshot({path:`${out}/${name.replaceAll(/[^a-z0-9]/gi,'-')}.png`,fullPage:true});if(await p.getByRole('dialog').isVisible())await p.keyboard.press('Escape');}console.log(JSON.stringify(results.at(-1)));};
const seed=async(text)=>{await fillEditor(field,text);await select();if(await btn('Gras').getAttribute('aria-pressed')!=='true')await btn('Gras').click();await select();await btn('Lien').click();await p.getByLabel('Adresse du lien').fill('https://example.test/avant');await btn('Appliquer le lien').click();return exported();};
try{
 await p.goto(base+'/compte');await btn('Créer un compte').click();await p.getByLabel('Nom d’auteur').fill('Clavier fictif IGG124');await p.getByLabel('Adresse e-mail').fill(`keyboard-${Date.now()}@example.test`);await p.getByLabel('Mot de passe',{exact:true}).fill('Clavier-fictif-2026!');await btn('Créer mon compte').click();await btn('Créer mon livre').click();await p.getByLabel('Titre du livre',{exact:true}).fill('Clavier fictif');await btn('Créer mon projet').click();await btn('Créer mon premier chapitre').click();await p.getByLabel('Titre du chapitre',{exact:true}).fill('Liens');await btn('Créer le chapitre').click();
 for(const [shape,text] of [['simple','Été 🌍 é'],['multibloc','Été 🌍 é\n\nDeuxième ligne.']]){
  for(const key of ['Enter','Space'])for(const action of ['Annuler','Retirer','Appliquer'])await run(`${shape}-${action}-${key}`,async()=>{
   const before=await seed(text);await select();await btn('Lien').click();await p.getByLabel('Adresse du lien').fill('https://example.test/apres');await btn(`${action} le lien`).focus();await p.keyboard.press(key);
   await expect(p.getByRole('dialog')).not.toBeVisible();const focusCorrect=await (action==='Annuler'?btn('Lien'):field).evaluate(el=>el===document.activeElement);
   await expectEditorText(field,text);const after=await exported();
   if(action==='Annuler')assert.deepEqual(after,before);
   else {const expected=structuredClone(before);const visit=n=>{if(n.marks)n.marks=action==='Retirer'?n.marks.filter(m=>m.type!=='link'):n.marks.map(m=>m.type==='link'?{...m,attrs:{...m.attrs,href:'https://example.test/apres'}}:m);if(n.marks?.length===0)delete n.marks;n.content?.forEach(visit);};visit(expected.doc);assert.deepEqual(after,expected);}
   assert(focusCorrect,'Focus returned to the expected control');
  });
  for(const control of ['Adresse du lien','Texte du lien','Annuler le lien','Retirer le lien','Appliquer le lien'])await run(`${shape}-Escape-${control}`,async()=>{
   const before=await seed(text);await select();await btn('Lien').click();await p.getByLabel('Adresse du lien').fill('https://example.test/apres');await (control.endsWith('le lien')?btn(control):p.getByLabel(control)).focus();await p.keyboard.press('Escape');await expect(p.getByRole('dialog')).not.toBeVisible();await expect(btn('Lien')).toBeFocused();assert.deepEqual(await exported(),before);
  });
  for(const control of ['Adresse du lien','Texte du lien'])await run(`${shape}-Enter-${control}`,async()=>{
   await seed(text);await select();await btn('Lien').click();await p.getByLabel('Adresse du lien').fill('https://example.test/apres');await p.getByLabel(control).focus();await p.keyboard.press('Enter');await expect(p.getByRole('dialog')).not.toBeVisible();await expect(field).toBeFocused();await expectEditorText(field,text);assert((await field.locator('a').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href')))).every(h=>h==='https://example.test/apres'));
  });
 }

 await run('input-space-and-composition',async()=>{
  const before=await seed('Composition fictive');await select();await btn('Lien').click();
  const address=p.getByLabel('Adresse du lien');await address.fill('https://example.test/apres');await address.press('Space');await expect(address).toHaveValue('https://example.test/apres ');await expect(p.getByRole('dialog')).toBeVisible();
  await address.fill('https://example.test/apres');await address.evaluate(el=>el.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true})));
  await expect(p.getByRole('dialog')).toBeVisible();await address.press('Escape');assert.deepEqual(await exported(),before);
 });
 await p.setViewportSize({width:320,height:740});
 for(const control of ['Plus','Lien','Liste à puces','Alignement'])await run(`mobile-Escape-${control}`,async()=>{
  const before=await exported();if(await btn('Plus').getAttribute('aria-expanded')!=='true')await btn('Plus').click();await (control==='Alignement'?p.getByLabel(control):btn(control)).focus();await p.keyboard.press('Escape');await expect(btn('Plus')).toHaveAttribute('aria-expanded','false');await expect(p.locator('.rich-secondary')).not.toBeVisible();await expect(btn('Plus')).toBeFocused();assert.deepEqual(await exported(),before);
 });
 assert.deepEqual(errors,[]);
}finally{await writeFile(`${out}/results.json`,JSON.stringify({results,errors,method:'Chromium local, API/D1 réels, comptes fictifs'},null,2));await browser.close();}
assert.equal(results.filter(r=>!r.pass).length,0,'Keyboard regressions');
