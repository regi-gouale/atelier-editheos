# Création privée de projet — 12 décembre 2026

Création depuis session Better Auth et lecture privée via Worker, routes Next.js dédiées.
Migration 0003 : reçu et création espace/livre dans une seule transaction par triggers.
UUID de ressources et date fixés serveur ; corps strict sans identité ni quota client.
Rejeu identique : même reçu ; intention différente : 409 ; propriétaire étranger : 404.
Titre vide autorisé pour brouillon. Fuseau IANA vérifié. Aucun chapitre ni offre attribué.

## Vérification exécutée

- 34 tests Vitest réussis, dont cinq nouveaux tests Worker/D1 local et un relais.
- Deux requêtes concurrentes identiques : un seul reçu et mêmes ressources.
- Reprise après fermeture/réouverture D1 ; isolation entre comptes ; révocation de propriété avant rejeu.
- Rejet origine étrangère, absence de session, identité/quota injectés, fuseau invalide et JSON invalide.
- Échec injecté à la création du livre : reçu et espace annulés ; nouvelle tentative réussie.
- Compilation Next.js avec Go 1.27.5 et TypeScript réussis.
- Migration locale appliquée via `npm run db:migrate`.

La première exécution en sandbox a échoué sur EPERM des sockets D1 ; 21 tests ignorés.
La compilation en sandbox a échoué sur un cache en lecture seule. Les exécutions autorisées
avec sockets/cache ont réussi. Un défaut du chargeur SQL des tests (casse des commandes)
a été corrigé avant les résultats ci-dessus.

Commandes : `npm test`, `TURBOPACK_GO=/chemin/go/bin/go npm run build`,
`npm run typecheck`, `npm run db:migrate`.

## Limites

Essais logiciels locaux sur Worker appelé via Request/Response et D1 local ; aucun essai
physique, D1 distant, navigateur ou requête HTTP à travers Next.js pour ce nouvel incrément.
Les tests de relais utilisent un transport doublé. Aucun déploiement ou service payant.
Limite corps 16 Kio après lecture : protection volumétrique en amont encore nécessaire.
Quota de démonstration par espace configurable ; nombre de projets et droits commerciaux
non ratifiés, à définir avant production. Pas de purge ni de notification.
Interface création, liste des projets, profil enrichi, titre modifiable, chapitres connectés,
workflow, candidature et interfaces des intégrations restent à réaliser. P1 reste en cours.
