# Moteur de progression — 12 décembre 2026

Incrément intermédiaire P1 ; application complète non livrée.

## Implémentation

- Qualification depuis le texte sémantique avant/après, l’origine de commande et la date de commit serveur. Correction à volume constant et suppression qualifient ; texte identique, styles, import et restauration ne qualifient pas.
- Date locale conservée avec fuseau et instant serveur. Les changements de fuseau ou de programmation doivent être prospectifs ; le calendrier historique est fourni au moteur, jamais recalculé depuis une préférence actuelle.
- Projection des événements uniques ; un doublon incohérent échoue. Reconstitution depuis les événements conservés sans nouvelle activité à la date de restauration.
- Repos sans rupture ni prolongement de série. Journée courante non encore manquée. Calendrier contigu exigé, repos inclus.
- Objectif personnel distinct du quota commercial. Arrondi supérieur, objectif atteint et zéro jour restant explicites (`wordsPerDay: null` si un calendrier doit être défini).

## Vérification exécutée

`npm test` : six tests réussis sous Node.js 24.22.3, Vitest 5.1.2.
`npm run typecheck` et `npm run build` : réussis.

Le test E10 enchaîne les onze lignes v0.8, de J1 à J5 : 540 mots, cinq événements, quatre jours écrits et série 2. La fin de J2 est observée au début de J3 avant rédaction : série 0. Le replay F de J5 conserve 530 mots puis G porte le volume à 540.

Autres cas : texte identique, import/restauration, minuit Paris/New York, passages heure été/hiver, calendrier incomplet, date/fuseau invalides, événement dupliqué contradictoire, objectif atteint, absence de jours et seuil quota 1999/2000/2001.

## Limites explicites et raccordement suivant

Il s’agit de fonctions métier exécutées localement. Le banc de test E10 conserve des reçus en mémoire pour reproduire des commits : aucune preuve de rejeu serveur, d’autorisation, d’atomicité, de persistance ou de concurrence D1 n’en découle. Aucun essai navigateur ou physique exécuté pour cet incrément.

Le futur service devra authentifier l’acteur, vérifier propriété et droits, déterminer l’origine depuis la commande, extraire le texte sémantique, contrôler quota et versions, puis écrire révision, reçu et événement dans une même mutation atomique. Un rejet ne doit créer aucun événement. Revérifier les droits avant tout retour d’un reçu privé.

Le comptage des mots reste un contrat versionné à établir sur corpus français : ce module reçoit les volumes calculés, sans imposer une segmentation nouvelle ni une règle d’inclusion des titres. Les 2000 mots de découverte ne sont jamais déduits d’un objectif personnel. Les limites sujet/public appartiennent à la soumission de candidature et ne sont pas implémentées ici.

Compte, API Worker, D1, interface d’édition, sauvegarde durable, workflow éditorial et recette navigateur restent à réaliser. Aucune intégration payante ni dépense activée.
