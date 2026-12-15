# L’Atelier by Editheos

## État réel de cette première publication

Socle local Next.js/Go, Better Auth et Worker/D1 : projet, édition durable, plan réordonnable, candidature, revue éditoriale et progression connectée. Voir [le dossier de livraison P1](docs/p1-local-delivery.md) pour les commandes, critères et limites. Aucun déploiement public effectué ; intégrations fournisseurs et qualification de production non revendiquées.

## Démarrage local

Node.js 24 et Go >= 1.24 requis pour les commandes ci-dessous (Go sur PATH).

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

La commande `db:migrate` applique désormais la migration sur D1 local. `npm run worker` démarre le serveur local. `test:e2e` reste réservé ; utiliser les scripts navigateur documentés ci-dessous. Better Auth est intégré au Worker ; Zod valide les commandes.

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
l’idempotence transactionnelle des mutations. Le Worker HTTP est disponible ; le module manuscrit reste interne. Les dépendances ne changent pas dans cet incrément.

## Route Go et calculateur d’objectif

La page d’accueil appelle maintenant `POST /api/daily-goal`, route Go expérimentale
sans stockage. Installer **Go >= 1.24** sur PATH pour `npm run dev`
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

Lancer Worker et Next.js dans deux terminaux, puis ouvrir `/compte`. Le relais expose le compte et les routes de projet documentées ci-dessous. La configuration manquante produit une erreur contrôlée.

Test navigateur : `node scripts/test-account-browser.mjs` (Chromium installé ; `TEST_BASE_URL` configurable). Voir [preuves et limites](docs/account-web-validation.md). L’interface projet et l’éditeur connecté sont les prochaines étapes.

## Création du projet depuis session

Après `npm run db:migrate`, `POST /api/v1/projects` accepte
`{ "mutationId": "UUID", "title": "Livre fictif", "timeZone": "Europe/Paris" }`.
La session et l'origine sont obligatoires. L'identité et le quota ne sont jamais
acceptés dans le JSON. Un titre vide conserve un brouillon incomplet.
`GET /api/v1/projects/{spaceId}` retourne le livre uniquement à son propriétaire.
Les deux routes passent par le relais Next.js ; la création répond 200, y compris
au rejeu, avec les mêmes identifiants et date serveur. Même clé et corps différent :
409. Autre propriétaire : 404. La mutation, l'espace et le livre sont atomiques.

`DEMO_MANUSCRIPT_QUOTA` dans l'environnement Worker permet de configurer le quota
par espace (2000 par défaut pour la démonstration). Ceci n'accorde aucune offre
commerciale ; nombre de projets par compte et droits commerciaux restent à définir
avant production. Aucun chapitre n'est créé implicitement. Le formulaire de projet,
les champs enrichis, la modification du titre et le workflow restent à réaliser.

### Création et liste web des projets

Depuis `/compte`, créez un brouillon (titre facultatif, fuseau IANA), puis retrouvez
les projets privés après rechargement. Une réponse perdue se reprend dans le même
onglet via « Reprendre la création », sans seconde création. Le profil enrichi et
l’éditeur ne sont pas encore reliés. Voir [preuves et limites](docs/project-web-validation.md).
Test navigateur : `node scripts/test-project-browser.mjs` avec Next.js et Worker locaux.

### Renommer le livre (API)

Après migration `0004_project_titles.sql`, `POST /api/v1/projects/{spaceId}/title`
accepte `{ mutationId, expectedRevision, title }` depuis une session propriétaire.
Lire `bookRevision` avec le GET privé avant une nouvelle intention. Conserver le même
corps et identifiant après une réponse perdue ; une réponse 412 impose une relecture
et une résolution explicite du conflit. Le titre vide reste un brouillon valide.
Le formulaire de renommage reste à connecter. Voir
[preuves et limites](docs/project-title-validation.md).

### Mon livre

Depuis `/compte`, ouvrir « Mon livre » sur un projet. Enregistrement explicite du
profil complet, champs facultatifs pour le brouillon, compteurs sujet/lecteur,
objectif personnel séparé du quota. En cas de conflit, comparer les versions et
choisir explicitement avant un nouvel enregistrement. La copie de reprise reste
limitée à l’onglet ; exporter le JSON avant fermeture si la sauvegarde serveur
n’est pas confirmée. Aucune soumission de candidature dans cet incrément.

