# IGG-122 — synchronisation de la progression

Objectif : ne pas présenter un ancien acquis comme courant pendant la relecture du résumé.
Base : 06d471e8af0f40a7cb8db1887102c5970d453827. Mission : IGG-122.

Le parcours réel publié passe après attente de la réponse. Le résumé conserve néanmoins ses anciennes étapes pendant un chargement. Conserver les actualisations existantes et les mots confirmés ; afficher le chargement et masquer les anciennes étapes jusqu'à réception, y compris si la lecture échoue. Garder la reprise manuelle existante. Aucun changement de stockage, API, droits, dépendances, production ou budget.

- [x] Ajouter scripts/test-progress-sync.mjs : transition Écrit, réponse du résumé retardée, Planning acquis, retour Écrire en attente sans faux À venir ; réponse puis deux acquis. Couvrir échec/reprise, navigation rapide et brouillons des deux onglets.
- [x] Constater l'échec sur la base ; modifier uniquement le rendu de app/compte/writing-progress.tsx.
- [x] Rejouer le test, les suites existantes, npm test, build et typecheck ; parcours réel local avec recharge/reconnexion.
- [x] Livrer bundle, diff et preuves sur IGG-122. Nehemie organise le contrôle indépendant ; aucune republication.
