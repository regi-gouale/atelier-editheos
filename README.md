# L’Atelier by Editheos

L’Atelier est un espace d’écriture pour structurer un projet de livre, organiser
ses chapitres et suivre sa progression. Cette version est une démonstration
locale : utilisez uniquement des comptes et des projets fictifs.

## Ce que contient le projet

- Une application web Next.js avec espace de compte et espace éditeur.
- Des projets d’écriture avec profil, objectif, plan et chapitres.
- L’édition du manuscrit, la progression et un calendrier d’objectifs.
- Un dossier de candidature et un workflow de revue éditoriale pour les projets
  auxquels un éditeur est affecté.
- Une API Go expérimentale pour le calcul de l’objectif quotidien.
- Un Worker Cloudflare avec Better Auth et une base D1 locale.

Les mutations importantes sont persistées avec contrôle des droits, gestion des
conflits de révision et rejeu idempotent. Les détails d’implémentation et les
preuves de recette sont conservés dans [`docs/`](docs/).

## Prérequis

- Node.js 24
- Go 1.24 ou supérieur, disponible dans le `PATH`
- npm

## Démarrer en local

Installer les dépendances et créer les fichiers de configuration privés :

```sh
npm ci
cp .dev.vars.example .dev.vars
cp .env.example .env.local
```

Dans `.dev.vars`, définissez deux secrets distincts d’au moins 32 caractères :
`BETTER_AUTH_SECRET` et `SERVICE_TOKEN`. Dans `.env.local`, configurez
`ATELIER_SERVICE_TOKEN` avec la même valeur que `SERVICE_TOKEN`.

Les origines publiques doivent correspondre dans les deux fichiers. Par exemple,
utilisez `http://localhost:3000` pour `PUBLIC_ORIGIN` et
`ATELIER_PUBLIC_ORIGIN`. Laissez `ATELIER_WORKER_URL` à
`http://127.0.0.1:8787` pour le Worker local. Ne commitez jamais `.dev.vars` ni
`.env.local`, et ne rendez pas les secrets accessibles au navigateur.

Appliquer les migrations D1 locales :

```sh
npm run db:migrate
```

Démarrer les deux serveurs dans deux terminaux :

```sh
npm run worker
```

```sh
npm run dev
```

Ouvrir ensuite <http://localhost:3000>. Créez uniquement des comptes, projets et
textes fictifs. Pour un parcours local complet et l’affectation d’un éditeur,
suivez le [dossier de livraison P1](docs/p1-local-delivery.md).

## Commandes utiles

| Commande | Description |
| --- | --- |
| `npm run dev` | Démarre l’application Next.js en développement. |
| `npm run worker` | Démarre le Worker Cloudflare local sur le port 8787. |
| `npm run db:migrate` | Applique les migrations à la base D1 locale. |
| `npm test` | Exécute les tests Vitest, dont les tests du moteur D1 local. |
| `npm run typecheck` | Vérifie les types TypeScript. |
| `npm run build` | Compile l’application Next.js et la route Go. |
| `npm start` | Démarre le build de production local. |

Les scripts de recette navigateur nécessitent Chromium ainsi que les serveurs
locaux lorsqu’ils testent l’application. Les commandes et prérequis sont décrits
dans les rapports de validation concernés.

## Documentation

- [Dossier de livraison et périmètre P1](docs/p1-local-delivery.md)
- [Résultats et limites de la recette P1](docs/p1-validation.md)
- [Corrections de recette](docs/qa-corrections.md)
- [Validations des API et parcours](docs/)

## Limites de la démonstration

Aucun déploiement public ni environnement de production n’est configuré ou
qualifié. Stripe et le stockage privé sont préparés, mais aucun paiement,
stockage externe, envoi de message ou service fournisseur réel n’est activé.
Les règles commerciales et de conservation doivent être définies avant tout
usage réel. La compilation et les tests locaux ne constituent pas une
certification de sécurité ou de production.
