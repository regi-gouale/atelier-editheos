# Modification du plan — 12 décembre 2026

Incrément depuis 89f7fecd65017a547552af9f59ed8ebe93bec53f : modification du titre, objectif, idées et volume cible d’un chapitre, depuis « Modifier le plan ». Brouillons incomplets autorisés. Route privée POST /api/v1/projects/{spaceId}/chapters/{chapterId}/plan et migration 0007_chapter_plan_updates.sql.

La mutation, son reçu et la modification sont atomiques. L’identité provient de Better Auth ; les droits sont revérifiés dans la transaction avant tout rejeu. expectedRevision vise la révision du livre ; une modification concurrente du livre, du plan ou du texte invalide une demande ancienne. Le texte, sa révision, le quota et les événements d’écriture restent inchangés par cette commande de plan. Chaque intention conserve son contenu et sa date serveur dans chapter_plan_mutations ; aucune purge automatique.

Le navigateur conserve la demande dans sessionStorage par auteur/projet/chapitre avant l’envoi. Une réponse incertaine impose le même rejeu. Après refus explicite, la saisie demeure disponible ; comparaison et choix explicite de la version avant réenregistrement. La copie de l’onglet ne remplace pas une sauvegarde serveur.

## Vérifications exécutées

- npm test : 48 tests réussis. Nouveaux scénarios API Worker avec Better Auth et D1 local : accès non authentifié/autre auteur/origine étrangère, injection, rejeu concurrent et après redémarrage, même clé avec contenu différent, révision périmée, conservation du texte et de l’activité, rollback après panne injectée, concurrence entre plans, révocation des droits avant rejeu.
- npm run typecheck : réussi.
- TURBOPACK_GO=/tmp/atelier-toolchain/go/bin/go npm run build : réussi ; nouvelle route présente.
- npm run db:migrate : migration 0007 appliquée à D1 local.
- PLAYWRIGHT_BROWSERS_PATH=/tmp/atelier-browsers node scripts/test-chapter-browser.mjs : Chromium 320/390/1280, via build/start et Worker local. Création et texte rejoués après rechargement, conflit de texte, quota sans perte ; modification du plan avec réponse perdue, rejeu identique après rechargement, conflit et comparaison, conservation du texte serveur, aucun débordement horizontal même avec une longue idée.

Le premier lancement des tests D1 a été refusé par le bac à sable pour l’écoute localhost (EPERM) ; la relance autorisée hors bac à sable a passé les 48 tests. Chemins Go/Chromium propres à cet environnement. Données fictives, D1 local et navigateur automatisé uniquement ; aucun essai physique, courriel réel, déploiement ou dépense. Dépendances inchangées depuis le dernier contrôle npm consigné ; aucun nouvel audit npm revendiqué.

## Limites et suite

P1 reste incomplet : réordonnancement/validation du plan, candidature et instantané, neuf statuts et historique éditorial, fils ancrés, affectations, estimation de pages et calendrier connecté. Aucun statut ni validation éditoriale n’existe encore. Lors de leur implémentation, un changement de titre de chapitre doit invalider la validation/réouvrir selon v0.8 dans la même transaction ; cette garde n’est pas encore livrée. L’édition reste du texte simple et le comptage whitespace-v1 provisoire. Aucun aperçu public disponible dans cette livraison.
