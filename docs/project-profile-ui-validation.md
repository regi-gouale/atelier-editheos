# Mon livre — formulaire connecté — 12 décembre 2026

Le compte propose Mon livre pour chaque projet privé. Le formulaire utilise le profil serveur existant ; schéma partagé entre navigateur et Worker, sans modification de contrat ni migration. Sous-titre, genre libre/précision, sujet, résumé, lecteur cible unique, problème, transformation, message, ton, style, format, objectif personnel, pages souhaitées et date cible. Version de genre et ancien genre sont conservés sans classification automatique.

Les champs restent facultatifs pour le brouillon. Compteurs whitespace-v1 sujet/public 2000/1000 affichés, dépassements conservés ; objectif personnel distinct du quota. Enregistrement explicite uniquement, aucune candidature ni soumission implicite.

Copie sessionStorage propre au compte/projet/onglet, validée structurellement lors de la reprise ; cette copie conserve aussi les valeurs hors limites serveur. Commande figée avant envoi et rejeu identique après réponse perdue. En cas de conflit, la saisie est conservée et l’enregistrement bloqué jusqu’à lecture et choix explicite entre profil serveur et saisie ; aucune fusion automatique. Export JSON de secours. La fermeture de l’onglet n’est pas une garantie de conservation ; l’interface le précise. Le profil serveur reste la sauvegarde durable.

## Vérifications

- 41 tests métier/relais/API Worker-D1 local réussis après extraction du schéma partagé.
- TypeScript et compilation Next.js/Go réussis.
- Chromium local 320/390/1280 via Next.js et Worker/D1 : création, profil incomplet, 2001/1001 mots conservés, réponse perdue après commit puis rejeu strictement identique après rechargement, saisie non envoyée récupérée, conflit concurrent et reprise du conflit après rechargement, comparaison et choix explicite, export JSON exact, sauvegarde puis relecture, objectif remis à null, valeur hors limite technique conservée après rechargement et corrigible, absence de débordement horizontal et déconnexion (GET privé 401). Script : scripts/test-profile-browser.mjs.

Commandes : npm test ; npm run typecheck ; TURBOPACK_GO=/tmp/atelier-toolchain/go/bin/go npm run build. Avec les variables locales documentées au README et migrations appliquées : npm run worker ; TURBOPACK_GO=/tmp/atelier-toolchain/go/bin/go npm run dev ; PLAYWRIGHT_BROWSERS_PATH=/tmp/atelier-browsers node scripts/test-profile-browser.mjs. Les chemins /tmp sont propres à cet environnement ; utiliser les chemins d’installation locaux ailleurs.

Le bac à sable a refusé les ports locaux et le cache Go ; les relances ont été autorisées par la revue automatique. Le premier parcours a révélé que le compteur allongeait le nom accessible du champ ; libellé et description sont maintenant séparés explicitement.

## Limites

Données fictives, Chromium Linux automatisé uniquement. Aucun appareil physique, Safari, lecteur d’écran, base distante, déploiement, service payant ou envoi réel. Reprise après rechargement du navigateur testée ; redémarrage D1 couvert par la suite serveur, pas un nouvel essai manuel. Ni candidature/instantané, ni chapitres connectés, ni workflow éditorial complet livrés ici. P1 reste en développement.
