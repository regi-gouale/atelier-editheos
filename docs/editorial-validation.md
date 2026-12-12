# Recette exécutée — workflow éditorial F05–F08

12 décembre 2026, BQS Architecture. Sources issues de `be261aa5a46ad961d5ca6f947af2e180d60c1300`, branche `feat/igg41-editorial`. Référence métier v0.8. Données fictives exclusivement ; aucun déploiement public.

## Résultats finaux

| Vérification exécutée | Résultat |
|---|---|
| `npm test` | **65 tests réussis**, 6 fichiers ; 50 tests existants et 15 tests éditoriaux |
| Matrice fermée dans le test dédié | 162 combinaisons (2 rôles × 9 départs × 9 destinations), sans assimilation à 162 exigences distinctes |
| `npm run typecheck` / vérification TypeScript de `npm run build` | Réussis |
| `npm run build` | Réussi, Next.js 16.5.1 / React 19.3.1 ; Go 1.27.5 installé localement pour la route déjà présente dans le socle |
| `npm run db:migrate` | Neuf migrations appliquées à D1 local ; 0009 comprend 18 commandes |
| `TEST_BASE_URL=http://127.0.0.1:3041 node scripts/test-editorial-browser.mjs` | Auteur ET éditeur réussis à **320 / 390 / 1440 px**, sans débordement horizontal ni erreur JavaScript |
| Redémarrage D1 | État Prêt pour publication et validation à la bonne révision relus après arrêt/redémarrage du moteur dans Vitest |
| Rechargement navigateur | Validation persistée ; signalement après réponse perdue repris avec le même corps et identifiant, une seule trace |

Le journal final Vitest, le résultat navigateur JSON et six captures complètes sont joints dans l’archive de preuves. La capture éditeur 390 px a aussi été inspectée visuellement : colonnes, boutons et champs restent contenus, états distincts et historique accessibles. Le script utilise une sélection réelle à la souris pour créer l’ancre ; il ne remplace pas une recette tactile sur appareil physique.

## Couverture métier et serveur

- Transitions par rôle, absence de saut direct depuis Corrigé, nouvelle soumission avant décision ; texte vide refusé, motifs requis.
- Signalement auteur sans clôture ; clôture auteur injectée refusée 403 ; réponse auteur fait passer à Répondu ; réponse éditeur compte comme retour public sans modifier le manuscrit.
- Fils Ouvert/Répondu, ancre en attente et révision périmée bloquent **Validé et Prêt pour publication**.
- Nouveau fil et réouverture depuis les deux états validés, pour auteur et éditeur : validation obsolète et Correction demandée dans la même mutation.
- Modification du texte ou du titre de chapitre invalide la validation ; titre de livre inchangé textuellement ne l’invalide pas.
- Ancres avec emoji (offsets Unicode), passage déplacé/dupliqué/supprimé, citation et position conservées, réancrage explicite ; signalement historique lié à son ancienne révision.
- Auteur non affecté : 404, dashboard vide ; identité injectée refusée ; session nécessaire, réponses privées sans cache.
- Révocation entre lecture autorisée et commit refusée dans D1 ; droit retiré avant replay également refusé.
- Deux intentions concurrentes : un gagnant, un 412 ; validation préparée avant un nouveau fil : 412.
- Rejeu identique après réponse perdue et état avancé : reçu initial, aucun doublon. Même clé avec corps différent : 409.
- Échec injecté d’outbox : rollback du document, du reçu et de l’audit.

## Parcours navigateur réellement déroulé à chaque largeur

Comptes distincts et vrais cookies Better Auth ; refus éditeur avant affectation ; création de projet/chapitre et écriture via l’API du socle ; transitions auteur Écrit → Relecture → Analyse ; soumission bloquée en présence d’une copie locale non confirmée ; fil créé sur sélection ; correction demandée ; nouvelle sauvegarde de texte ; signalement auteur avec réponse HTTP volontairement perdue ; rechargement et reprise identique ; Corrigé → nouvelle soumission ; clôture éditeur ; validation refusée tant que l’ancre n’est pas examinée ; vérification d’ancre ; Validé → Prêt ; rechargement ; réouverture auteur et validation obsolète.

Le texte est modifié par l’API propriétaire existante dans ce parcours ; l’éditeur de texte de `/compte` n’a pas été entièrement recetté à nouveau. La page de revue ne propose aucune application automatique de reformulation. Le script vérifie que le bouton de clôture n’est pas proposé à l’auteur et que le signalement ne crée qu’une trace.

## Corrections et limites de preuve

Les premiers essais ont exposé : en-tête Content-Type absent du test HTTP (corrigé), compilateur Go absent de l’environnement (installé localement), sélection ancrée non capturée par l’événement initial (handlers explicites ajoutés), message de succès persistant entre deux commandes (état en cours ajouté). Les essais clavier automatisés de sélection n’ont pas constitué une preuve concluante ; la recette finale utilise une sélection à la souris. La limitation de fréquence Better Auth a été respectée en espaçant les comptes fictifs, sans la désactiver.

D1 testé via workerd/Miniflare **local**, pas sur une base distante. Chromium sur ordinateur avec trois largeurs, pas Safari/Firefox ni iPhone/Android physiques, clavier tactile ou lecteur d’écran. Aucune qualification de charge, pagination des historiques ou accumulation massive de commentaires. L’outbox n’envoie rien. Les droits commerciaux, conservation et notes privées ne sont pas ratifiés ni mis en production par ce lot.

Les tests hérités gardent leur portée initiale ; seuls les tests éditoriaux appliquent toutes les migrations, y compris 0009. La régression globale après fusion avec les changements parallèles de Web et la recette indépendante Qualité restent à exécuter. Consulter `docs/editorial-integration.md` pour les routes, les choix de persistance, les limites et les fichiers à fusionner.
