> Mise à jour de recette : voir `docs/qa-corrections.md`. La cible courante ajoute 0014 après la base rapprochée 0013 ; les résultats ci-dessous restent ceux de leur exécution historique.

# Recette P1 local — 12 décembre 2026

## Périmètre et environnement

Next.js 16.5.1/React 19.3.1, Node 24.22.3, Go 1.27.5, Worker et D1 locaux. Origine de test `http://localhost:3000`. Uniquement comptes, livres et commentaires fictifs. Aucun service externe activé, paiement, SMS/email, déploiement ou appareil physique.

## Résultats métier/API

`npm test` : **61 tests réussis, sept fichiers**. Les nouveaux scénarios composés vérifient notamment :

- Dossier vide enregistré, refus de soumission incomplète, lecteur unique figé, modifications ultérieures sans effet sur la soumission, rejeu concurrent et après redémarrage, collision de clé, révocation avant rejeu.
- Limites exactes sujet/lecteur acceptées, dépassements 2 001/1 001 refusés à soumission sans perte du brouillon ; quota manuscrit inchangé.
- Confirmation du plan : nombre exact, champs complets, révision, somme des objectifs, rollback d’une panne injectée.
- Relais web : réordonnancement et dossier accessibles avec les seules méthodes autorisées ; service token réécrit, origines vérifiées.
- Matrice fermée des neuf états pour auteur/éditeur ; transitions non prévues refusées, Corrigé exige resoumission, motif et traitement obligatoires.
- Affectation active requise, aucune écriture du manuscrit par l’éditeur, signalement auteur sans clôture, ancre ancienne bloquante, clôture/examen par l’éditeur, réouverture après Prêt invalidant la validation, historique et signalement conservés.
- Décision concurrente rejouée une seule fois, un événement sortant, rollback état/reçu lorsque la file d’événements échoue ; changement du titre invalidant la validation ; persistance de l’historique après redémarrage.
- Progression issue des textes et événements durables, correction à volume constant, objectif personnel/quota distincts, cible quotidienne stable, cible moyenne restante, planning prospectif, zéro jour restant et estimation de pages.
- Interfaces d’intégration : faux transport Stripe (refus clé live, clé de rejeu) et double de stockage privé en mémoire (portée, collision). **Ce ne sont pas des tests fournisseurs Stripe/S3.**

Les tests antérieurs de droits, quotas, rollback, texte, ordre et activité E10 restent inclus. Les 61 tests ne sont pas 61 parcours physiques ni une certification de production.

## Compilation et dépendances

- TypeScript réussi.
- Build Next.js/Go réussi avec Go sur PATH et cache inscriptible ; nouvelles routes présentes dans le résultat.
- Migrations 0009–0012 appliquées à D1 local, sans migration distante.
- `npm outdated --json` : `{}` ; `npm audit --json` : zéro vulnérabilité connue au contrôle. Cela ne garantit pas l’absence de vulnérabilités inconnues.
- 19 contrôles HTTP de non-régression de la route Go réussis en build/start.

## Recette navigateur

Les quatre suites `test-dossier-browser.mjs`, `test-editorial-browser.mjs`, `test-profile-browser.mjs` et `test-chapter-browser.mjs` ont réussi aux trois largeurs **320/390/1280** : douze parcours complets. Les essais utilisent Chromium sans interface, jamais un appareil physique.

- Dossier/ordre : brouillon, réponse perdue après commit, rechargement et rejeu identique, refus de dossier incomplet, soumission complète, deux navigations sans nouvelle soumission, déplacement durable et confirmation de structure.
- Workflow/progression : deux sessions distinctes, affectation locale, états auteur/éditeur, commentaire ancré, réponse et signalement, clôture, validation, Prêt, retrait explicite, volume et planning connecté.
- Profil : dépassements conservés, reprise identique, conflits comparés, export, rechargement, objectif nul, genre proposé et précision, refus technique sans perte, déconnexion.
- Chapitres : création/texte/plan rejoués après rechargement, conflits comparés et quota sans perte.
- Après les derniers libellés français et l’actualisation automatique de la liste, build/TypeScript et parcours workflow/progression 320 px rejoués avec succès.
- Aucun débordement horizontal constaté par les assertions de ces parcours. Captures auteur/éditeur aux trois largeurs conservées séparément. Ceci n’est pas une certification générale d’accessibilité.

