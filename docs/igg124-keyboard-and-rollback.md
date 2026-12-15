# IGG-124 — clavier et préparation locale au retour arrière

Candidat issu de `02bfdae8afae6601ae65dde44ed48c37518cc1ea`, sur `feat/igg121-rich-editor`. Ancienne interface : `06d471e8af0f40a7cb8db1887102c5970d453827`. Aucun déploiement, fusion, abonnement, migration distante ou accès aux données réelles.

## Correction et reproduction

Dans `app/compte/rich-editor.tsx`, Entrée applique le lien uniquement depuis les champs du dialogue et hors composition. Les boutons Annuler/Retirer/Appliquer conservent leurs activations natives Entrée/Espace. Échap du panneau Plus est traité sur la barre commune, incluant le déclencheur, avec fermeture, `aria-expanded=false` et focus rendu à Plus. Aucune modification du schéma, de la persistance, des commandes de sélection ou de la composition visuelle : navigation horizontale bureau et espacement mobile de 4 px conservés.

`node scripts/test-rich-keyboard-live.mjs` utilise Chromium et de vraies API locales, crée un compte fictif et vérifie les exports JSON ainsi que le focus. Sur le composant original, 6 échecs parmi 31 cas : Annuler/Retirer avec Entrée en sélection simple et multibloc, Échap depuis Plus, et Entrée synthétique en composition. Les autres cas passent. Le dernier cas est un contrôle d’événement synthétique, pas un essai d’IME matériel. Après correction, les 31 cas passent sur la compilation finale exécutée localement avec `next start`. Les journaux du dossier livré donnent les résultats avant/après. Le premier cycle, avant ce contrôle additionnel, reproduit les 5 échecs Q01/Q02/Q05 sur 30 cas.

Pour Q01/Q02 : sélectionner un texte simple ou `Été 🌍 é\n\nDeuxième ligne.`, créer `https://example.test/avant`, rouvrir Lien, saisir `https://example.test/apres`, focaliser Annuler ou Retirer, appuyer sur Entrée. Attendu : Annuler conserve le JSON entier et rend le focus à Lien ; Retirer enlève uniquement les marques lien, conserve texte/blocs/gras et rend le focus au manuscrit. Appliquer et Entrée depuis un champ appliquent l’URL. Échap depuis chacun des cinq contrôles annule. Espace active les boutons ; dans un champ, il reste une saisie.

Pour Q05 : fenêtre 320×740, ouvrir Plus, focaliser Plus puis Échap. Refaire depuis Lien, Liste à puces et Alignement. Attendu : panneau masqué, aria-expanded false, focus Plus, export inchangé.

## Vérifications existantes

`npm test` : 75 tests / 8 fichiers. `npm run build`, puis `npm run typecheck`, `git diff --check`.
Parcours `test-rich-editor-live.mjs`, `test-tab-drafts-live.mjs`, `test-usage-live.mjs` sur API/Better Auth/D1 locales réelles ; `test-author-ux.mjs` sur réponses contrôlées (13 scénarios). Ils couvrent sauvegardes, exports, marques, historique de session, refus de conflits, réponses retardées, brouillons distincts, reprise hors ligne, volume confirmé et acquis. Fenêtres 320, 390 et 1440 px sans débordement horizontal.

## Répétition locale du retour arrière

Préparer les deux checkouts séparés, `npm ci` dans chacun. Suivre la configuration fictive de `docs/igg121-rich-editor.md` avec frontend `http://127.0.0.1:3024`, API `http://127.0.0.1:8794`. Secrets exclusivement locaux, identiques entre l’ancien et le nouveau frontend pour le service ; migration 0015 appliquée uniquement dans la base locale du nouveau candidat. Ne pas lancer deux frontends sur le même port.

