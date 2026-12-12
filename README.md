# L’Atelier by Editheos

## État réel de cette première publication

Socle Next.js et page d’accueil en français. Dépendances initiales conservées depuis l’espace de travail. Cette publication n’est pas la livraison P1 : compte, Worker/D1, migrations, éditeur, sauvegarde durable et workflow éditorial restent à implémenter. Aucun déploiement public effectué.

## Démarrage local

Node.js 22 recommandé.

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

Les commandes `worker`, `db:migrate`, `test` et `test:e2e` sont des réservations du manifeste initial ; leurs configurations et suites ne sont pas encore livrées. Better Auth, Kysely et Zod sont installés mais pas encore intégrés.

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
