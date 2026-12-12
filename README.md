# L’Atelier by Editheos

## État réel de cette première publication

Socle Next.js et page d’accueil en français. Dépendances mises à jour vers les versions stables publiées sur npm, avec versions exactes et verrouillage reproductible. Cette publication n’est pas la livraison P1 : un module de sauvegarde et sa migration D1 sont maintenant testés localement, mais compte, API Worker, éditeur connecté et workflow éditorial restent à implémenter. Aucun déploiement public effectué.

## Démarrage local

Node.js 24 et Go >= 1.24 requis pour les commandes ci-dessous (Go sur PATH ou TURBOPACK_GO).

```sh
npm ci
npm run dev
```

Ouvrir http://127.0.0.1:3000.

```sh
npm run build
npm run typecheck
npm start
```

La commande `db:migrate` applique désormais la migration sur D1 local. Les commandes `worker` et `test:e2e` restent des réservations : aucun Worker HTTP métier ni configuration Playwright générale livré. Better Auth et Kysely restent à intégrer ; Zod valide les commandes internes de sauvegarde.

## Suite du développement autorisé

- Compte et autorisations serveur ; isolation entre auteurs.
- Projet, lecteur cible, chapitres, édition et sauvegarde persistante D1.
- Concurrence optimiste, rejeu idempotent, quotas sans perte de texte.
- Progression et objectif quotidien ; activité auteur distincte du volume.
- Candidature, neuf statuts, historique et commentaires ancrés.
- Tests métier/API et parcours navigateur bureau et mobile.

Les références de conception restent dans les documents Paperclip de la tâche IGG-36 et des tâches liées. Aucun secret ni donnée client ne doit être ajouté au dépôt. Aucune dépense, intégration payante ou opération réelle de paiement/envoi n’est activée.

## Vérification de cette publication

Le 12 décembre 2026, sous Node.js 24.22.3 : `npm run build` et `npm run typecheck` réussis. Serveur de production démarré localement ; réponse HTTP de la page et langue française vérifiées. Aucun test métier/API ni parcours navigateur mobile exécuté à ce stade. Aucun essai physique.

## Maintenance des dépendances

Mise à jour vérifiée le 12 décembre 2026 : toutes les dépendances directes correspondent au tag stable `latest` du registre npm (`npm outdated --json` retourne `{}`). Les préversions ne sont pas sélectionnées. Next.js 16.5.1, React 19.3.1, Better Auth 1.7.30 et TypeScript 7.0.2 sont notamment installés.

`npm audit --json` ne signale aucune vulnérabilité connue, dépendances de développement incluses. Ce résultat est ponctuel et ne garantit pas l’absence de failles inconnues. La compilation de production et le contrôle TypeScript passent avec les nouvelles versions. Les fonctionnalités P1 non implémentées ne sont pas couvertes par ces contrôles.

Pour chaque nouvelle dépendance ou mise à jour, consulter la version stable sur npm, vérifier les contraintes de compatibilité, enregistrer une version exacte et committer `package-lock.json`. Réinstaller avec `npm ci`, puis exécuter `npm audit`, `npm outdated`, `npm run build` et `npm run typecheck`, ainsi que les tests métier disponibles. Ne pas utiliser `--force` ou `--legacy-peer-deps` pour masquer un conflit.

## Premier moteur métier — progression

`src/domain/progress.ts` contient les fonctions pures de qualification de l’activité,
projection des événements conservés, série sur calendrier, objectif quotidien et
vérification du quota manuscrit. `npm test` inclut six tests métier, dont le corpus E10
v0.8 complet. Voir [le rapport et ses limites](docs/progress-validation.md).

Le calcul quotidien dispose désormais d’une route Go équivalente testée en parité.
Les autres fonctions ne sont pas raccordées à une API, à Better Auth ou à D1.
La projection déduplique des événements déjà confirmés ; elle ne remplace pas
l’idempotence transactionnelle des mutations. Le Worker HTTP reste à construire ; la migration de stockage est disponible ci-dessous. Les dépendances ne changent pas dans cet incrément.

## Route Go et calculateur d’objectif

La page d’accueil appelle maintenant `POST /api/daily-goal`, route Go expérimentale
sans stockage. Installer **Go >= 1.24** sur PATH (ou `TURBOPACK_GO`) pour `npm run dev`
et `npm run build`. Version vérifiée : Go 1.27.5. Turbopack est requis et utilisé par
défaut ; `npm start` exécute le binaire compilé sans compilateur Go.

Voir [les commandes, preuves et limites](docs/go-routes-validation.md), notamment
les tests HTTP en développement/production et navigateur. Le nombre de jours
programmés est saisi manuellement, hors repos ; le calendrier serveur reste à
raccorder. La compatibilité d’un adaptateur Vercel n’est pas encore validée.

## Sauvegarde transactionnelle D1 — incrément interne

`src/server/manuscript.ts` et `migrations/0001_manuscript.sql` fournissent une
sauvegarde de texte simple avec révisions, reçu idempotent, contrôle du propriétaire,
quota par espace, journal d’activité et boîte de sortie dans une transaction.
Aucun endpoint n’expose encore ce module ; l’identité devra venir de Better Auth.

```sh
npm run db:migrate  # D1 local uniquement
npm test           # 6 tests métier + 10 tests sur le moteur D1 local
```

Les tests créent des données fictives et une base temporaire, puis vérifient aussi
un arrêt/redémarrage du moteur. Une socket locale doit être autorisée.
`wrangler.jsonc` utilise un identifiant fictif : aucune base distante créée.
Voir [la portée exacte et les scénarios](docs/manuscript-validation.md).

### Compte et Worker local

Copier `.dev.vars.example` vers `.dev.vars`, générer deux secrets distincts de 32 caractères minimum (`BETTER_AUTH_SECRET` et `SERVICE_TOKEN`), puis lancer `npm run db:migrate` et `npm run worker`. Ces variables restent exclusivement côté serveur ; ne jamais préfixer les secrets par `NEXT_PUBLIC_`. Origine publique locale prévue : `http://localhost:3000`.

`node scripts/test-auth-http.mjs` éprouve le Worker à `127.0.0.1:8787` avec des comptes fictifs. L’interface Next.js est raccordée via le relais de même origine décrit ci-dessous. Le Worker exige le secret de service et la session pour `/api/v1/me`, ainsi que l’origine configurée pour les mutations d’authentification. Aucun endpoint de sauvegarde manuscrit n’est exposé à ce stade. [Preuves et limites du compte](docs/auth-validation.md).

### Compte web et relais privé

Copier `.env.example` vers `.env.local`. Renseigner `ATELIER_WORKER_URL` (origine du Worker), `ATELIER_PUBLIC_ORIGIN` (exactement `PUBLIC_ORIGIN` du Worker) et `ATELIER_SERVICE_TOKEN` (exactement `SERVICE_TOKEN`, au moins 32 caractères). Ne jamais committer ces fichiers privés. Pour la configuration locale Worker existante, utiliser `http://localhost:3000` dans les deux origines publiques et ouvrir cette même adresse. `127.0.0.1` et `localhost` sont des origines distinctes.

Lancer Worker et Next.js dans deux terminaux, puis ouvrir `/compte`. Le relais n’expose que inscription, connexion, session, déconnexion et identité ; il n’accorde aucun droit de projet. La configuration manquante produit une erreur contrôlée.

Test navigateur : `node scripts/test-account-browser.mjs` (Chromium installé ; `TEST_BASE_URL` configurable). Voir [preuves et limites](docs/account-web-validation.md). La création de projet depuis la session et l’éditeur connecté sont les prochaines étapes.