L’ancrage utilise `setSelectionRange` puis un événement clavier pour transmettre la sélection à React. Le scénario Shift+flèche est resté vide aussi sur un simple textarea HTML en lecture seule dans ce Chromium ; il ne constitue donc pas une preuve de sélection clavier ou tactile sur appareil réel. Les traitements serveur vérifient indépendamment que les offsets correspondent exactement au texte de la révision examinée.

## Corrections trouvées pendant la recette

1. Le relais antérieur ne reconnaissait pas `/chapters/order` malgré la route Worker : corrigé et testé.
2. Deux soumissions identiques concurrentes pouvaient produire 200/412 lors de la prélecture : relecture du reçu avant conflit, test maintenant 200/200.
3. Identification des champs après rechargement : labels explicites ajoutés.
4. Sélection : conservation d’une plage non vide et texte examiné non contrôlé, remount uniquement à changement de version ; limite du scénario clavier isolée ci-dessus.
5. Tableau éditeur : actualisation de la liste après décision afin de ne pas conserver un libellé ancien à côté du statut courant.
6. Compilation initialement refusée faute de Go sur PATH : compilateur local réutilisé, sans téléchargement ni installation. TURBOPACK_GO seul n’a pas suffi dans cette session.

## Limites de livraison

Le [dossier P1](p1-local-delivery.md) liste les préparations Stripe/S3/Vercel et les fonctions ultérieures. Aucun paiement test externe, adaptateur S3 réel, déploiement Vercel/Go, PDF fidèle, notification réelle ou recette physique n’est déclaré réalisé. Pas d’aperçu public ; sources, commandes locales et captures fictives fournies. La dernière ouverture de session est affichée séparément de la dernière écriture.

## Rapprochement F05–F08 : nouvelle recette

Le modèle Web est retenu après comparaison avec le renfort de41da1 ; justification et écarts dans [le rapport de rapprochement](/IGG/issues/IGG-36#document-editorial-reconciliation). L’ancienne affirmation d’affectation non confirmée est corrigée dans le dossier de livraison.

- **67 tests réussis, sept fichiers** sur la version rapprochée. Les 61 tests précédents restent inclus et six tests ont été ajoutés ; ce total ne cumule pas les 65 tests annoncés par le renfort.
- Cas ajoutés : ancres Unicode avec compatibilité UTF-16, passage supprimé/déplacé et réancrage exact, traitement auteur courant par fil, réponse éditeur sans passage à Répondu, nouveaux fils/réouvertures après les deux états validés pour les deux rôles, révocation après lecture autorisée avant transaction, absence de reçu/outbox en cas de refus, titre invalidant l’examen des ancres, nouvelle révision à texte identique, rejeu original et historique après redémarrage, nouvelle discussion bloquant une validation fondée sur une ancienne version.
- TypeScript et compilation Next.js/Go réussis ; migration additive 0013 appliquée avec succès à D1 local. Les migrations du renfort ne sont pas appliquées.
- Chromium auteur/éditeur aux largeurs 320/390/1280 : workflow et progression, saisie locale bloquant la soumission, sauvegarde puis nouvelle soumission, sélection d’emoji convertie en points de code, signalement distinct de clôture, validation et Prêt, réponse de validation réellement interrompue après exécution puis rejeu, persistance après rechargement, absence de débordement horizontal.
- Les scénarios d’ancres déplacées/supprimées et de révocation concurrente sont des tests métier/D1, pas des essais physiques. Les scénarios navigateur concernent Chromium automatisé local ; aucun appareil physique.

Deux premières tentatives de test ont été corrigées : un sélecteur getByLabel exact cessait de retrouver le textarea après chargement (remplacé par son rôle accessible), et une assertion attendait une majuscule absente du libellé français. Ces échecs de tests ne sont pas présentés comme des succès. Les résultats ci-dessus sont ceux des relances réussies.

Les douze parcours navigateur antérieurs restent des preuves de la livraison précédente ; ils ne sont pas présentés comme réexécutés dans leur ensemble. La présente recette rejoue les trois parcours auteur/éditeur touchés. Les autres intégrations et limites de production du rapport restent inchangées.
