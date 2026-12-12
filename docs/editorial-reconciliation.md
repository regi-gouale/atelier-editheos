> Mise à jour de recette : voir `docs/qa-corrections.md`. La cible courante ajoute 0014 après la base rapprochée 0013 ; les résultats ci-dessous restent ceux de leur exécution historique.

# Rapprochement F05–F08 — 12 décembre 2026

## Sources et décision

Comparaison du P1 Web `1ef69f8c01a697a8ca48d704e3fdd89583d574a3` avec le renfort Architecture `de41da192fe9b8e9ed85fb0d48b69c16d7895343`, tous deux issus de `be261aa5`. L’archive du renfort et son contrat ont été lus, ainsi que son domaine, serveur, migration et tests. Son affectation était bien confirmée et sa livraison disponible : la mention contraire du dossier précédent était erronée.

Le modèle Web est retenu et corrigé. Il est déjà raccordé au compte, aux chapitres, au dossier et à la progression. Ses tables `chapter_reviews`, `editorial_mutations`, `editorial_assignments` et son compteur global offrent les mêmes verrous utiles que les compteurs d’état/revue séparés du renfort, avec davantage de conflits conservateurs. Conserver ce modèle évite de convertir sans nécessité les données et reçus déjà livrés. Aucune fusion artificielle des deux implémentations.

**Chaîne unique : migrations Web 0001–0012 puis 0013_editorial_reconciliation.sql. Ne pas appliquer 0009_editorial.sql du renfort.** La 0009 Web reste le dossier de candidature ; les deux 0009 ne sont pas cumulables. Une base créée exclusivement avec le renfort doit rester séparée ; aucune conversion de cette base n’est fournie ni prétendue testée.

## Comparaison et apports conservés

| Point | Web initial / renfort | Version retenue |
|---|---|---|
| Routes et écran | `/compte` et revue par projet/chapitre / page autonome `/editorial` et commandes par chapitre | Routes Web conservées ; aucune route du renfort annoncée disponible |
| Concurrence | Révision + version globale + version de fil / révision + versions d’état, revue et fil | Verrou global Web conservé, garde SQL transactionnelle ; cas de course du renfort adaptés |
| Soumission locale | Web vérifie texte, stockage manuscrit et titre / renfort vérifie la copie manuscrit de l’onglet | Garde Web conservée et étendue à une commande de plan non confirmée ; contrôle du texte en mémoire et du stockage avant nouvelle soumission |
| Corrigé | Motif global seul / traitement courant pour chaque fil non clos | Garde du renfort adaptée : motif ET réponse auteur courante ou signalement courant pour chaque fil non clos |
| Réponse éditeur | Marquait Répondu / seul auteur marque Répondu | Comportement du renfort repris |
| Ancres Unicode | UTF-16 implicite / points de code explicites | Nouvelles sélections en points de code ; marqueur `anchorUnit=codepoint`. Anciennes commandes et ancres sans marqueur restent UTF-16, sans conversion silencieuse |
| Passage déplacé/supprimé | Examen motivé possible mais pas de réancrage ni libellé orphelin / réancrage exact et orphelin visible | Réancrage exact par éditeur, affichage orphelin, constat motivé de suppression ; ancienne citation enregistrée dans l’événement de réancrage. Aucun déplacement automatique |
| Texte/titre | Texte différent et titre invalident la validation ; titre laisse les ancres examinées / renfort invalide aussi leurs versions | 0013 retire l’examen des ancres à changement de titre et invalide explicitement toute nouvelle révision à texte identique |
| Nouvelle discussion après validation | Retour atomique à Correction demandée dans les deux versions | Web conservé ; tests pour auteur/éditeur, Validé/Prêt, nouveau fil/réouverture |
| Audit et rejeu | Historique JSON + documents immuables des commandes / table historique dédiée et instantanés | Historique Web conservé et enrichi de révision/rôle/action des messages, motif d’examen et anciennes/nouvelles ancres ; reçus et outbox restent transactionnels |
| Retour publié | Motif de décision public dans l’historique / exige un commentaire ou une réponse éditoriale en plus | Motif public Web conservé comme retour éditorial ; visible à l’auteur et immuable dans la commande, sans imposer un commentaire redondant |
| Tableau de bord | Web compose affectations et progression / renfort agrège la progression dans son tableau | Composition Web conservée ; dernière session séparée de l’écriture ; aucun cumul de moteurs |

Le renfort apporte des scénarios, règles et choix de contrat adaptés au modèle retenu, pas une seconde copie de ses tables ou de ses routes. Son nombre de tests ne s’ajoute pas au total Web : la suite du renfort n’a pas été exécutée dans ce rapprochement.

## Limites maintenues

La garde navigateur concerne le même onglet et les composants affichés. L’API ne peut connaître un brouillon hors ligne d’un autre onglet ; elle contrôle toujours la révision serveur. Les refus gardent les saisies locales. Les messages historiques sans révision/rôle explicites ne satisfont pas la nouvelle garde de traitement : un nouveau signalement ou une nouvelle réponse est nécessaire, sans suppression de l’historique.

Un examen motivé peut constater un passage supprimé ; l’orphelin reste visible et la citation historique demeure. Cet examen ne clôture pas le fil. L’examen et la clôture sont distincts et réservés à l’éditeur affecté.

Aucune publication GitHub supplémentaire ou fusion sur main pour ce rapprochement. Livraison par archive source unique, sans secrets ni base locale. Aucun déploiement public, notification réelle, paiement ou essai physique. Qualification fournisseur/production et recette indépendante restent séparées.

## Vérifications exécutées

67 tests Web réussis ; TypeScript, build Next.js/Go et migration D1 locale réussis. Trois parcours Chromium auteur/éditeur à 320/390/1280 px réussis, avec brouillon local refusé à soumission, sélection Unicode et rejeu après réponse perdue. Voir `docs/p1-validation.md` pour les niveaux de preuve et les premières tentatives corrigées.
