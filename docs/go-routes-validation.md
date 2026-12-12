# Première route Go — 12 décembre 2026

## Livraison

Next.js 16.5.1 installé ; `npm view next version` confirme 16.5.1 comme stable. La déclaration installée `config-shared.d.ts` expose `goRoutes`. Expérience activée dans `next.config.ts`, Turbopack par défaut pour dev/build. Go 1.27.5 linux/amd64 téléchargé depuis go.dev et archive contrôlée avec le SHA-256 publié : `174b28eaedab04ef98bf14ee72d24122d14f66fcde618c76028b61d9f88fff91`.

`POST /api/daily-goal` réalise le même calcul que `dailyGoal` TypeScript. Le formulaire de la page d’accueil appelle effectivement cette route. Aucun remplacement de Better Auth, Worker ou D1 ; ces intégrations restent à réaliser.

Entrées obligatoires : `target`, `currentWords`, `remainingScheduledDays`, entiers positifs ou nuls dans la plage sûre JavaScript. JSON invalide, champs inconnus, valeurs nulles, décimales, négatives, hors plage, document supplémentaire ou corps excessif donnent 400. Corps limité à 4096 octets. Résultat non mis en cache. GET donne 405 et OPTIONS 204.

Cette route publique est un calculateur sans stockage, sans identifiant de livre, sans session et sans accès à des données privées. Les valeurs sont déclaratives, jamais une preuve de volume, de droit, de quota ou d’activité. Elle ne modifie aucun calendrier. Les jours programmés sont saisis explicitement, hors repos dans le fuseau choisi par l’utilisateur. Le calendrier serveur, ses décisions historiques et le raccordement des préférences restent à construire ; la route ne revendique pas ce calcul calendaire. Les fonctions existantes de fuseau/repos et leur corpus restent inchangés.

## Vérifications réellement exécutées

- Node.js 24.22.3, Next.js 16.5.1, Go 1.27.5.
- `npm test` : six tests métier réussis, avec corpus E10 et fuseaux/repos.
- `npm run typecheck` et `npm run build` : réussis ; `/api/daily-goal` est une route dynamique dans le résultat de compilation.
- `node scripts/test-go-route.mjs` : 19 contrôles HTTP réussis via `next dev` puis 19 via `next start`. Sept cas comparés à la fonction TypeScript : arrondi, objectif atteint/dépassé, zéro jour, zéro objectif, limite numérique. Dix corps invalides, GET et OPTIONS.
- `next start` fonctionne sans Go sur PATH et sans `TURBOPACK_GO` ; il exécute le binaire compilé.
- Chromium sans interface, largeurs 320/390/1280 : appel réel POST Go et résultat 473 mots/jour, message zéro jour, échec réseau injecté avec saisies conservées, absence de débordement horizontal.

Tests logiciels locaux uniquement. Aucun essai physique, aucun test de persistance D1 ou de droits authentifiés. Aucune inscription, dépense ou mise en ligne publique.

## Reproduction

Installer Node.js 24 et Go >= 1.24 (version testée : 1.27.5). Placer `go` sur PATH ou définir `TURBOPACK_GO` avec son chemin absolu. Le cache Go doit être accessible en écriture (`GOCACHE` configurable). Aucune dépendance Go externe ni SDK Next Go utilisé, donc pas de module Go requis pour cette route selon la convention Next.js.

```sh
npm ci
npm test
npm run typecheck
npm run dev
# Dans un autre terminal :
node scripts/test-go-route.mjs
```

Puis arrêter dev et vérifier la production :

```sh
npm run build
npm start
# Dans un autre terminal :
node scripts/test-go-route.mjs
npx playwright install chromium
node scripts/test-go-browser.mjs
```

`TEST_BASE_URL` permet de viser un port différent. `PLAYWRIGHT_BROWSERS_PATH` permet un répertoire de navigateur local. Les scripts ne démarrent pas eux-mêmes le serveur. Go reste nécessaire à dev/build, pas à start. Ne pas utiliser Webpack.

## Compatibilité du déploiement prévu

[Next.js route.go](https://nextjs.org/docs/app/api-reference/file-conventions/route-go) documente une fonctionnalité expérimentale, non recommandée en production. L’auto-hébergement `next build` / `next start` est vérifié ici sur Linux amd64. La copie du build doit préserver les exécutables et leur architecture.

Un adaptateur doit prendre en charge `runtime: 'go'`, le binaire partagé et le routage `x-matched-path` sécurisé. Aucun adaptateur Vercel n’est configuré dans ce dépôt et aucun build d’adaptateur n’a été exécuté. La [documentation du runtime Go Vercel](https://vercel.com/docs/functions/runtimes/go) décrit le runtime Go général ; elle ne constitue pas une preuve de compatibilité de notre application Next avec un adaptateur précis. Cette validation reste obligatoire avant tout déploiement autorisé. Aucun export statique possible pour cette route.

La livraison couvre seulement ce calculateur. Le compte, les autorisations, Worker/D1, sauvegarde transactionnelle et workflow P1 restent en développement.
