import {fillEditor} from './editor-test-utils.mjs';
import {chromium,expect} from '@playwright/test';
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const base=process.env.TEST_BASE_URL||'http://127.0.0.1:3021';
assert(['localhost','127.0.0.1'].includes(new URL(base).hostname),'Local candidate only');
const out=process.env.TEST_SCREENSHOTS_DIR||'../evidence/rich';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const ctx=await browser.newContext({viewport:{width:1440,height:1000}});ctx.on('page',p=>p.on('dialog',d=>d.accept()));
const p=await ctx.newPage();p.setDefaultTimeout(15000);const logs=[];const errors=[];p.on('pageerror',e=>errors.push(e.message));
const field=page=>page.getByRole('textbox',{name:'Texte du chapitre',exact:true});
const save=page=>page.getByRole('button',{name:'Enregistrer',exact:true});
const saved=page=>expect(page.locator('.save-bar:visible')).toContainText('Enregistré en ligne');
const text=page=>field(page).evaluate(el=>el.innerText);
const selectAll=async page=>{await field(page).focus();await page.keyboard.press('ControlOrMeta+a');};
const exportFile=async(page,name)=>{const details=page.locator('.manuscript:visible > details');if(await details.getAttribute('open')===null)await details.locator('summary').click();const event=page.waitForEvent('download');await page.getByRole('button',{name,exact:true}).click();return readFile(await (await event).path(),'utf8');};
let release=()=>{};
try{
 const email=`rich-${Date.now()}@example.test`,password='Fictitious-rich-2026!';
 await p.goto(base+'/compte');await p.getByRole('button',{name:'Créer un compte',exact:true}).click();await p.getByLabel('Nom d’auteur').fill('Auteur fictif riche');await p.getByLabel('Adresse e-mail').fill(email);await p.getByLabel('Mot de passe',{exact:true}).fill(password);await p.getByRole('button',{name:'Créer mon compte',exact:true}).click();
 await p.getByRole('button',{name:'Créer mon livre',exact:true}).click();await p.getByLabel('Titre du livre',{exact:true}).fill('Le phare — manuscrit riche fictif');await p.getByRole('button',{name:'Créer mon projet',exact:true}).click();await p.getByRole('button',{name:'Créer mon premier chapitre',exact:true}).click();await p.getByLabel('Titre du chapitre',{exact:true}).fill('Une lumière dans la nuit');await p.getByRole('button',{name:'Créer le chapitre',exact:true}).click();
 await expect(field(p)).toHaveAttribute('contenteditable','true');await fillEditor(field(p),'Été. Une carte attend Nina.');await selectAll(p);await p.getByRole('button',{name:'Gras',exact:true}).click();await expect(field(p).locator('strong')).toHaveText('Été. Une carte attend Nina.');
 await p.getByRole('button',{name:'Italique',exact:true}).click();await p.getByRole('button',{name:'Souligné',exact:true}).click();
 const response=p.waitForResponse(r=>r.request().method()==='POST'&&/\/chapters\/[^/]+$/.test(r.url()));await save(p).click();const url=(await response).url();await saved(p);
 let snapshot=await (await p.request.get(url)).json();assert.equal(snapshot.wordCount,5);assert.equal(snapshot.richDocument.version,1);const original=snapshot.richDocument;
 await p.reload();await expect(field(p).locator('strong')).toBeVisible();await expect(field(p).locator('em')).toBeVisible();await expect(field(p).locator('u')).toBeVisible();
 await selectAll(p);await p.getByRole('combobox',{name:'Style du texte',exact:true}).selectOption('2');await p.getByRole('combobox',{name:'Alignement',exact:true}).selectOption('center');await expect(field(p).locator('h2')).toHaveCSS('text-align','center');
 await p.getByRole('button',{name:'Annuler',exact:true}).click();await expect(field(p).locator('h2')).not.toHaveCSS('text-align','center');await p.getByRole('button',{name:'Rétablir',exact:true}).click();await expect(field(p).locator('h2')).toHaveCSS('text-align','center');
 await save(p).click();await saved(p);snapshot=await (await p.request.get(url)).json();assert.equal(snapshot.wordCount,5);logs.push('Création, marques, titre, alignement, annuler/rétablir, recharge et compteur format seul : OK');
 // Link dialog must retain the selected text and reject unsafe protocols.
 await selectAll(p);await p.getByRole('button',{name:'Lien',exact:true}).click();await p.getByLabel('Adresse du lien').fill('javascript:alert(1)');await p.getByRole('button',{name:'Appliquer le lien',exact:true}).click();await expect(p.getByRole('dialog')).toBeVisible();await p.getByLabel('Adresse du lien').fill('https://example.test/chapitre');await p.getByRole('button',{name:'Appliquer le lien',exact:true}).click();await expect(field(p).locator('a')).toHaveAttribute('href','https://example.test/chapitre');
 await field(p).locator('a').click();await expect(p.getByRole('dialog')).toBeVisible();await p.getByLabel('Texte du lien').fill('Été. Une autre carte attend Nina.');await p.getByRole('button',{name:'Appliquer le lien',exact:true}).click();await expect(field(p).locator('a')).toHaveText('Été. Une autre carte attend Nina.');await field(p).locator('a').click();await p.getByLabel('Adresse du lien').fill('adresse invalide');await p.getByRole('button',{name:'Annuler le lien',exact:true}).click();await save(p).click();await saved(p);
 await field(p).evaluate(el=>{el.focus();const data=new DataTransfer();data.setData('text/html','<p onclick="alert(1)"><strong>Collage sûr</strong><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)"> lien</a></p>');el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));});
 await expect(field(p)).toContainText('Collage sûr');assert.equal(await field(p).locator('script,img,[onclick],[onerror],a[href^="javascript:"]').count(),0);await save(p).click();await saved(p);logs.push('Lien sûr, refus javascript et collage assaini : OK');
 // Plain and rich exports must describe the same confirmed revision.
 snapshot=await (await p.request.get(url)).json();assert.equal(await exportFile(p,'Exporter le texte'),snapshot.content);assert.deepEqual(JSON.parse(await exportFile(p,'Exporter le document riche')),snapshot.richDocument);
 await p.getByRole('button',{name:'Voir la version enregistrée',exact:true}).click();await expect(p.locator('.rich-reading:visible')).toContainText('Collage sûr');await expect(p.getByLabel('Texte examiné — sélectionnez un passage',{exact:true})).toHaveValue(snapshot.content);await p.getByRole('button',{name:'Revenir à l’écriture',exact:true}).click();logs.push('Relecture riche, ancrages sur texte canonique, exports texte/JSON exacts : OK');
 // Distinct formats in concurrent local drafts, real response delayed after commit.
 const b=await ctx.newPage();await b.goto(p.url());await expect(field(b)).toHaveAttribute('contenteditable','true');
 await fillEditor(field(p),'Envoi A');await selectAll(p);await p.getByRole('button',{name:'Gras',exact:true}).click();
 let sent;const ready=Promise.withResolvers(),gate=Promise.withResolvers();release=gate.resolve;
 await p.route(url,async route=>{if(route.request().method()!=='POST')return route.continue();sent=route.request().postDataJSON();const res=await route.fetch();ready.resolve(res.status());await gate.promise;await route.fulfill({response:res});});
 await save(p).click();assert.equal(await ready.promise,200);
 await fillEditor(field(p),'Brouillon récent A');await selectAll(p);await p.getByRole('button',{name:'Italique',exact:true}).click();
 await fillEditor(field(b),'Brouillon distinct B');await selectAll(b);await b.getByRole('button',{name:'Souligné',exact:true}).click();
 const draftA=JSON.parse(await exportFile(p,'Exporter le document riche'));const draftB=JSON.parse(await exportFile(b,'Exporter le document riche'));
 release();await expect(p.locator('.save-bar:visible')).toContainText('Brouillon sur cet appareil');await p.unrouteAll({behavior:'wait'});
 for(const pages of [[b,p],[p,b]]){for(const page of pages)await page.reload();assert.deepEqual(JSON.parse(await exportFile(p,'Exporter le document riche')),draftA);assert.deepEqual(JSON.parse(await exportFile(b,'Exporter le document riche')),draftB);}
 await save(b).click();await expect(b.locator('.save-bar:visible')).toContainText('Enregistrement refusé');await b.reload();assert.deepEqual(JSON.parse(await exportFile(b,'Exporter le document riche')),draftB);assert.deepEqual((await (await p.request.get(url)).json()).richDocument,sent.richDocument);logs.push('Deux onglets, formats distincts, réponse réelle retardée, recharges deux ordres, refus du conflit sans perte : OK');
 await save(p).click();await saved(p);
 // Keyboard commands, semantic lists and offline recovery on real APIs.
 await fillEditor(field(p),'Premier\nDeuxième');await selectAll(p);
 await p.getByRole('button',{name:'Liste à puces',exact:true}).click();await expect(field(p).locator('ul > li')).toHaveCount(2);
 await p.getByRole('button',{name:'Liste numérotée',exact:true}).click();await expect(field(p).locator('ol > li')).toHaveCount(2);
 await p.getByRole('button',{name:'Liste numérotée',exact:true}).click();await p.getByRole('button',{name:'Citation',exact:true}).click();await expect(field(p).locator('blockquote')).toBeVisible();
 await p.getByRole('button',{name:'Citation',exact:true}).click();await expect(field(p).locator('blockquote')).toHaveCount(0);
 await selectAll(p);if(await p.getByRole('button',{name:'Gras',exact:true}).getAttribute('aria-pressed')==='true')await p.getByRole('button',{name:'Gras',exact:true}).click();await field(p).press('ControlOrMeta+Home');await p.keyboard.press('Shift+End');await p.keyboard.press('ControlOrMeta+b');await selectAll(p);await expect(p.getByRole('button',{name:'Gras',exact:true})).toHaveAttribute('aria-pressed','mixed');const formatted=JSON.parse(await exportFile(p,'Exporter le document riche'));
 await field(p).focus();await p.keyboard.press('ControlOrMeta+z');await p.keyboard.press('ControlOrMeta+Shift+z');assert.deepEqual(JSON.parse(await exportFile(p,'Exporter le document riche')),formatted);
 await p.getByRole('combobox',{name:'Style du texte',exact:true}).focus();await p.keyboard.press('ArrowRight');await expect(p.getByRole('button',{name:'Gras',exact:true})).toBeFocused();await p.keyboard.press('Tab');await expect(field(p)).toBeFocused();
 await ctx.setOffline(true);await save(p).click();await expect(p.locator('.save-bar:visible')).toContainText('Confirmation de l’enregistrement indisponible');await ctx.setOffline(false);await p.getByRole('button',{name:'Reprendre la sauvegarde',exact:true}).click();await saved(p);assert.deepEqual((await (await p.request.get(url)).json()).richDocument,formatted);
 logs.push('Listes sémantiques, citation, raccourcis, navigation clavier de la barre, hors ligne puis reprise : OK');
 // Focus mode is reversible without destroying draft or formatting.
 await p.getByRole('button',{name:'Concentration',exact:true}).click();await expect(p.getByRole('button',{name:'Quitter la concentration',exact:true})).toBeVisible();await field(p).focus();await p.keyboard.press('Escape');await expect(p.getByRole('button',{name:'Concentration',exact:true})).toBeFocused();
 for(const width of [320,390,1440]){await p.setViewportSize({width,height:width===320?740:width===390?844:1000});await p.evaluate(()=>scrollTo(0,0));assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`overflow ${width}`);const box=await field(p).boundingBox();if(width<1024){assert(box.y<=400,`manuscript starts at ${box.y}`);assert(box.height>=240);}logs.push(`Disposition ${width}px : texte y=${box.y}, hauteur=${box.height}, sans débordement`);await p.screenshot({path:`${out}/writing-${width}.png`,fullPage:true});}
 await writeFile(`${out}/journal.json`,JSON.stringify({base,email,logs,errors,at:new Date().toISOString(),method:'Chromium et APIs D1 locales réelles. Aucun essai physique/utilisateur.'},null,2));assert.deepEqual(errors,[]);console.log(logs.join('\n'));
}finally{release();await browser.close();}
