import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
const base = process.env.TEST_BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch({ headless: true });
try {
  for (const width of [320, 390, 1280]) {
    // Respect Better Auth’s shared 10-second login bucket in the local relay.
    await delay(11000);
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    const email = `relay-${width}-${Date.now()}@example.test`;
    await page.goto(base + '/compte');
    await page.getByRole('button', { name: 'Créer un compte', exact: true }).click();
    await page.getByLabel('Nom d’auteur').fill('Auteur fictif');
    await page.getByLabel('Adresse e-mail').fill(email);
    await page.getByLabel('Mot de passe', { exact: true }).fill('Demonstration-fictive-2026!');
    await page.getByRole('button', { name: 'Créer mon compte', exact: true }).click();
    await page.getByRole('heading', { name: 'Bienvenue, Auteur fictif' }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.equal(await page.evaluate(() => document.cookie), '');
    await page.reload();
    await page.getByRole('heading', { name: 'Bienvenue, Auteur fictif' }).waitFor();
    const denied = await context.request.post(base + '/api/auth/sign-out', { headers: { origin: 'https://foreign.test' }, data: {} });
    assert.equal(denied.status(), 403);
    assert.equal((await context.request.get(base + '/api/v1/me')).status(), 200);
    await page.getByRole('button', { name: 'Se déconnecter' }).click();
    await page.getByRole('status').filter({ hasText: 'Vous êtes déconnecté.' }).waitFor();
    assert.equal((await context.request.get(base + '/api/v1/me')).status(), 401);
    await page.getByLabel('Adresse e-mail').fill(email);
    await page.getByLabel('Mot de passe', { exact: true }).fill('Wrong-password-2026!');
    await page.getByRole('button', { name: 'Ouvrir ma session' }).click();
    await page.getByRole('status').filter({ hasText: 'Vérifiez vos informations' }).waitFor();
    await page.getByLabel('Mot de passe', { exact: true }).fill('Demonstration-fictive-2026!');
    await page.getByRole('button', { name: 'Ouvrir ma session' }).click();
    await page.getByRole('heading', { name: 'Bienvenue, Auteur fictif' }).waitFor();
    await page.getByRole('button', { name: 'Se déconnecter' }).click();
    await page.getByRole('status').filter({ hasText: 'Vous êtes déconnecté.' }).waitFor();
    await page.route('**/api/auth/sign-in/email', route => route.abort());
    await page.getByLabel('Adresse e-mail').fill(email);
    await page.getByLabel('Mot de passe', { exact: true }).fill('Demonstration-fictive-2026!');
    await page.getByRole('button', { name: 'Ouvrir ma session' }).click();
    await page.getByRole('status').filter({ hasText: 'Connexion interrompue' }).waitFor();
    assert.equal(await page.getByLabel('Adresse e-mail').inputValue(), email);
    await context.close();
    console.log(`Compte OK ${width}px : inscription, rechargement, CSRF, déconnexion, reconnexion, erreur réseau`);
  }
} finally { await browser.close(); }