Parcours local : `node scripts/test-profile-browser.mjs`, avec Chromium installé
et les serveurs Next.js et Worker démarrés selon les commandes ci-dessus.
Voir `docs/project-profile-ui-validation.md` pour les preuves et limites.

### Chapitres : API privée (incrément serveur)

Appliquer `npm run db:migrate` (ajoute `0006_chapter_creation.sql`).
`GET /api/v1/projects/{spaceId}/chapters` retourne un instantané autorisé du plan ordonné et `bookRevision`.
`POST` sur cette route crée un chapitre vide : `{ mutationId, expectedRevision, title, objective, ideas, targetWords }`.
`expectedRevision` vise le livre ; les brouillons incomplets restent admis (champs texte vides, idées `[]`, cible `null`).
La création ajoute un rang et incrémente le livre atomiquement sans activité d’écriture. Les 2–3 idées et champs requis à validation du plan ne sont pas imposés à ce brouillon.
`GET /api/v1/projects/{spaceId}/chapters/{chapterId}` lit le texte ; `POST` reçoit `{ mutationId, expectedRevision, content }`, avec révision du chapitre.
L’identité vient de la session ; `chapterId` dans le corps est refusé. Même intention rejouée = reçu initial ; conflit de corps 409, révision 412, quota manuscrit partagé 422 sans troncature.
Transport : 2 Mio UTF-8 ; texte : 500 000 caractères maximum ; aucune valeur n’est tronquée. Le client devra conserver/exporter les saisies rejetées.
Plan : titre 300 caractères, objectif 20 000, jusqu’à 100 idées de 20 000 caractères, cible nullable de 0 à 10 000 000 (limites techniques de brouillon, pas limites commerciales).
Aucun champ de plan ne consomme le quota manuscrit. Pas de modification/suppression/réordonnancement du plan ni de validation éditoriale exposés dans cet incrément.
Interface et reprise navigateur des chapitres à poursuivre ; preuve serveur dans `docs/chapter-api-validation.md`.

### Modifier le plan d’un chapitre

Après `npm run db:migrate`, ouvrir Mes chapitres puis **Modifier le plan**. Le titre,
objectif, idées et volume cible sont modifiables sans toucher au texte. En cas de
conflit, comparer le plan serveur puis choisir sa version avant d’enregistrer.
Les réponses perdues se reprennent à l’identique, y compris après rechargement.
Voir `docs/chapter-plan-validation.md` pour les preuves et limites, notamment le
workflow éditorial qui reste à construire.

### Réordonnancement serveur

`POST /api/v1/projects/{spaceId}/chapters/order` accepte `{ mutationId, expectedRevision, chapterIds }` : liste complète des identifiants dans le nouvel ordre. La migration `0008_chapter_order.sql` applique les rangs et le reçu atomiquement, sans modifier texte ni activité. Rejouer exactement la même commande après une réponse perdue ; une nouvelle intention sur une révision périmée reçoit 412. Les commandes de déplacement dans l’interface restent à réaliser. Voir `docs/chapter-order-validation.md`.

### Correctifs de recette QA-01 / QA-02

La livraison de correction ajoute `0014_editorial_history.sql` après les migrations
Web 0001–0013. Ne pas utiliser la migration 0009 éditoriale du renfort.
La sauvegarde identique crée une nouvelle révision et remet le chapitre en cours
(sauf correction déjà demandée), avec nouvelle soumission et revue nécessaires.
L’historique affiche l’identifiant stable du compte, la date et la révision du texte,
y compris pour les changements de titre. Une métadonnée historique absente reste
explicitement non renseignée, sans reconstitution. Voir `docs/qa-corrections.md`.

## Candidat éditeur riche

Le lot IGG-121 est isolé sur `feat/igg121-rich-editor`, depuis `06d471e8`, sans publication. [Contrat, migration compatible, recette locale et retour arrière](docs/igg121-rich-editor.md). La recette indépendante et la validation de Regi restent nécessaires avant toute production.
