# Interface des chapitres — 12 décembre 2026

Création du plan (titre, objectif, idées par ligne, volume cible), liste ordonnée et éditeur de texte simple reliés aux API privées existantes. Brouillons incomplets acceptés. La liste s’actualise explicitement après création et retrouve les textes sauvegardés.

La saisie est copiée dans sessionStorage, séparée par auteur/projet/chapitre. Avant chaque envoi, la demande est conservée ; une réponse perdue bloque les modifications jusqu’au rejeu identique, y compris après rechargement. Une réponse de refus explicite conserve la saisie et permet une comparaison avec le texte serveur. L’auteur choisit sa version ou la version serveur avant une nouvelle sauvegarde. Aucun écrasement automatique ni troncature du texte sur dépassement de quota. Export texte disponible. La copie de l’onglet ne remplace pas la sauvegarde serveur et disparaît à sa fermeture.

## Vérifications

- `npm outdated --json` : résultat vide. `npm audit --json` : zéro vulnérabilité connue. Aucun changement de dépendance nécessaire ; cela ne garantit pas l’absence de vulnérabilité inconnue.
- `npm test` : 46 tests métier et API réussis, dont les tests D1 de droits, rejeu, concurrence, quota, rollback et redémarrage déjà présents.
- `npm run typecheck` réussi.
- `TURBOPACK_GO=/tmp/atelier-toolchain/go/bin/go npm run build` réussi, puis `npm run start`.
- `PLAYWRIGHT_BROWSERS_PATH=/tmp/atelier-browsers node scripts/test-chapter-browser.mjs` avec Worker/D1 local : Chromium 320/390/1280 ; création et sauvegarde avec réponse perdue puis rejeu identique après rechargement ; comparaison d’un texte concurrent ; quota 2 001 mots refusé sans perte locale ni modification serveur ; absence de débordement horizontal.

La première exécution navigateur a demandé le chemin Chromium de cet environnement. Une deuxième a révélé l’absence d’en-tête Origin dans la simulation HTTP concurrente : refus 403 attendu par la protection, scénario corrigé avec Origin explicite. Les styles des nouveaux formulaires ont aussi été bornés aux petites largeurs avant la validation finale.

## Limites et suite

Données fictives, Chromium automatisé et D1 local uniquement. Aucun essai physique, courriel réel, déploiement public ou dépense. Pas de nouvel essai navigateur traversant un redémarrage Worker ; les tests API couvrent cette persistance. Le chemin Go et le cache Chromium /tmp sont propres à cet environnement.

P1 reste incomplet : modification/validation/réordonnancement du plan, candidature/instantané, neuf statuts et historique, fils ancrés et affectations éditoriales restent à réaliser. L’éditeur ne présente aucun état éditorial ni validation inexistante. Le compteur de mots reste l’algorithme provisoire whitespace-v1. L’objectif quotidien existant n’est pas encore relié au calendrier du livre.
