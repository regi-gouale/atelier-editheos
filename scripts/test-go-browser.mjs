import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const browser = await chromium.launch({headless:true});
try {
 for (const width of [320,390,1280]) {
  const page = await browser.newPage({viewport:{width,height:900}});
  await page.goto(process.env.TEST_BASE_URL || 'http://127.0.0.1:3000');
  const response = page.waitForResponse(r => r.url().endsWith('/api/daily-goal') && r.request().method()==='POST');
  await page.getByRole('button',{name:'Calculer mon objectif quotidien'}).click();
  assert.equal((await response).status(),200);
  await page.getByRole('status').filter({hasText:'473 mots par jour'}).waitFor();
  await page.getByLabel('Jours d’écriture restants').fill('0');
  await page.getByRole('button',{name:'Calculer mon objectif quotidien'}).click();
  await page.getByRole('status').filter({hasText:'Ajoutez des jours'}).waitFor();
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
  await page.route('**/api/daily-goal',route=>route.abort());
  await page.getByRole('button',{name:'Calculer mon objectif quotidien'}).click();
  await page.getByRole('status').filter({hasText:'Calcul indisponible'}).waitFor();
  assert.equal(await page.getByLabel('Objectif en mots').inputValue(),'10000');
  await page.close();
  console.log(`Browser OK: ${width}px, real Go request, zero days, network error, retained values`);
 }
} finally { await browser.close(); }
