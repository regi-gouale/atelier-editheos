# IGG-111 — candidat UX à vérifier indépendamment

Base : `65fc77c6aa7d0155cc141d219feb91161750cae3` de `release/igg42-ux`.
Branche : `fix/igg111-author-ux`. Spécification : IGG-110, révision `83f5fe1a-f393-4c2f-a1e1-d78f254a07a8`.
Aucune fusion ni publication en production. L’acceptation fonctionnelle appartient à Nehemie ; publication seulement après validation préalable de Régi, après IGG-112.

## Comportements livrés

- Sauvegarde avant le texte, état explicite et zone de saisie ajustée à la hauteur visible. Navigation de rubrique et chapitre compacte, résumé confirmé près du manuscrit ; panneau de 240 px sur grand écran.
- Saisie possible pendant l’envoi. La commande en attente conserve son texte exact et son identifiant ; le brouillon plus récent reste distinct, y compris après recharge. Une ancienne confirmation ne confirme pas les frappes récentes.
- Menu : ouverture clavier, fermeture par Échap, Fermer ou fond, focus rendu au déclencheur.
- Création : une action dans chaque état vide, titre focalisé et validé, erreur service distincte, reprise de la même commande, ouverture de l’objet créé.
- Fiche du livre, Ouvrir et écrire, Voir la version enregistrée et Revenir à l’écriture. Comparaison dans un panneau distinct ; champ conservé monté.
- Deux étapes persistantes existantes, total et objectif issus de l’API ; aucun comptage du brouillon, aucun nouveau jalon ni règle métier.

## Environnement indépendant

Le rapport Paperclip IGG-111 porte la révision Git exacte et l’URL de test vérifiée. Le serveur local est à `http://127.0.0.1:3011/compte`, Worker local à `127.0.0.1:8787`. Ils utilisent une base D1 locale dédiée et des comptes fictifs, sans accès aux données de production. Une URL temporaire éventuelle dépend des processus de test ; elle n’est pas un hébergement durable.

Pour reconstruire sur une autre machine : Node 24, Go >=1.24 sur PATH, ports libres 3011 et 8787 ; cloner la branche et se placer à sa racine.

```sh
npm ci
node --input-type=module <<'JS'
import {randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';
const token=randomBytes(32).toString('hex');
writeFileSync('.env.local',`ATELIER_WORKER_URL=http://127.0.0.1:8787\nATELIER_PUBLIC_ORIGIN=http://127.0.0.1:3011\nATELIER_SERVICE_TOKEN=${token}\n`,{flag:'wx',mode:0o600});
writeFileSync('.dev.vars',`PUBLIC_ORIGIN=http://127.0.0.1:3011\nSERVICE_TOKEN=${token}\nBETTER_AUTH_SECRET=${randomBytes(32).toString('hex')}\n`,{flag:'wx',mode:0o600});
JS
npm run db:migrate
npm run build
npm run worker
# Autre terminal, même répertoire :
npm start -- --port 3011
```

La génération refuse d’écraser des variables existantes. Pour un lien HTTPS de test, aligner uniquement les deux origines locales sur ce lien, puis redémarrer les deux processus. Ne pas modifier les origines de production. Créer son propre compte fictif ; aucun droit éditeur à ajouter.

## Commandes de vérification

```sh
npm test
npm run typecheck
npx playwright install chromium
TEST_BASE_URL=http://127.0.0.1:3011 node scripts/test-author-ux.mjs
TEST_BASE_URL=http://127.0.0.1:3011 node scripts/test-usage-browser.mjs
TEST_BASE_URL=http://127.0.0.1:3011 node scripts/test-ux-resume.mjs
TEST_BASE_URL=http://127.0.0.1:3011 TEST_SCREENSHOTS_DIR=/tmp/igg111-review node scripts/test-usage-live.mjs
```

Les trois premiers scripts navigateur interceptent les API pour contrôler erreurs et délais ; ils exercent les composants réels. Le dernier utilise Better Auth, le relais, Worker et D1 réels, crée ses propres données fictives, sauvegarde 38+32 mots puis quatre mots supplémentaires, compare les chaînes et se reconnecte. `PLAYWRIGHT_BROWSERS_PATH` peut pointer vers une installation existante.

## Preuves et limites

Résultats au 15 décembre 2026 : 13 scénarios UX, 14 scénarios de régression et reprise à 320/390/1280 passent. Build et TypeScript passent. Parcours réel local puis via lien HTTPS de test réussi : 70 puis 74 mots, deux acquis et texte exact après reconnexion. À 320×740 : champ y=399, hauteur=325 ; à 390×844 : y=378, hauteur=450. Journal frais et captures dans le rapport IGG-111. Avant correction, les huit premiers scénarios UX échouaient. Les tests de reprise ont détecté un recouvrement des contrôles de conflit, corrigé ; le test de faible hauteur a détecté une dernière ligne non réajustée après réduction, corrigée.

Les mesures CSS et Chromium émulé ne sont ni des essais physiques avec clavier virtuel, ni des tests utilisateurs. Zoom natif 200/400 %, lecteur d’écran, robustesse globale et parcours d’un éditeur réellement affecté ne sont pas qualifiés. Les réponses éditoriales simulées de non-régression ne valent pas une affectation réelle.

Hors lot : F4–F5, F8, lien profond, reprise à sept jours, compteur G2. Aucun schéma, secret de production, quota, rôle, abonnement ou budget changé. Le plafond BQS et ses engagements sont préservés.

Retour arrière du candidat : abandonner la branche ; les changements n’ont pas été fusionnés. Le format local ajoute `pendingContent` facultatif pour la reprise des frappes pendant un envoi. En cas de retour à une ancienne interface après utilisation du candidat, terminer les demandes en attente et exporter les brouillons avant de changer de version : l’ancien validateur strict ne connaît pas ce champ. Aucune suppression de données locales ou serveur n’est prescrite.
