# Compte Better Auth et Worker — 12 décembre 2026

Livré : Worker Better Auth 1.7.30 avec binding D1 natif, migration SQL générée depuis la configuration installée, inscription et connexion par mot de passe, session serveur et GET /api/v1/me. Méthode de connexion provisoire pour démonstration fictive, sans courriel envoyé ni adresse présentée comme vérifiée. Aucune nouvelle dépendance.

La route exige une authentification de service indépendante puis une session valide ; les identifiants injectés par le client ne font pas autorité. Le futur relais web doit écraser l’en-tête de service, préserver les cookies et transmettre l’origine navigateur. Toutes les mutations exigent exactement PUBLIC_ORIGIN ; absence ou autre origine donne 403. Cache de session désactivé, réponses no-store, cookies HttpOnly/SameSite=Lax et Secure sur origine HTTPS. Limiteur Better Auth stocké en base ; résistance à la charge et fiabilité des en-têtes IP via le futur relais non validées.

## Vérifications exécutées

- 22 tests Vitest réussis : six nouveaux tests du handler Better Auth avec binding D1 local réel, dix tests de sauvegarde D1 et six tests métier antérieurs.
- Compte et session relus après arrêt/redémarrage du binding D1 ; mot de passe stocké haché ; mauvais mot de passe refusé ; déconnexion et expiration immédiatement effectives ; cookie altéré refusé ; identité et secret de service injectés sans effet.
- Le premier test d’origine étrangère échouait (200 sur déconnexion). Contrôle explicite ajouté au Worker, test repassé avec 403.
- Dix assertions HTTP réussies sur wrangler dev/workerd local : inscription, attributs cookie, session privée, absence du secret de service, origine étrangère/absente, déconnexion et révocation.
- Migration 0002 appliquée sur D1 local ; TypeScript réussi ; compilation Worker via wrangler deploy --dry-run réussie. Aucun déploiement effectué.

Commandes : npm test ; npm run typecheck ; npm run db:migrate ; npm run worker ; node scripts/test-auth-http.mjs ; npx wrangler deploy --dry-run. Le script HTTP utilise exclusivement .dev.vars et des comptes fictifs example.test ; ne publie ni secret ni cookie. Migration reproductible sur D1 jetable : node --experimental-strip-types scripts/generate-auth-migration.ts.

## Limites et suite

Pas encore de relais Next.js, formulaire de compte, profil métier, espace créé depuis la session ou éditeur connecté. /api/v1/me ne renvoie donc aucun workspaceId. Aucune route manuscrit HTTP exposée avant intégration des gardes éditoriales. Pas de récupération de mot de passe ni de vérification email configurées ; aucune offre commerciale ou purge automatique activée. Ne pas employer ce stade avec des données réelles.

Essais logiciels locaux uniquement : ni D1 distant, ni parcours navigateur d’authentification, ni essai physique. Le build Next.js précédent n’a pas été répété : aucun fichier Next.js modifié. HTTPS de production, relais Vercel et runtime Go de l’adaptateur restent à valider.

Référence primaire : [Better Auth — support D1 natif](https://better-auth.com/blog/1-5). Schéma généré à partir du code installé, pas copié d’un exemple ancien.

Prochain incrément détenu par BQS Web : relais même origine et écran compte ; puis création idempotente du projet depuis session et gardes workflow avant exposition des sauvegardes. P1 reste en cours.
