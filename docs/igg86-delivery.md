# IGG-86 — Lot stable préparé le 14 décembre 2026

## Base et périmètre

Base : `546b204fa854097fc271329ef26cdef05fca4ec9`, branche `release/igg42-ux`. Lecture Vercel : l’alias `atelier-editheos.vercel.app` pointe vers `dpl_211k4J8DH2D48JHQELbZ3Tqf7CSb`, READY, dont les métadonnées déclarent ce commit. Aucun déploiement effectué par cette livraison au moment de ce document.

U1–U4 : création suivante réconciliée après sauvegarde ; récupération explicite du plan après refus ; progression et dossier chargés à l’ouverture ; date manquante expliquée au champ ; planning réessayable après refus sans effacer les réglages. Les demandes dont la réponse est incertaine gardent leur identifiant.

U5–U10, première passe : Fiche du livre ouverte automatiquement, sujet/lecteur/objectif avant les détails repliés ; Écrire/Relire séparés sans démontage du brouillon ; revue actualisée à chaque entrée ; messages de création retirés lors du changement de contexte ; contraste des champs et espacement ; calendrier entièrement libellé en français.

Progression : volume serveur, objectif et pourcentage à une décimale. Deux étapes statiques, premier texte enregistré et premier chapitre déclaré écrit, sont calculées depuis les journaux persistants existants. Une seule date minimale par auteur/projet/type ; import/restauration, texte vide, répétition et réouverture ne créent pas un nouvel acquis. Aucun schéma de base, rôle, quota, secret ou dépendance modifié.

## Écarts à la conception à présenter à Nehemie

- G2 différé : les événements de rédaction sont fiables, mais le choix de séance et l’identifiant stable de période/configuration n’existent pas. Le compteur de séance et sa célébration ne sont pas activés.
- Les acquis utilisent les journaux transactionnels existants, pas une nouvelle table. Pas d’animation ni de réclamation de célébration ; pas de préférence de masquage nécessaire à cette première version statique.
- La navigation mobile conserve les onglets existants ; la barre de sauvegarde reste dans le flux. Sélecteur mobile unique, panneau latéral de progression, barre sticky, lien profond au chapitre et reprise après sept jours restent à faire. La direction visuelle est appliquée partiellement, pas une reproduction complète des maquettes.
- L’acceptation fonctionnelle et la décision sur ces écarts appartiennent à Nehemie. Aucun verdict indépendant de qualité ou de design n’est présumé.

## Vérification

- `npm test` : 7 fichiers, 69 tests passent, dont transactions D1 locales, droits, concurrence et historique. Nouveau scénario : premières étapes stables après rejeu, réouverture, effacement du texte, redémarrage de base ; import/restauration et Écrit sur texte vide exclus.
- `npm run typecheck` et `PATH=/tmp/go/bin:$PATH npm run build` passent (Go 1.27.5 disponible localement).
- `scripts/test-usage-browser.mjs` : onze scénarios passent sur l’interface avec API simulée contrôlant les révisions. U1–U4 ont échoué avant correction ; deux défauts de relecture repérés par revue statique ont aussi été reproduits puis corrigés.
- `scripts/test-ux-resume.mjs` : reprise de copie durable, renvoi exact après réponse perdue, conflit conservant le texte, création, réponses éditoriales et débordement passent à 320/390/1280.
- `scripts/test-usage-live.mjs` : build local + Worker/D1 locaux, sans simulation d’API. Compte et textes fictifs ; sauvegarder 38 mots puis créer et sauvegarder 31 mots sans recharge ; fiche/dossier cohérents ; 69/200 = 34,5 % ; date manquante puis planning confirmé ; passage Écrit ; deux étapes et volume retrouvés après recharge ; auteur sans affectation éditeur refusé. Captures 320/390/1440.
- Revue séparée du diff : deux défauts détectés et corrigés, puis corrections relues. Ce n’est pas une réponse de Noe ni la contre-recette coordonnée par Nehemie.

## Correspondance C01–C14

