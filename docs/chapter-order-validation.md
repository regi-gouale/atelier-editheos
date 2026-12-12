# Réordonnancement serveur des chapitres — 12 décembre 2026

Incrément depuis 005d1895 : POST /api/v1/projects/{spaceId}/chapters/order, relayé par Next.js vers le Worker authentifié. Commande stricte : mutationId UUID, expectedRevision du livre, chapterIds (permutation complète, plafond technique 10 000). Migration 0008_chapter_order.sql.

La transaction vérifie le propriétaire avant tout rejeu, la clé/contenu, la révision commune puis la permutation exacte. Liste incomplète, doublon ou chapitre étranger : INVALID_ORDER (400), sans changement. Révision périmée : 412 ; clé réutilisée avec un autre contenu : 409. Les rangs passent par une plage négative dans la transaction pour respecter l’unicité immédiate, puis retrouvent les valeurs 1..n. Le reçu durable, les rangs et l’incrément du livre sont atomiques. Aucun texte, révision textuelle, objectif, quota ou événement d’écriture n’est modifié. Les reçus sont conservés sans purge.

## Vérifications

- `npm test` : 50 tests réussis, dont deux nouveaux scénarios composés.
- TypeScript et compilation Next.js/Go réussis ; route présente dans le build.
- Migration appliquée à D1 local.
- Tests Worker/Better Auth/D1 : accès anonyme, autre auteur, origine étrangère, injection, liste incomplète/dupliquée/étrangère, échange de rangs, rejeu concurrent et après redémarrage, collision de clé, révision périmée, révocation des droits avant rejeu, texte et activité conservés, rollback après panne injectée, concurrence entre création et réordonnancement.
- Les premiers tests en bac à sable ne pouvaient pas ouvrir localhost ; compilation Go refusée sur un cache en lecture seule. Exécutions locales hors bac à sable autorisées ensuite. Une première exécution a révélé un nom de table erroné dans le nouveau test, corrigé avant relance.

## Limites

Incrément API uniquement : pas encore de commandes de déplacement dans l’interface, ni de nouveau parcours navigateur. Validation du plan, candidature, workflow à neuf états, fils ancrés, affectations et calendrier connecté restent à réaliser. Le changement d’ordre ne constitue aucune validation éditoriale. Données fictives et D1 local uniquement ; aucun essai physique, service payant ou déploiement public.
