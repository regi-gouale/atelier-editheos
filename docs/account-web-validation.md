# Compte web et relais Next.js — 12 décembre 2026

Écran `/compte` : inscription fictive, connexion, lecture de session après rechargement et déconnexion. Les mots de passe et sessions ne sont pas stockés dans localStorage. Formulaire français, labels explicites, états de traitement et erreurs réseau. Méthode de connexion provisoire ; aucun envoi de courriel, aucune adresse déclarée vérifiée ni récupération de mot de passe.

Relais Node.js de même origine vers le Worker : liste fermée de cinq routes, secret injecté côté serveur, cookies transmis et Set-Cookie multiples conservés. En-têtes d’identité et IP client non transmis. Origine exacte exigée pour les POST ; réponse no-store, délai réseau 10 secondes, redirections bloquées. Configuration absente : 503 sans secret ni exception retournés. Corps de compte limité à 16 Kio après lecture ; protection volumétrique en amont et fiabilité IP/limiteur distribué restent à configurer avant production.

## Vérification

- 28 tests Vitest réussis : 6 tests du relais, 6 Better Auth/D1, 10 sauvegarde D1 et 6 métier. Les tests D1 ont nécessité l’autorisation des sockets locales ; la première exécution en sandbox avait passé 12 tests et ignoré 16 tests après EPERM.
- `npm run build` et `npm run typecheck` réussis, avec Go 1.27.5 via TURBOPACK_GO. Aucun changement de dépendance.
- Premier enchaînement navigateur interrompu par un 429 : Better Auth utilise un quota partagé par route faute d’IP de confiance. Parcours ensuite espacés de 11 secondes, limiteur conservé. Cette configuration peut limiter collectivement les utilisateurs et doit être adaptée au proxy de production.
- Parcours Chromium via `next start` et Worker/D1 local aux largeurs 320, 390 et 1280 : inscription, cookie HttpOnly inaccessible au JavaScript, session conservée après rechargement, origine étrangère rejetée sans déconnexion, déconnexion révoquée, mauvais mot de passe refusé, reconnexion et erreur réseau. Aucun débordement horizontal constaté.

Commandes : `npm test`, `npm run build`, `npm run typecheck`, puis `npm run worker` et `npm start` dans deux terminaux ; `node scripts/test-account-browser.mjs`. Chromium doit être installé. `TEST_BASE_URL` doit correspondre exactement à PUBLIC_ORIGIN du Worker et ATELIER_PUBLIC_ORIGIN de Next.js. Données exclusivement fictives `example.test`.

## Limites et suite

Essais logiciels locaux uniquement, aucun essai physique. Aucun déploiement, service souscrit ou courriel envoyé. HTTPS, adaptateur Vercel, Worker/D1 distant et comportement en charge non validés. Le parcours navigateur de ce nouvel incrément est exécuté sur le build de production local ; pas encore répété en mode développement. La reprise après redémarrage D1 est couverte par les tests serveur précédents et réexécutés, pas par ce parcours navigateur.

P1 reste en cours : création idempotente du projet depuis la session, profil métier enrichi, gardes du workflow puis éditeur connecté. L’écran compte n’accorde aucune offre ni droit éditorial. Le module manuscrit interne n’est toujours pas exposé par HTTP.