1. Nouvelle API : `npx wrangler dev --ip 127.0.0.1 --port 8794 --local`. Frontend riche : `npm run dev -- --port 3024`.
2. `node scripts/test-rich-rollback-live.mjs seed` crée un chapitre fictif Unicode, lignes vides, gras et lien ; conserve snapshot, reçu et session fictive dans `../evidence/rollback`.
3. Arrêter le frontend riche. Démarrer l’ancien frontend au même port et avec la même origine/API. Depuis le checkout riche : `node scripts/test-rich-rollback-live.mjs old`.
4. Ce test prouve la lecture textuelle exacte dans l’ancien textarea, le rejeu sans nouvelle révision du reçu confirmé, le refus HTTP 409 avec message visible, le brouillon local exportable, l’absence de changement du document/révision/progrès et l’enregistrement d’un chapitre non enrichi.
5. Arrêter l’API avant la sauvegarde. `python3 scripts/test-local-backup.py .wrangler/state ../evidence/backup` exige une destination nouvelle. Il sauvegarde la base SQLite locale D1 avec l’API de sauvegarde SQLite puis restaure deux copies distinctes. Comparaison exacte des lignes de toutes les tables et du schéma, intégrité, clés étrangères et déclencheur actif de refus d’écrasement. Aucun remplacement de la base source.
6. Relancer la nouvelle API : `npx wrangler dev --ip 127.0.0.1 --port 8794 --local --persist-to ../evidence/backup/restored-2`. Garder l’ancien frontend. `node scripts/test-rich-rollback-live.mjs restored` répète lecture/refus/export et écriture simple après restauration.

Répétition effectuée sur 29 tables : notamment 7 auteurs fictifs, 7 livres, 9 chapitres, 14 révisions/mutations/événements, planning, profil, revue éditoriale et files d’événements. Les deux restaurations sont identiques au snapshot ; la seconde est utilisée par l’API réelle locale. Le contrôle SQL refuse une insertion d’ancien client avec `RICH_DOCUMENT_REQUIRED`. Le test navigateur constate HTTP 409 et le message visible « Enregistrement refusé ou version périmée… » ; il ne prétend pas que l’ancienne interface explique spécifiquement le format riche.

## Perte temporaire de capacité et limites

Pendant un retour au seul ancien frontend, le texte confirmé est lisible, mais la mise en forme n’est pas affichée ni éditable ; l’ancien écran ne fournit pas l’export JSON riche. Sur un chapitre enrichi, **aucune nouvelle sauvegarde de texte par l’ancien client n’est possible**, même après comparaison : la garde refuse l’écrasement. On peut saisir/copier/exporter du texte localement ; cela ne confirme ni mots ni progrès. Les chapitres sans document riche restent enregistrables. Le rejeu d’une commande déjà confirmée est conservé.

Avant tout retour, exporter le texte ET le JSON de chaque brouillon de chaque onglet depuis l’interface riche et vérifier les copies. L’ancien parseur de récupération strict ne comprend pas les champs de brouillon riches ; sa lecture du serveur ne prouve pas une reprise de ces brouillons. Une saisie ultérieure peut remplacer une copie locale : ne pas compter sur l’ancien écran pour préserver ou exporter sa structure. Ne pas fermer les onglets avant export. La sauvegarde D1 ne sauvegarde pas le stockage navigateur.

Le retour complet à l’édition des chapitres enrichis exige le rétablissement du frontend riche corrigé, ou une conversion explicitement décidée après export/vérification. Ne pas supprimer la migration, les colonnes ou les structures pour contourner le refus. Aucune conversion destructive n’a été préparée ni exécutée.

Cette répétition porte sur SQLite/Miniflare D1 local : elle ne valide pas les procédures de restauration Cloudflare distantes, les droits de production, les volumes réels, la durée de restauration ou une bascule avec écritures concurrentes. Aucune sauvegarde de production n’est revendiquée. Les données de session et bases fictives locales ne sont pas incluses dans l’archive de livraison ; les scripts permettent de les recréer.

Pas d’essais physiques iOS/Android, utilisateurs, lecteurs d’écran, dictée, IME matériel ou zoom natif. La nouvelle recette indépendante appartient à Samuel sur le commit exact transmis par Nehemie ; publication uniquement après accord de Regi.
