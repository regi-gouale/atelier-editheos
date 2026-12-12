// Next build/start + Worker/D1 local. Synthetic accounts only; no provider service.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3040';
const out = process.env.CAPTURE_DIR || 'artifacts/landing';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ headless:true });
try {
 for (const width of [320,360,390,1280]) {
  const context = await browser.newContext({ viewport:{width,height:900}, reducedMotion:'reduce' });
  const page = await context.newPage();
  const errors=[]; page.on('pageerror', e=>errors.push(e.message));
  assert.equal((await page.goto(base)).status(),200);
  await page.getByRole('heading',{level:1}).waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'),'fr');
  assert.equal(await page.locator('h1').count(),1);
  assert.match(await page.title(),/Votre livre commence ici/);
  assert.equal(await page.locator('link[rel="canonical"]').count(),0);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement?.textContent),'Aller au contenu');
  assert.notEqual(await page.locator('.skip-link').evaluate(e=>getComputedStyle(e).outlineStyle),'none');
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
  for(const href of await page.locator('a').evaluateAll(as=>as.map(a=>a.getAttribute('href')))) {
   if(href.startsWith('#')) assert.equal(await page.locator(href).count(),1);
   else assert.equal((await context.request.get(new URL(href,base).href)).status(),200);
  }
  await page.getByText('Faut-il déjà avoir un plan ?', {exact:true}).focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('details').first().getAttribute('open'),'');
  await page.locator('details').first().locator('summary').click();
  await page.screenshot({path:`${out}/landing-${width}.png`,fullPage:true});
  await page.getByRole('link',{name:'Commencer mon livre'}).first().click();
  await page.getByLabel('Nom d’auteur').waitFor();
  assert.match(page.url(),/mode=sign-up/);
  await page.getByRole('button',{name:'Se connecter',exact:true}).click();
  assert.equal(await page.getByLabel('Nom d’auteur').count(),0);
  assert.equal(errors.length,0,errors.join('\n'));
  await context.close();
  console.log(`Landing ${width}px : liens, débordement, clavier, FAQ, SEO, inscription OK`);
 }
 const context = await browser.newContext();
 const page = await context.newPage();
 await page.goto(base);
 await page.getByRole('link',{name:'Commencer mon livre'}).first().click();
 await page.getByLabel('Nom d’auteur').fill('Auteur fictif landing');
 await page.getByLabel('Adresse e-mail').fill(`landing-${Date.now()}@example.test`);
 await page.getByLabel('Mot de passe',{exact:true}).fill('Landing-fictive-2026!');
 await page.getByRole('button',{name:'Créer mon compte',exact:true}).click();
 await page.getByRole('heading',{name:'Bienvenue, Auteur fictif landing'}).waitFor();
 await page.goto(base);
 await page.getByRole('link',{name:'Accéder à mon espace'}).first().waitFor();
 assert.equal(await page.getByRole('link',{name:'Commencer mon livre'}).count(),0);
 await page.getByRole('link',{name:'Accéder à mon espace'}).first().click();
 await page.getByRole('heading',{name:'Bienvenue, Auteur fictif landing'}).waitFor();
 await page.getByRole('button',{name:'Se déconnecter'}).click();
 await page.getByText('Vous êtes déconnecté.',{exact:true}).waitFor();
 await page.goto(base);
 await page.getByRole('link',{name:'Se connecter',exact:true}).first().click();
 await page.getByRole('button',{name:'Ouvrir ma session',exact:true}).waitFor();
 assert.equal(await page.getByLabel('Nom d’auteur').count(),0);
 console.log('Compte réel local : inscription fictive, session persistante, CTA connecté et déconnexion OK');
 await page.route('**/api/v1/me',r=>r.abort());
 await page.goto(base);
 await page.getByRole('link',{name:'Commencer mon livre'}).first().waitFor();
 console.log('Landing accessible après interruption du service de session OK');
 await context.close();
} finally { await browser.close(); }
