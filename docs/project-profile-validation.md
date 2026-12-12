# Profil projet serveur — 12 décembre 2026

POST /api/v1/projects/{id}/profile sauvegarde un profil complet sous session Better Auth et origine contrôlée. GET du projet restitue le profil unique, notamment le lecteur cible. Les champs couvrent sous-titre, genre/version/précision/ancien genre, sujet, résumé, lecteur, problème, transformation, message, ton, style, format, objectif en mots, pages souhaitées et date cible.

La commande contient mutationId, expectedRevision et profile (schéma strict). La migration 0005 conserve profil et reçu atomiquement ; la révision du livre est commune au titre et au profil. Rejeu identique : reçu original ; intention différente : 409 ; révision périmée : 412 ; propriétaire différent ou révoqué : 404. Aucun événement d’écriture, changement de texte ou augmentation de quota.

Brouillon incomplet et dépassements sujet/public conservés intégralement. Compteurs whitespace-v1 et repères 2000/1000 mots retournés, sans soumission de candidature dans cet incrément. Limites techniques : 100 000 caractères par champ long, 512 Kio UTF-8 par requête profil ; refus explicite, sans troncature. Le profil remplace un objet complet, aucune fusion implicite. Taxonomie non ratifiée : codes libres versionnés, sans classification automatique. Objectif nul/absent reste non défini.

## Vérifications exécutées

- npm test : 41 tests réussis, métier, relais et API Worker avec D1 local.
- Profil : isolation, révocation, rejouabilité concurrente puis après redémarrage, collision de clé, conflit titre/profil, 2001/1001 mots conservés, quota inchangé, absence d’activité, validation date/nombre/champs inconnus, origine, méthode, plafond de transport, rollback du profil/révision/reçu.
- npm run typecheck : réussi.
- npm run db:migrate : migration locale 0005 réussie.
- TURBOPACK_GO=/tmp/atelier-toolchain/go/bin/go npm run build : compilation Next.js/Go.

Les premières exécutions en bac à sable ont échoué sur ouverture du port local et écriture du cache Go. Relance locale autorisée par la revue automatique : tests et compilation réussis. Aucun contrôle de sécurité applicatif désactivé.

## Limites et suite

Incrément serveur et route Next.js uniquement : formulaire Mon livre, candidature/instantané, chapitres connectés et workflow restent à réaliser. Aucun nouveau parcours navigateur, appareil physique, base distante, déploiement, service payant ou envoi réel. Source sur branche dédiée, sans fusion main. Le profil suppose actuellement un livre par espace, comme la création existante.
