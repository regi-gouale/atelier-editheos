# IGG-122 — résumé des acquis pendant une actualisation

Base publiée : `06d471e8af0f40a7cb8db1887102c5970d453827`.
Candidat local : branche `fix/igg122-progress-sync`. Aucun push ni déploiement.

## Diagnostic et portée

Le parcours réel de production avec un nouveau compte fictif passe lorsque l'assertion attend la réponse : aucune incohérence persistante reproduite. Le test contrôlé sur l'interface publiée, avec API simulées et réponse du résumé retardée, reproduit en revanche l'ancien « À venir » après que Planning a affiché l'acquis. Cette reproduction démontre la fenêtre d'affichage ; elle n'établit pas à elle seule la chronologie réseau des captures originales.

`WritingProgress` recharge déjà après une action éditoriale et quand Écrire redevient actif. L'ancien `data` restait affiché pendant `loading`, et le message de chargement n'était rendu que sans données précédentes. Le correctif affiche ce message à chaque lecture et réserve les étapes à l'état `ready`. En cas d'échec, l'alerte et la reprise existantes restent disponibles. Les mots précédemment confirmés restent affichés. Ni état métier, stockage des brouillons, API ni dépendance ne changent.

## Vérification

`test-progress-sync.mjs` exerce les composants réels avec API simulées : ancien résumé chargé, brouillons distincts A/B, passage Écrit, réponse de résumé retenue, Planning acquis, retour Écrire et nouvelle lecture retenue. Il exige l'absence de faux À venir pendant l'attente, le chargement explicite et les mots confirmés. Après libération : deux acquis. Après 503 : alerte, pas d'étape périmée, reprise manuelle. Recharge des deux onglets : textes exacts. Largeurs 320/390/1348.

Le test échoue sur la base locale et sur l'interface publiée à l'assertion « À venir non visible », puis passe sur le candidat. Le script réel existant ajoute une assertion avant toute nouvelle saisie/sauvegarde au retour Écrire et une assertion après reconnexion. Sa copie utilisée en production avait un préfixe de compte IGG122 ; les autres scénarios sont identiques. Les comptes de recette sont fictifs.

## Relecture

Le bundle livré est complet et peut être cloné sans prérequis :

```sh
git clone igg122-progress-sync.bundle atelier
cd atelier
git switch fix/igg122-progress-sync
npm ci
```

Suivre `docs/igg111-review.md` pour générer les secrets exclusivement locaux et initialiser D1. Lors de cette recette, ports 3022 (Next) et 8792 (Worker), avec `.env.local` et `.dev.vars` alignés ; aucune variable privée n'est livrée. Node 24, Go >=1.24, Chromium Playwright.

```sh
npm test
npm run build
npm run typecheck
# Next et Worker locaux démarrés :
TEST_BASE_URL=http://127.0.0.1:3022 node scripts/test-progress-sync.mjs
TEST_BASE_URL=http://127.0.0.1:3022 node scripts/test-usage-live.mjs
TEST_BASE_URL=http://127.0.0.1:3022 node scripts/test-tab-drafts-live.mjs
TEST_BASE_URL=http://127.0.0.1:3022 node scripts/test-author-ux.mjs
TEST_BASE_URL=http://127.0.0.1:3022 node scripts/test-usage-browser.mjs
TEST_BASE_URL=http://127.0.0.1:3022 node scripts/test-ux-resume.mjs
```

Pour revoir le rouge, conserver le script ajouté et restaurer uniquement `app/compte/writing-progress.tsx` depuis la base dans une copie de travail, puis relancer le serveur et le test. Ne pas publier cette copie.

Le sélecteur de `progress-unavailable` dans la suite existante est désormais limité au panneau « Votre livre avance » : deux messages correspondants, dont un caché, rendaient le sélecteur global ambigu. L'échec initial et le rejeu sont conservés dans les preuves.

## Limites et transmission

Tests automatisés Chromium, mobiles émulés ; aucun test physique ni utilisateur. La réserve d'export avant fermeture et la densité mobile restent hors périmètre. Aucun changement de données réelles, droits, abonnement ou budget. Aucun push, fusion ou publication. Nehemie organise le contrôle indépendant et présente une éventuelle publication à Régi ; aucun verdict indépendant n'est émis ici et aucune mission parallèle n'est créée.
