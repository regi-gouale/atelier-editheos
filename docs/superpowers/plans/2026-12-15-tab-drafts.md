# Brouillons entre onglets — Implementation Plan

**Goal:** conserver les deux textes exacts après recharge lors d’une confirmation retardée.
**Architecture:** copie sessionStorage propre à chaque onglet, prioritaire à la lecture ; localStorage conserve le secours existant. Format et commandes inchangés.
**Tech Stack:** React, Web Storage, Playwright, Next, Worker/D1 local.
**Spec:** commentaire utilisateur IGG-111 du 15 décembre à 13:12 ; contrôle indépendant IGG-116.

## Contraintes
Base cf35bfb45a5c81abe1a814242ea47d6dc896305c. Branche locale non publiée. Aucune fusion, aucun déploiement, droit ou budget nouveau.

## Risques à vérifier
Deux onglets et confirmation retardée ; ancienne copie locale/session ; réponse perdue et reprise idempotente ; version serveur exacte ; stockage indisponible.

## Correction et preuve
- [x] Ajouter scripts/test-tab-drafts-live.mjs : deux onglets réels, réponse HTTP 200 retenue, suites distinctes, recharges dans les deux ordres, export exact, version serveur.
- [x] Exécuter sur la base et constater la perte de B après recharge.
- [x] Modifier app/compte/chapter-editor.tsx : écrire la copie de session avant le secours partagé et la lire en priorité. Garder les alertes et la suppression conditionnelle.
- [x] Vérifier anciens formats et reprise avec identifiant/texte inchangés ; rejouer les tests métier, UX, régression, typecheck et build.
- [x] Enregistrer SHA local, preuves avant/après et instructions ; transmettre à Nehemie dans IGG-111/IGG-116 sans créer de tâche.
