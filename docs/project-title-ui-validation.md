# Interface de renommage — 12 décembre 2026

Dans Mes projets, « Modifier le titre » charge le titre et la révision courante.
La commande est conservée dans sessionStorage, séparément par compte et projet,
avant son envoi. Une réponse perdue permet de rejouer exactement la même intention,
y compris après rechargement. Un conflit 412 conserve la saisie et exige de charger
la version courante, puis de confirmer à nouveau. Le titre reste facultatif.
Le formulaire s’appuie sur les contrôles de session, droits et transactions existants.

## Vérifications

- 38 tests Vitest métier/API Worker/D1 local réussis.
- TypeScript et compilation Next.js/Go réussis.
- Script scripts/test-project-browser.mjs : Chromium local à 320/390/1280 pixels,
  création et renommage avec réponse perdue après commit, rechargement et rejeu
  identique, conflit concurrent réel HTTP 412, conservation de saisie, relecture
  explicite avant confirmation, titre vide, persistance après rechargement,
  déconnexion et absence de débordement horizontal.

Commandes : npm test ; npm run typecheck ;
TURBOPACK_GO=/chemin/go/bin/go npm run build.
Avec npm run worker et npm run dev actifs et leur origine configurée sur localhost :
PLAYWRIGHT_BROWSERS_PATH=/chemin/chromium node scripts/test-project-browser.mjs.
La première exécution avec 127.0.0.1 a été refusée par le contrôle d’origine configuré
sur localhost ; aucune garde n’a été relâchée. Une attente asynchrone du script a
été corrigée avant de répéter le parcours.

## Limites

Stockage de reprise limité à l’onglet ; aucune garantie après sa fermeture.
Aucun nouveau test de redémarrage serveur dans cet incrément ; ceux du serveur
restent couverts par la suite existante. Tests sur navigateur automatisé, aucun
appareil physique, service payant ou déploiement public. Le profil enrichi,
les chapitres connectés et le workflow éditorial restent à développer.
Publication sur branche dédiée, pas de fusion dans main.
