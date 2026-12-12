# Modification serveur du titre — 12 décembre 2026

POST /api/v1/projects/{spaceId}/title reçoit mutationId, expectedRevision et title.
La session vérifiée fixe l’auteur ; le relais Next.js exige l’origine exacte.
Le titre peut rester vide pour un brouillon ; limite technique existante de 300
caractères UTF-16, refus sans troncature. La mutation avance bookRevision, ce qui
permettra aux rendus de reconnaître leur obsolescence. Elle conserve identifiants,
chapitres et activité d’écriture. Le reçu original reste stable après d’autres éditions.

La migration 0004 ajoute un journal de commandes/reçus et deux triggers D1.
Droits, détection de rejeu, révision, changement de titre et reçu sont transactionnels.
Même mutation/corps différent : 409 ; révision périmée : 412 ; inaccessible : 404.
Les droits sont revérifiés pour un rejeu, puis à la lecture du reçu. Aucun nettoyage
automatique du journal. Contrat POST de commande utilisé par le socle actuel ;
l’architecture proposait PATCH /books/{id}/project, qui reste à harmoniser lors
de l’extension au profil complet.

## Vérifications

38 tests Vitest réussis sur Worker/D1 local. Trois tests ajoutés couvrent :
- Session obligatoire, isolation, origine, champs injectés et validation.
- Rejeux concurrents : un seul incrément ; deux intentions concurrentes : un succès
  et un conflit ; reçu initial inchangé après une édition suivante et un redémarrage.
- Révocation avant rejeu, texte et révision chapitre inchangés, aucune activité ajoutée.
- Échec de stockage : rollback du titre, de la révision et du reçu ; titre vide accepté.
- Relais : méthode POST et origine stricte.

TypeScript, compilation Next.js/Go et migration D1 locale vérifiés séparément.
Commandes : npm test ; npm run typecheck ; npm run db:migrate ;
TURBOPACK_GO=/chemin/go/bin/go npm run build.
Les tests requièrent des sockets locales. La première tentative sandbox a produit
EPERM (14 tests passés, 24 ignorés) ; les 38 passent avec sockets autorisées.
La première compilation sandbox a échoué sur un cache en lecture seule.

## Limites

Incrément serveur et relais seulement : aucun bouton de renommage livré ici,
aucun nouveau parcours navigateur exécuté. Le profil enrichi et le lecteur cible
unique restent à construire, puis les chapitres connectés et le workflow.
Aucun moteur PDF ou invalidation de fichier rendu n’existe encore ; seule la révision
commune avance. La table actuelle suppose un livre par espace créé par le service.
Aucun test D1 distant, essai physique, déploiement public ou dépense.
