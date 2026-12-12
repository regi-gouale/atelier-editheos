# API privée des chapitres — 12 décembre 2026

Création idempotente d’un chapitre vide avec titre, objectif, idées et volume cible. Rang attribué dans la transaction ; révision livre comparée et incrémentée. Liste privée ordonnée et révision lues dans une seule requête autorisée. Brouillons incomplets et plus de trois idées conservés ; la validation du plan reste à réaliser. Métadonnées distinctes du texte et du quota, sans activité d’écriture induite.

Lecture et sauvegarde du texte branchées sur ManuscriptStore via Better Auth, Worker et relais Next.js. Identité issue de session uniquement ; identifiant chapitre lié à l’URL. Les droits sont revérifiés lors du rejeu. Aucun rôle éditorial global ajouté. Migration additive 0006, aucun changement des anciennes migrations.

## Vérifications exécutées

- `npm test` : 46 tests réussis, dont quatre nouveaux scénarios API Worker/D1 local et un scénario relais. Couverture : création vide et enrichie, rejeu concurrent et après redémarrage, collision de clé, révision périmée, course entre créations, rollback du chapitre/plan/reçu/livre, liste ordonnée, isolation et révocation, sauvegarde/relecture du texte après redémarrage, quota partagé sans troncature, origine étrangère, champs injectés, JSON invalide et limites techniques.
- `npm run typecheck` réussi.
- `TURBOPACK_GO=/tmp/atelier-toolchain/go/bin/go npm run build` réussi ; deux routes chapitres présentes dans la sortie Next.js, route Go conservée.
- `npm run db:migrate` : migration D1 locale 0006 appliquée avec succès.

Les premières tentatives ont rencontré les restrictions du bac à sable sur les ports locaux et le cache Go ; les relances autorisées ont passé les vérifications. Le chemin Go /tmp est spécifique à cet environnement.

## Limites

Données fictives, Worker/D1 local et relais testé avec doubles réseau ; aucun nouvel essai HTTP bout en bout via Next.js démarré, aucun parcours navigateur, appareil physique, base distante, déploiement ou dépense. Texte simple uniquement. Interface des chapitres, modification et validation du plan, ordre modifiable, candidature/instantané et workflow éditorial restent à construire. Les sauvegardes n’appliquent pas encore les neuf statuts : aucun état éditorial n’est exposé par cet incrément. P1 reste incomplet.
