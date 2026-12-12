# Sauvegarde transactionnelle — 12 décembre 2026

## Livraison et portée

Module interne `ManuscriptStore`, migration SQL et configuration D1 locale. Les dépendances restent aux versions exactes de la publication précédente ; aucune ajoutée. Pas encore d’API Worker métier, de compte Better Auth ni d’éditeur connecté. Le module attend une identité vérifiée par le futur appelant serveur ; il n’authentifie personne à lui seul.

Une sauvegarde insère une commande durable. Les triggers contrôlent propriétaire actuel, révision et quota dans la même écriture, puis enregistrent texte, révision immuable par le module, compteur du livre, événement d’activité et boîte de sortie. L’échec d’une étape annule toutes ces écritures. Le service utilise `DB.batch`, selon la [documentation Cloudflare D1](https://developers.cloudflare.com/d1/worker-api/d1-database/), sans `BEGIN`/`COMMIT` envoyés au binding.

Le serveur calcule le compteur et l’empreinte SHA-256 du corps canonique, incluant la révision attendue, l’acteur, l’espace, l’opération et le chapitre. Clé de mutation unique par espace/auteur ; corps identique retourne le reçu initial, même après une révision ultérieure ; corps différent donne 409. Les droits sont contrôlés pendant l’écriture, puis à la lecture du reçu. Ressource inaccessible : 404 ; révision périmée : 412 ; quota dépassé : 422 ; commande mal formée : 400. Les erreurs imprévues de stockage sont propagées, jamais présentées comme une sauvegarde réussie.

Le quota de l’espace couvre tous ses chapitres, même dans plusieurs livres, et ne dépend pas de l’objectif personnel. La valeur est configurée en base ; les tests emploient 2000 mots ou des valeurs réduites. Pas d’offre commerciale ni d’allocation de droits implicite. Aucune purge automatique.

L’horodatage UTC provient de SQLite à l’exécution de la commande, dans la transaction ; le fuseau courant de l’espace est capturé avec chaque événement. Il ne s’agit pas d’une mesure de l’instant exact du commit disque. La date locale peut être projetée depuis ces deux valeurs immuables. La projection calendrier et les changements prospectifs de fuseau restent à raccorder. Texte identique : événement technique mais pas d’activité ; correction à volume constant et suppression : activité. L’origine n’est pas acceptée dans la commande client. Les routes import/restauration ne sont pas livrées.

## Vérifications réellement exécutées

Node 24.22.3, Wrangler 4.173.1, Vitest 5.1.2. Les dix nouveaux scénarios emploient `getPlatformProxy` et le binding D1 local exécuté par workerd/Miniflare, pas un double de repository :

1. Sauvegarde puis réponse perdue : reçu original récupéré après une nouvelle révision, sans répétition des effets.
2. Même clé avec corps différent : 409, historique inchangé.
3. Auteur tiers refusé ; après changement de propriétaire, ancien auteur refusé également en rejeu et lecture du reçu.
4. Deux intentions concurrentes sur une révision : une seule réussit, l’autre reçoit 412.
5. Deux livraisons concurrentes de la même intention : reçus égaux, un seul ensemble d’écritures.
6. Deux chapitres concurrents dépassant ensemble le quota : une réussite, un refus 422, aucun texte tronqué.
7. Échec injecté au dernier insert de boîte de sortie : texte et révision inchangés, aucun reçu/historique/événement/élément sortant.
8. Première rédaction, texte identique, correction à volume constant, suppression : activité 1/0/1/1.
9. Champs client d’autorité, d’origine et de compteur : refus 400 sans effets.
10. Arrêt puis redémarrage de D1 local avec le même répertoire : texte conservé, rejeu égal au reçu initial sans doublon.

`npm test` : **16/16** réussis, comprenant les six tests métier précédents. `npm run typecheck` et compilation Next.js/Go réussies. `npm run db:migrate` : migration appliquée avec succès sur une autre base D1 locale, onze commandes SQL. Les restrictions initiales du sandbox ont empêché la socket D1 et l’écriture du cache de build ; les exécutions finales autorisées ont réussi.

## Reproduction

```sh
npm ci
npm run db:migrate
npm test
npm run typecheck
npm run build
```

Node 24, Go >=1.24 pour le build (testé 1.27.5), socket locale et caches accessibles en écriture. Les tests isolent leur D1 dans un dossier temporaire supprimé après exécution. Le test de redémarrage arrête et recrée le runtime avec ce dossier. Le fichier Wrangler contient uniquement un identifiant fictif, aucune liaison Cloudflare distante.

## Limites restantes

Tests logiciels sur émulation D1 locale, aucune base D1 distante ni essai physique. Aucun parcours navigateur ajouté dans cet incrément : la page utilise toujours seulement le calculateur Go. Ni HTTP authentifié, CSRF, expiration de session, révocation de session concurrente ni utilisateur réel testés. La révocation vérifiée concerne le propriétaire en base ; l’intégration des sessions reste obligatoire.

Texte simple seulement ; comptage provisoire `whitespace-v1` (groupes séparés par espaces), corpus français à valider avant adoption métier. Limite technique 500000 unités UTF-16 ; aucune troncature. Pas encore de contenu riche, extraction sémantique ou UI de conservation de saisie refusée. Les identifiants/acteurs des fixtures sont fictifs.

Les neuf statuts, versions d’état/revue, décisions éditoriales et ancrages ne sont pas encore intégrés à cette sauvegarde. Ce module ne doit pas servir de chemin de contournement lors de leur ajout : étendre la même transaction avant toute exposition HTTP. Pas de consommation de la boîte de sortie, notification, paiement ou stockage S3 activé. Compatibilité Vercel/Go toujours à valider.

Prochain incrément : Better Auth dans le Worker, création des espaces depuis une session vérifiée, routes privées et raccordement de l’éditeur. P1 reste en développement.