| Critère | Preuve / limite |
|---|---|
| C01 | Parcours intégré local et refus/récupération simulés passent. |
| C02 | 69/200 et dossier sans Actualiser passent en intégré local. |
| C03 | Validation au champ puis reprise passent ; refus 412 puis retry simulé passe. |
| C04 | Reprise locale existante et perte de réponse simulée passent ; hors ligne physique non testé. |
| C05 | D1 : renvoi exact sans nouveau texte/événement ; première étape unique. |
| C06–C08 | Pas de séance G2. Droits/concurrence et absence de jalon import/restore testés ; pas de célébration. |
| C09 | Écrit → En cours → Écrit reste une première étape ; refus du texte vide. |
| C10 | Lecture indisponible après sauvegarde : résumé ancien signalé puis retry, scénario simulé passant. |
| C11 | Captures et absence de débordement sur les largeurs testées ; parcours clavier exhaustif, zoom 200/400 % et lecteur d’écran non testés. |
| C12 | Aucun mouvement ajouté ; préférence et reprise sept jours différées. |
| C13 | Sauvegarde du sujet conserve sous-titre/résumé repliés dans le scénario navigateur. |
| C14 | Tests D1 de droits et refus local sans affectation ; parcours d’un éditeur réel affecté non rejoué. |

Ces preuves sont locales, pas une correction vérifiée en production, une étude utilisateur ou un essai sur téléphone physique.

## Publication et retour arrière

Publier le Worker existant `atelier-editheos-test` puis le frontend du projet Vercel existant, sans recréer de service ni migrer la base. Conserver intégralement les bindings, secrets et variables en place. Le frontend accepte l’absence du nouveau champ de progression pour une transition compatible ; aucun changement de contrat des mutations.

Avant publication : validation préalable de Regi selon les consignes actuelles de Salomon. Ensuite vérifier alias, commit/source publiée, API et parcours auteur réels sur l’URL existante ; ne pas assimiler READY à une recette fonctionnelle.

Retour arrière : restaurer le déploiement Vercel précédent ci-dessus et la version Worker capturée avant publication ; aucune migration à inverser ni donnée à supprimer. Les journaux, textes, dossiers et historiques restent compatibles.

## Revue du 15 décembre — brouillon mémoire et erreurs de dates

Base de cette correction : `f421e69e07e79c1a71a1a4913b380788ca024cf5`, tête de la PR nº 1 récupérée avant édition. Les modifications préexistantes sur l’objectif zéro et la requête des historiques sont conservées.

- Signalement `r4924812496` reproduit : après échec de `sessionStorage.setItem`, retour à la Fiche remplaçait la saisie par le profil serveur. Un indicateur mémoire protège désormais le chargement automatique et sa réponse ; récupération et modifications le positionnent, enregistrement confirmé le remet à zéro. La comparaison serveur reste possible sans remplacer la saisie.
- Signalement `r4924812577` reproduit : début vide annoncé valide, erreur portée par la fin. Les deux dates ont désormais leurs propres erreurs transmises au `DatePicker`, avec description accessible et invalidité associées au bon champ. Les demandes invalides ne partent pas au serveur ; la correction permet ensuite l’enregistrement.
- Avant correction : onze scénarios existants passent, trois régressions échouent sur la perte du brouillon ou `aria-invalid=false` pour le début absent. Après correction : quatorze scénarios passent (`node scripts/test-usage-browser.mjs`), dont stockage saturé, comparaison sans perte, début seul absent et deux dates absentes avec nouvelle tentative valide.
- Vérification fraîche : `npm test` (7 fichiers, 69 tests), `npm run typecheck`, `PATH=/tmp/go/bin:$PATH npm run build` (Go 1.27.5) et `git diff --check` passent.

Limites : navigateur Chromium local, API simulée ; aucun test physique, utilisateur ou lecteur d’écran. Un brouillon uniquement mémoire ne survit toujours pas à la fermeture ou au rechargement complet de la page : le message existant invite à exporter la saisie. Aucune fusion ni publication. Production toujours soumise à la validation préalable de Regi. Retour arrière : rétablir les deux composants et le script de test depuis la base `f421e69`.
