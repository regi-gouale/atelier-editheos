# Correctifs QA-01 / QA-02 — 12 décembre 2026

Base : archive rapprochée SHA-256 `af745d9fe73818ee2a186c8cd2005ffbae4131ac7e1e861cc5aba32e62ecdb4b`, conservée sans modification. Le verdict indépendant initial portait sur l’ancienne archive 1ef69f8c. Cette livraison est une nouvelle cible de contre-recette, pas une clôture indépendante des anomalies.

## Comportement livré

- QA-01 : la règle de 0013 est conservée. Toute nouvelle révision, même à texte identique, annule soumission/validation et retourne à En cours, sauf Correction demandée déjà en cours. L’auteur peut refaire Écrit → À relire → Soumettre ; l’éditeur examine les ancres de la nouvelle révision, valide, puis passe à Prêt pour publication. Le rejeu du même reçu ne crée pas une nouvelle révision.
- QA-02 : chaque événement visible affiche l’identifiant stable complet du compte (et Vous pour le lecteur concerné), la date et la révision du texte. Deux comptes distincts restent distinguables, même avec le même nom. Aucun email, secret ou annuaire supplémentaire n’est exposé. Les libellés incluent titre modifié et nouvelle révision à texte identique.
- Migration additive 0014 : remplace trois triggers pour les futurs événements. Le titre capture la révision du texte courante ; la sauvegarde identique capture l’acteur. L’acteur provient uniquement d’une mutation en cours de commit (reçu encore NULL), évitant d’attribuer une maintenance directe à un ancien rédacteur.
- Aucun événement existant ni reçu n’est réécrit. Acteur, date ou révision absents restent explicitement non renseignés. Le titre ne modifie toujours pas le compteur du texte ; le libellé précise « Révision du texte ».
- Restitution serveur inchangée : auteur propriétaire ou éditeur affecté actif uniquement. L’identité rendue est celle déjà contenue dans le document autorisé ; aucun nouvel endpoint d’identité.

La comparaison de l’archive rapprochée confirme les sources applicatives de départ. Cette archive omettait `tests/` ; la nouvelle archive inclut explicitement les sept fichiers de tests réellement exécutés, les scripts navigateur, le verrou npm et un manifeste SHA-256. Aucun résultat de suite ne dépend d’un fichier gardé seulement dans le workspace.

## Migration et reproduction

Appliquer exclusivement les migrations Web 0001–0014 dans l’ordre (`npm run db:migrate`). Ne pas cumuler la 0009 éditoriale du renfort. Sur une base Web à 0013, seule 0014 est nouvelle. La migration ne supprime aucune table ni donnée. Les anciennes archives restent disponibles.

Commandes : `npm ci`, `npm test`, `npm run typecheck`, `npm run build` (Go >= 1.24 sur PATH), `npm run db:migrate`, puis `npm run worker` et `npm start` dans deux terminaux. Configurer les fichiers locaux depuis les exemples, avec la même origine localhost:3000 ; aucun secret dans l’archive.

Parcours : `PLAYWRIGHT_BROWSERS_PATH=<installation> node scripts/test-editorial-browser.mjs`, puis `node scripts/test-chapter-browser.mjs` avec la même variable. Les comptes sont fictifs `example.test` ; le script éditorial affecte localement un éditeur via Wrangler.

## Vérifications

La première exécution ciblée a produit 42 succès et une assertion incorrecte : elle cherchait l’état dans la liste des plans au lieu du tableau éditorial. Assertion corrigée, aucun contournement applicatif. La suite complète suivante passe : **68 tests, sept fichiers**. Elle couvre notamment droits/retrait d’affectation, revalidation après sauvegarde identique, état du tableau éditorial, auteur/date/révision de chaque événement, titre, rejeu, absence d’attribution inventée lors d’une maintenance, historique incomplet préservé à la réapplication de 0014 et au redémarrage du binding D1.

TypeScript et compilation Next.js/Go réussis. Migration 0014 appliquée avec succès sur la base de démonstration locale déjà à 0013. Les tests utilisent des bases D1 locales neuves ; la conservation d’une base existante est contrôlée dans le scénario de migration.

Trois parcours éditoriaux Chromium à 320/390/1280 px réussis : nouvelle sauvegarde identique après validation, resoumission, réexamen des ancres, nouvelle validation et Prêt pour publication ; historique comparé ligne par ligne à l’API (compte/date/révision) côté auteur et éditeur, titre inclus. Capture éditeur 390 px inspectée ; absence de débordement horizontal vérifiée aux trois largeurs. Les sélections Unicode du scénario sont programmatiques, sans preuve de sélection tactile physique.

Trois parcours manuscrit Chromium à 320/390/1280 px réussis : création, sauvegarde et modification du plan rejouées après réponse perdue/rechargement, conflits comparés, quota sans perte. Ces six parcours navigateur ne représentent pas six appareils physiques.

## Portée

Vérifications logicielles locales (Chromium, Worker/workerd/D1), aucune qualification physique, réseau radio ou service fournisseur. Aucun déploiement, service payant, notification réelle, paiement ou fusion sur main. Le nom de profil n’est pas un instantané historique : l’identité est volontairement l’identifiant stable du compte. Les métadonnées manquantes anciennes restent inconnues.

La contre-vérification indépendante appartient à BQS Qualité sur IGG-37.
