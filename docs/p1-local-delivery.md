> Mise à jour de recette : voir `docs/qa-corrections.md`. La cible courante ajoute 0014 après la base rapprochée 0013 ; les résultats ci-dessous restent ceux de leur exécution historique.

# P1 local de L’Atelier — dossier de livraison

Cette livraison poursuit le socle publié en be261aa5. Données fictives uniquement. Aucun déploiement public, paiement, message externe ou essai physique n’est effectué. Les preuves et limites de chaque incrément antérieur restent dans `docs/`.

## Fonctions intégrées

- Compte Better Auth, relais Next.js, Worker/D1 et isolation par propriétaire conservés.
- Mon livre : profil, lecteur unique, titre modifiable ; texte et identifiants conservés.
- Plan : création/modification, déplacement clavier par boutons Monter/Descendre, confirmation d’une structure complète avec nombre exact, titre/objectif/deux ou trois idées/volume positif. Somme des objectifs et objectif livre affichés dans l’instantané, sans redistribution automatique. Une nouvelle confirmation ne supprime aucun chapitre.
- Candidature : textes G03 et expérience E09, brouillon incomplet sauvegardable, limites sujet/lecteur de 2 000/1 000 mots à soumission, instantané immuable du projet et du lecteur, navigation haute/basse après sauvegarde sans soumission implicite. Comparaison serveur et conservation locale après conflit ; téléchargement volontaire des réponses. Il n’existe pas de données de l’ancienne plateforme dans cette base : aucune migration de réponses historiques n’est prétendue exécutée.
- Workflow : neuf états, matrice fermée v0.8, retraits explicites, resoumission de Corrigé obligatoire, motif/retour éditorial et réponse de traitement, historique, validation liée à la révision. Texte ou titre modifié rend la validation obsolète. Une sauvegarde de même texte conserve l’activité à zéro ; si sa révision augmente, la soumission et la validation sont invalidées explicitement et une nouvelle revue est nécessaire.
- Fils publics ancrés à une sélection exacte : réponses, signalement auteur, clôture réservée à l’éditeur affecté, réouverture motivée et examen explicite d’une ancre ancienne. Les signaux de traitement ne lèvent aucun verrou. Nouvelle discussion ou réouverture après validation passe atomiquement à Correction demandée. Aucune suggestion ne modifie le texte.
- Espace éditeur : uniquement les affectations actives, volume, états, suivi d’écriture, dernière ouverture de session, dernier chapitre écrit, fils en attente et commandes de revue. Les ouvertures de session ne sont pas de l’activité d’écriture. Les notes privées et la supervision complète ne sont pas implémentées dans ce socle.
- Progression : volume global/chapitre, objectif personnel distinct du quota, pourcentage explicite, jours écrits et semaine courante, variation nette aujourd’hui, chapitres déclarés écrits/restants. Calendrier durable, jours choisis, fuseau du projet, jours de repos, zéro jour sans division ; cible du jour calculée sur le volume au début du jour, moyenne restante séparée. Le premier planning est applicable aujourd’hui, les changements demain. La référence initiale d’avance/retard reste conservée. Modifier le volume cible du profil nécessite explicitement de reprogrammer le calendrier pour changer sa cible.
- Pages : estimation paramétrée (mots/page, pages liminaires, format), clairement distincte d’une pagination fidèle ou d’un BAT.

## Persistance, autorisations et concurrence

Migrations additives Web 0009–0013 ; ne pas appliquer la migration éditoriale 0009 du renfort. Aucune purge ni suppression de données historiques. Les reçus de commandes sont durables et sans expiration automatique. Les triggers SQL recontrôlent propriétaire/affectation, clé et empreinte, révision et version dans la transaction. L’état, le reçu et l’événement éditorial sortant sont atomiques. Aucun envoi email/SMS n’est branché sur cette file.

Le workflow utilise une version monotone commune pour les états et fils : elle invalide toute commande fondée sur une revue ancienne, en plus de la révision textuelle et de la version propre du fil. Ce verrou commun est plus conservateur que deux compteurs indépendants. Les rangs utilisent le contrat déjà livré. Les routes de dossier et calendrier comparent la révision du livre ; un changement concurrent impose comparaison/reprise, jamais écrasement silencieux.

Les brouillons de navigateur sont des copies dans `sessionStorage` liées au compte/projet/chapitre. Ils ne constituent pas une sauvegarde indépendante ni une garantie de survie à la fermeture de l’onglet. La confirmation serveur reste nécessaire. La reprise conserve la même commande après une réponse perdue. Les changements de droits sont revérifiés avant de restituer un reçu privé.

