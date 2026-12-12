# Création et liste web des projets — 12 décembre 2026

Le compte connecté propose un titre facultatif et un fuseau IANA. GET /api/v1/projects
retourne seulement les projets du propriétaire authentifié, sans cache. La liste
est relue après création et rechargement. Une déconnexion retire les projets affichés.

La demande est conservée dans sessionStorage avant envoi, sous une clé liée au compte.
Après réponse perdue ou rechargement du même onglet, « Reprendre la création » renvoie
le même corps et la même mutation. Les champs restent verrouillés tant que la demande
n’est pas confirmée ; une erreur de validation permet de corriger les champs.
Aucun mot de passe ni jeton de session n’est ajouté au stockage navigateur.

## Vérifications exécutées

- 35 tests Vitest réussis sur Worker/D1 local : isolation de liste, liste vide,
  accès sans session refusé, no-store et non-régression des 34 tests précédents.
- Compilation Next.js avec Go 1.27.5 et TypeScript réussis.
- Chromium en 320/390/1280 px via Next.js build/start et Worker/D1 local :
  inscription fictive, création réellement enregistrée puis réponse interrompue,
  rechargement, reprise avec corps strictement identique et un seul projet,
  fuseau invalide refusé sans effacer la saisie, titre vide accepté,
  liste persistante après rechargement et retrait après déconnexion.
  Aucun débordement horizontal constaté dans ces parcours.
- Le test de relais a été étendu au GET de liste puis réexécuté.

Commandes : `npm test`, `npm run typecheck`,
`TURBOPACK_GO=/chemin/go/bin/go npm run build`, puis `npm run worker`, `npm start`
et `node scripts/test-project-browser.mjs`. Utiliser PLAYWRIGHT_BROWSERS_PATH si
Chromium est installé dans un cache spécifique ; TEST_BASE_URL doit correspondre
aux origines configurées. Les inscriptions sont espacées de 11 secondes pour
respecter le limiteur partagé déjà documenté.

La première exécution en sandbox a échoué sur EPERM des sockets : 13 tests passés,
22 ignorés ; les 35 ont ensuite réussi avec sockets autorisées. Le premier lancement
Chromium ne trouvait pas le navigateur ; l’utilisation du cache déjà installé a résolu
ce point sans installation supplémentaire.

## Limites

Essais logiciels locaux uniquement, aucun essai physique, déploiement, service payant
ou courriel réel. Pas de test D1 distant ni de charge. La liste n’est pas paginée ;
le volume de projets devra être borné avant production. Les données de reprise sont
propres à l’onglet et ne survivent pas à sa fermeture ; elles peuvent rester sur
l’appareil jusqu’à confirmation ou fermeture. Le stockage navigateur est nécessaire
pour créer un projet. Une réponse ambiguë interdit une nouvelle intention et propose
le rejeu ; une révocation ou un conflit définitif nécessite encore une interface de
résolution. Le redémarrage D1 est couvert par la suite serveur, pas par ce parcours.

Cet incrément affiche le titre et le fuseau, sans page de profil ni navigation vers
l’éditeur. Profil enrichi, titre modifiable, chapitres connectés, workflow, candidature
et interfaces des intégrations restent à réaliser. P1 reste en cours.
