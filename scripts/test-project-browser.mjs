import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
const base = process.env.TEST_BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch({ headless: true });
try {
  for (const width of [320, 390, 1280]) {
    await delay(11000);
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const page = await context.newPage();
    await page.goto(base + '/compte');
    await page.getByRole('button', { name: 'Créer un compte', exact: true }).click();
    await page.getByLabel('Nom d’auteur').fill('Auteur fictif');
    await page.getByLabel('Adresse e-mail').fill(`projects-${width}-${Date.now()}@example.test`);
    await page.getByLabel('Mot de passe', { exact: true }).fill('Demonstration-fictive-2026!');
    await page.getByRole('button', { name: 'Créer mon compte', exact: true }).click();
    await page.getByRole('heading', { name: 'Mes projets' }).waitFor();
    await page.getByLabel('Titre du livre').fill('Livre fictif avec réponse perdue');
    await page.getByLabel('Fuseau horaire').fill('Europe/Paris');
    let original;
    await page.route('**/api/v1/projects', async route => {
      if (route.request().method() !== 'POST') return route.continue();
      original = route.request().postDataJSON();
      const response = await route.fetch();
      assert.equal(response.status(), 200);
      await route.abort(); // Commit succeeded; only the browser response is lost.
    });
    await page.getByRole('button', { name: 'Créer mon projet', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Création non confirmée' }).waitFor();
    await page.unroute('**/api/v1/projects');
    await page.reload();
    await page.getByRole('button', { name: 'Reprendre la création' }).waitFor();
    assert.equal(await page.getByLabel('Titre du livre').inputValue(), original.title);
    const replay = page.waitForRequest(r => r.url().endsWith('/api/v1/projects') && r.method() === 'POST');
    await page.getByRole('button', { name: 'Reprendre la création' }).click();
    assert.deepEqual((await replay).postDataJSON(), original);
    await page.getByRole('status').filter({ hasText: 'Projet créé et enregistré.' }).waitFor();
    assert.equal(await page.getByRole('listitem').count(), 1);
    await page.getByLabel('Fuseau horaire').fill('Invalid/Zone');
    await page.getByRole('button', { name: 'Créer mon projet', exact: true }).click();
    await page.getByRole('status').filter({ hasText: 'Vérifiez le titre' }).waitFor();
    assert.equal(await page.getByLabel('Fuseau horaire').inputValue(), 'Invalid/Zone');
    await page.getByLabel('Fuseau horaire').fill('Europe/Paris');
    await page.getByRole('button', { name: 'Créer mon projet', exact: true }).click();
    await page.getByRole('listitem').filter({ hasText: 'Livre sans titre' }).waitFor();
    assert.equal(await page.getByRole('listitem').count(), 2);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.reload();
    await page.getByRole('listitem').filter({ hasText: 'Livre sans titre' }).waitFor();
    assert.equal(await page.getByRole('listitem').count(), 2);
    await page.getByRole('button', { name: 'Se déconnecter' }).click();
    await page.getByRole('status').filter({ hasText: 'Vous êtes déconnecté.' }).waitFor();
    assert.equal(await page.getByRole('listitem').count(), 0);
    assert.equal((await context.request.get(base + '/api/v1/projects')).status(), 401);
    await context.close();
    console.log(`Projets OK ${width}px : réponse perdue, reprise identique après rechargement, brouillon vide, validation, persistance, déconnexion`);
  }
} finally { await browser.close(); }
