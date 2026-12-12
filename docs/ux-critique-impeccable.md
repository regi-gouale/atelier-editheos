# IGG-42 — Critique UX avec Impeccable

12 décembre 2026. Revue indépendante de conception et contrôle technique, selon la compétence officielle Impeccable 4.13.11. Installation et utilisation : [documentation officielle](https://impeccable.style/tutorials/getting-started/) et [méthode critique](https://impeccable.style/docs/critique/).

## Verdict

La refonte locale possède un habillage éditorial cohérent, mais le travail quotidien reste organisé comme une succession de formulaires. Le manuscrit doit devenir le centre du parcours auteur ; les interventions attendues doivent devenir celui du parcours éditeur. Ajouter des composants shadcn ne résout pas, à lui seul, cette hiérarchie.

Évaluation heuristique de la version locale : **22/40**, améliorations importantes nécessaires. Ce score est un jugement de conception, pas une mesure issue de tests utilisateurs.

La version publique https://atelier-editheos.vercel.app/compte affiche encore l’ancien titre « Votre compte » et l’ancien formulaire. Elle ne permet donc pas de juger les changements locaux. Son chargement initial ne constitue pas une preuve de panne.

## Méthode et limites

Deux évaluations séparées : conception sans accès au détecteur, puis contrôle automatique et navigateur. Sources : app/compte, app/editeur, components. Inspection locale sur ordinateur et téléphone, API simulées pour les états connectés ; aucune création de compte ni écriture distante. L’ouverture du livre, de l’éditeur de chapitre, du planning, du calendrier, sa fermeture avec Échap et une revue ont été examinées. Les mutations serveur et la conservation des saisies entre toutes les rubriques n’ont pas été certifiées par ces simulations.

La compilation des types passe. Les **68 tests existants passent**. Cela ne remplace ni les tests utilisateurs, ni la validation de la nouvelle navigation. Les captures pleine page ne suffisent pas à diagnostiquer le placement d’éléments fixes.

## Ce qui fonctionne

- Les routes auteur `/compte` et éditeur `/editeur` sont distinctes dans le code ; le shell utilise réellement la sidebar shadcn en variante inset.
- Les quatre rubriques Écrire, Mon livre, Planning et progression, Accompagnement donnent des repères compréhensibles.
- Le calendrier français, les dates lisibles et les messages de sauvegarde/reprise constituent des bases utiles. Les précautions de reprise doivent être conservées lors de la simplification.

## Tous les constats

Aucun P0 établi. **11 constats : 5 P1, 6 P2.** P1 : corriger avant publication ; P2 : corriger dans la passe UX suivante. « Code » indique une conséquence déduite des sources, non reproduite de bout en bout.

| ID | Priorité | Heuristique | Emplacement | Problème et preuve | Correction |
|---|---|---|---|---|---|
| F1 | P1 | H6, H7, H8 | projects.tsx ; chapters.tsx | Observé : accueil, cartes, titre répété, onglets et détails repoussent le champ d’écriture très bas ; Nouveau projet reste l’action visuellement dominante. | Ouvrir un espace de chapitre compact ; donner la priorité à Reprendre l’écriture et au texte. |
| F2 | P1 | H6, H7, H8 | editorial-dashboard.tsx | Observé : les statistiques précèdent la revue ; le nombre de fils à examiner n’est pas un accès direct. | Présenter une liste À examiner avec accès au chapitre/fil ; placer la progression au second plan. |
| F3 | P1 | H3, H5 | chapter-editor.tsx | Code : brouillon non envoyé conservé dans sessionStorage ; fermeture de l’onglet non protégée dans ce composant. Aucune perte provoquée. | Prévoir reprise durable et protection de sortie ciblée ; concevoir sauvegarde automatique en conservant la gestion des conflits. |
| F4 | P1 | H2, H5, H6 | chapter-review.tsx | Observé/code : le même champ Motif, réponse ou commentaire sert aux transitions et à tous les fils ; texte conservé après envoi. | Un champ et un destinataire explicites par action ou fil, réinitialisés seulement après confirmation. |
| F5 | P1 | H1, H5 | project-progress.tsx | Code : les réglages du formulaire ne sont pas hydratés depuis le planning enregistré. Scénario de modification d’un planning existant non reproduit. | Afficher les valeurs enregistrées, distinguer planning actuel et changement futur, conserver une demande en attente intacte. |
| F6 | P2 | H2, H8, H10 | project-progress.tsx | Observé : neuf paragraphes de calculs et de précautions au même niveau. | Montrer mots écrits, prochaine séance et objectif ; replier les détails de calcul et pagination. |
| F7 | P2 | H1, H7, H9 | chapters.tsx ; project-progress.tsx | Code : après réussite, demander à l’utilisateur d’actualiser. | Réconcilier automatiquement la vue ; ouvrir le chapitre créé ; proposer Réessayer si la lecture échoue. |
| F8 | P2 | H2, H5 | projects.tsx | Code : fuseau horaire en saisie libre technique. | Sélecteur recherchable avec valeur détectée et libellé lisible. |
| F9 | P2 | H1, H6 | components/date-picker.tsx | Code : aria-label masque la date visible dans le nom accessible ; lecteur d’écran non testé. | Inclure la date sélectionnée dans le nom ou la description accessible. |
| F10 | P2 | H3, H7 | projects.tsx | Code : projet et rubrique uniquement en état React, perdus à la recharge ; absence de lien direct. | Représenter le contexte dans l’URL, permettre retour et reprise sans perdre les brouillons. |
| F11 | P2 | H9, H10 | account.tsx ; workspace-shell.tsx | Observé/code : aide de reprise absente du shell ; récupération du mot de passe indisponible. | Aide Sauvegarde et reprise et chemin de résolution adapté à la démonstration ; ne pas promettre un service inexistant. |

## Scores de conception

| Heuristique | Score /4 | Prochain gain |
|---|---:|---|
| H1 État du système | 3 | F5, F7, F9 → 4 |
| H2 Vocabulaire et modèle utilisateur | 3 | F4, F6, F8 → 4 |
| H3 Contrôle et liberté | 2 | F3, F10 → 3 |
| H4 Cohérence et standards | 3 | F7, F9 → 4 |
| H5 Prévention des erreurs | 2 | F3, F4, F5 → 3 |
| H6 Reconnaissance plutôt que mémoire | 2 | F1, F2, F4 → 3 |
| H7 Efficacité | 1 | F1, F2, F7, F10 → 2 |
| H8 Sobriété et hiérarchie | 2 | F1, F2, F6 → 3 |
| H9 Récupération des erreurs | 2 | F7, F11 → 3 |
| H10 Aide | 2 | F6, F11 → 3 |
| **Total** | **22/40** | |

## Charge cognitive et personas

L’auteur débutant trouve les quatre rubriques, mais doit parcourir gestion, plan, revue et création avant de se concentrer sur son texte. L’éditeur expérimenté voit des fils à traiter sans accès direct, puis traverse les statistiques. L’utilisateur au clavier bénéficie des composants standards et de la fermeture Échap du calendrier ; le nom accessible de la date et le champ global de réponse restent problématiques. Le parcours complet au clavier et au lecteur d’écran reste à tester.

Charge cognitive : cinq critères en défaut sur huit côté auteur, six côté éditeur, quatre sur le planning, selon la grille Impeccable. L’exposition simultanée des actions et des détails est le problème ; les quatre onglets ou les sept jours de la semaine ne sont pas excessifs en eux-mêmes.

L’accueil est calme. La confiance baisse lorsque l’écriture devient un formulaire entouré de précautions techniques. Demander une actualisation après une réussite affaiblit la confirmation finale.

## Suite de la refonte déjà demandée

1. Sécuriser et clarifier les intentions : F3, F4, F5 avec scénarios de reprise et de conflit.
2. Recentrer auteur et éditeur sur leur action principale : F1, F2 ; simplifier le planning F6.
3. Corriger actualisation, navigation, saisies et accessibilité : F7 à F11.
4. Rejouer les parcours réels à 320, 390 et 1280 px, vérifier les brouillons entre rubriques, puis refaire une critique avant publication.

Commandes de travail adaptées : `$impeccable harden`, `$impeccable clarify`, `$impeccable layout`, `$impeccable distill`, puis `$impeccable polish`. Le périmètre de refonte est déjà autorisé ; cette critique ne constitue pas une demande d’approbation supplémentaire ni une preuve de déploiement.
