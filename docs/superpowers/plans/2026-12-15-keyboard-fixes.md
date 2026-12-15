# IGG-124 — commandes clavier et répétition de retour arrière

Objectif : corriger Q01/Q02/Q05 sur 02bfdae, sans déploiement, migration distante ni refonte.
Exécution directe autorisée par IGG-124 ; recette indépendante confiée ensuite par Nehemie à Samuel.

- [x] Ajouter scripts/test-rich-keyboard-live.mjs : véritables pressions Entrée/Espace/Échap sur champs et boutons ; liens simples/multibloc, document exporté, focus ; Plus à 320×740 depuis déclencheur et panneau. Observer Q01/Q02/Q05 rouges avant modification.
- [x] Modifier seulement app/compte/rich-editor.tsx : Entrée dans les champs applique ; boutons gardent leur activation native ; Échap de Plus traité au niveau commun de la barre. Aucun changement de stockage, sélection, rendu ou composition.
- [x] Relancer les scénarios, npm test, types, compilation et parcours riche/auteur/onglets/progrès.
- [x] Ajouter une répétition reproductible locale : ancien frontend 06d471e8 avec nouvelle API et migration ; lecture riche en texte, tentative d’écriture explicitement refusée, chapitre simple modifiable. Export/import D1 sur données fictives, comparaison des tables et nouvelle lecture.
- [x] Préparer la livraison : commit à pousser sur feat/igg121-rich-editor, bundle, journaux avant/après et limites. Pas de fusion ni publication. Essais physiques, lecteurs d’écran et zoom natif non exécutés.

Points sensibles couverts : annulation avec URL modifiée valide ; retrait de plusieurs blocs sans perte de texte/marques ; retour du focus avant export ; Échap du déclencheur mobile ; refus d’écrasement par ancien client et conservation des révisions/reçus/progrès après restauration.