## Installation et lancement

Node 24 et Go >= 1.24 sur PATH. Installation reproductible : `npm ci`. Copier les exemples de variables et générer des secrets locaux distincts, sans les commettre. Les origines Next et Worker doivent être identiques (par exemple `http://localhost:3000`).

```sh
npm run db:migrate
npm run worker
# autre terminal
npm run build
npm start
```

La compilation Go utilise PATH dans l’environnement vérifié. Au besoin : `PATH=/chemin/go/bin:$PATH GOCACHE=/repertoire/inscriptible npm run build`. Une tentative avec seulement TURBOPACK_GO n’a pas fonctionné dans cette session.

Accès local : `/compte`. Créer deux comptes fictifs (auteur et éditeur), puis un livre et ses chapitres. L’affectation est une opération d’administration locale, volontairement absente du navigateur pour empêcher l’auto-attribution de droits :

```sh
npx wrangler d1 execute atelier --local --command "INSERT INTO editorial_assignments(space_id,editor_id,can_decide) VALUES('<projet-fictif>','<compte-editeur-fictif>',1)"
```

Utiliser les identifiants effectivement créés ; ne pas transposer cette commande à une base distante sans procédure d’exploitation autorisée. Révocation : supprimer l’affectation correspondante ; l’accès et le rejeu sont immédiatement refusés. `scripts/test-editorial-browser.mjs` provisionne ces données synthétiques pour la recette locale.

## Vérification reproductible

```sh
npm run typecheck
npm test
npm run build
PLAYWRIGHT_BROWSERS_PATH=/chemin/navigateurs TEST_BASE_URL=http://localhost:3000 node scripts/test-dossier-browser.mjs
PLAYWRIGHT_BROWSERS_PATH=/chemin/navigateurs TEST_BASE_URL=http://localhost:3000 node scripts/test-editorial-browser.mjs
```

Les scripts navigateur nécessitent Next et Worker locaux déjà démarrés. Le second script provisionne une affectation uniquement via D1 local. Les scripts historiques restent utilisables. Les résultats effectivement exécutés et les corrections de recette sont consignés dans le rapport associé à cette livraison ; cette liste de commandes ne constitue pas à elle seule une preuve d’exécution.

## Intégrations préparées et limites

- Stripe : transport de Checkout limité aux clés de test, montant fourni par un identifiant de prix configuré, clé d’idempotence conservée ; vérifié avec un faux transport. Aucun compte Stripe ni prix réel créé, aucun paiement test chez Stripe exécuté, aucun webhook/activation de droits prétendu opérationnel. L’activation commerciale reste ultérieure. Références officielles consultées : [création Checkout](https://docs.stripe.com/api/checkout/sessions/create), [idempotence](https://docs.stripe.com/api/idempotent_requests).
- Stockage privé : contrat TypeScript configurable pour endpoint/région/bucket et secrets serveur, double mémoire testé pour portée/rejeu. Adaptateur S3 réel et choix du fournisseur restent à implémenter après arbitrage ; aucune durabilité S3 revendiquée.
- Vercel : variables serveur et build Next prêts à être examinés. L’application contient une route Go expérimentale : la compatibilité d’un adaptateur Vercel prenant en charge ce runtime reste non vérifiée. Aucun `vercel deploy`, service payant ou mise en ligne publique.
- Estimation de pages seulement ; rendu canonique, export PDF fidèle, BAT, IA, notifications, coaching complet, badges, alertes et natif restent hors P1 ou intégrations ultérieures selon le cadrage.
- Les règles commerciales, de droits et de conservation non ratifiées restent des hypothèses explicites ; aucun nouveau quota ou délai de purge n’a été inventé.

Ce dossier ne déclare pas une qualification de production. Les appareils physiques, D1 distant, restauration de sauvegarde externe, intégrations fournisseurs et recette indépendante restent à qualifier séparément.

## Rapprochement du renfort

Le renfort BQS Architecture a été attribué et livré sur [IGG-41](/IGG/issues/IGG-41#document-integration), commit de41da1. La mention précédente d’affectation non confirmée était erronée. Les modèles et tests ont été comparés : le modèle Web est conservé, avec apports adaptés du renfort. Voir `docs/editorial-reconciliation.md` et le [rapport de rapprochement](/IGG/issues/IGG-36#document-editorial-reconciliation). Une seule chaîne de migrations et une seule archive finale sont retenues ; aucune fusion sur main.
