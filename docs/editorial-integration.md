# Lot éditorial F05–F08 — contrat d’intégration

Base : `be261aa5a46ad961d5ca6f947af2e180d60c1300`, branche `feat/igg41-editorial`.
Référence : architecture v0.8 et Design v0.6 (12 décembre 2026).

## Intégration par Web

Appliquer ce commit après le socle indiqué, puis la migration `0009_editorial.sql` après 0008. Le lot ne modifie aucun fichier de plan, candidature ou moteur de progression. Trois fichiers partagés nécessitent une fusion attentive : `src/worker/index.ts`, `src/server/relay.ts`, `app/compte/page.tsx` (un lien vers `/editorial`). `next-env.d.ts` est régénéré par Next.js à la compilation.

La revue est une page autonome `/editorial`, disponible depuis Mon compte. Auteur : écriture dans l’éditeur existant, revue du texte enregistré dans cette page. Éditeur : lecture seulement du manuscrit, commentaires, clôtures et décisions. La page bloque la soumission lorsqu’un brouillon manuscrit non confirmé est présent dans le même onglet (clé existante `atelier.chapter.{userId}.{spaceId}.{chapterId}`). Pour une intégration future directement dans l’éditeur partagé, transmettre aussi son état de saisie/conflit en mémoire ; ne pas proposer la soumission tant qu’il reste non confirmé. L’API vérifie toujours la révision serveur, mais ne peut connaître une saisie hors ligne dans un autre onglet.

Les changements de texte ET de titre de chapitre passent par des triggers attachés aux tables existantes. Ils invalident la validation, les ancres et les versions dans la même transaction que la sauvegarde. Aucun appel client additionnel n’est nécessaire. Un titre de livre conserve la validation textuelle. Une sauvegarde de même texte produit actuellement une nouvelle révision dans le socle ; le lot exige alors une nouvelle soumission et vérification, sans inventer d’activité d’écriture. L’ancienne validation reste dans l’historique ; elle n’est jamais déplacée sur la nouvelle révision.

## Modèle et droits

- `editorial_assignments` : affectation nominative par espace, `active=0/1`. Capacité de décision réservée à l’éditeur affecté ; le propriétaire reste auteur. Aucun rôle global, endpoint public d’affectation ou bypass administrateur.
- `editorial_chapters` : état de revue courant JSON, versions d’état/de revue, révision soumise, validation signée, fils avec ancre, réponses, signalements et clôtures distincts.
- `editorial_mutations` : corps canonique, versions attendues et reçu idempotent. Même clé/corps = reçu initial ; corps différent = 409. Les droits courants sont revérifiés avant restitution.
- `editorial_history` et `editorial_outbox` : événement et instantané immuables par les commandes applicatives, dans la transaction. Aucun envoi réel ni consommateur de notification activé.
- `editorial_logins` : création de session Better Auth, séparée des événements de rédaction. Aucune activité d’écriture créée par connexion, commentaire ou décision.

La migration initialise les chapitres existants à En cours si leur contenu est non vide, sinon À écrire. Elle ne prétend pas reconstituer des décisions éditoriales anciennes. Affectations vides par défaut : un opérateur habilité doit les provisionner. Le test navigateur crée ses propres affectations dans D1 **local**, après création de comptes fictifs. Avant production, faire ratifier les droits par offre ; la table d’affectation ne vaut pas droit commercial acheté.

Le Worker calcule les règles métier puis insère une commande. Le trigger D1 revérifie l’identité/affectation, la révision du chapitre, `stateVersion` et `reviewVersion` avant d’écrire document, audit, outbox et reçu. La version globale de revue protège aussi les versions de fils, vérifiées dans le domaine. Une révocation avant le commit est refusée même si une lecture antérieure avait autorisé l’éditeur. Les tests injectent cette course et une panne d’outbox.

## HTTP

Toutes les routes passent par le relais de même origine, l’authentification de service existante et Better Auth. Réponses privées `Cache-Control: no-store`. Identité/date imposées par le serveur.

| Route | Contrat |
|---|---|
| `GET /api/v1/editorial` | Projets propres ou affectés, chapitre actif, mots et cibles persistés, dernières connexion/écriture distinctes, états et fils |
| `GET /api/v1/chapters/{id}/editorial` | Texte enregistré, titre, rôle autorisé, révision et état de revue |
| `GET /api/v1/chapters/{id}/editorial/history` | Historique acteur/date/révision et instantanés de revue |
| `POST /api/v1/chapters/{id}/editorial` | Commande discriminée ci-dessous, résultat durable et idempotent |

Les chemins séparés proposés en conception sont regroupés dans un endpoint de commande discriminée ; les autorisations restent distinctes par `action`. Ne pas appeler les chemins de conception `/transitions` ou `/review-threads` : ils ne sont pas exposés par ce lot.

Toutes les commandes : `mutationId` UUID, `expectedRevision`, `expectedStateVersion`, `expectedReviewVersion`. Pour un fil existant : `threadId`, `expectedThreadVersion` en plus.

| action | Champs spécifiques et droits |
|---|---|
| `transition` | `to` (libellé exact des neuf statuts), `reason` ; matrice fermée v0.8 |
| `create-thread` | `kind`, `text`, `anchor:{start,end,quote}` ; auteur ou éditeur affecté |
| `reply` | `text` ; auteur ou éditeur, fil non clos ; réponse auteur → Répondu |
| `signal-treated` | auteur seulement ; ne ferme jamais le fil |
| `close` | éditeur seulement, `reason` non vide ; ne vérifie pas implicitement l’ancre |
| `reopen` | auteur ou éditeur, `reason` non vide ; ancien fil Traité uniquement |
| `verify-anchor` | éditeur, `reason` non vide ; `anchor` facultative pour réancrage explicite |

Ancres : indices **en points de code Unicode**, intervalle `[start,end)`, texte exact. Le navigateur convertit les offsets UTF-16 de sa sélection. Les ancres ne sont jamais recherchées/déplacées implicitement. Une ancienne révision impose une vérification ; passage supprimé/modifié = orphelin visible. Un constat motivé peut confirmer explicitement la résolution d’un passage supprimé sans effacer sa citation historique. Réancrer nécessite une nouvelle sélection exacte.

Correction demandée exige motif et retour éditeur publié sur la révision courante. Corrigé exige texte enregistré non vide, réponse de traitement globale et réponse ou signalement courant pour chaque fil non clos ; il ne valide pas. Après Corrigé, seule la resoumission auteur autorise une nouvelle décision éditeur. Validé et Prêt exigent tous les fils Traités et toutes les ancres examinées sur la révision courante. Nouveau fil ou réouverture après validation : Correction demandée + validation obsolète atomiquement.

Codes : 400 commande invalide, 401 session absente, 403 action interdite sur ressource accessible, 404 ressource inaccessible, 409 conflit métier/idempotence, 412 version périmée, 413 corps trop grand, 422 motif/ancre invalide. Les saisies refusées restent dans l’onglet ; réponse perdue = reprendre exactement la même commande. Pas d’envoi automatique après conflit.

## Métriques et limites

Le tableau de bord consomme `chapters.word_count`, objectif `project_profiles.targetWords` (somme des cibles `chapter_plans` en repli si non défini), `manuscript_events.qualifies_activity`, et les états éditoriaux persistés. Il réutilise `dailyGoal` et `localDateAt` ; il ne remplace pas le moteur de progression. Jours sans écrire = différence de dates dans le fuseau du projet ; aucune série ou programmation n’est inventée. Chapitre actif = dernier chapitre ayant une écriture effective enregistrée. Les connexions ne prouvent pas l’écriture.

Pas de notes privées dans ce lot ; tous les fils créés ici sont publics à l’auteur et à ses éditeurs affectés. Aucun achat, paiement, purge, notification, publication ou BAT automatique. Conservation illimitée au niveau applicatif, sans nouvelle politique commerciale ratifiée. L’outbox reste non distribuée. Les champs ont des limites techniques : commentaire/motif/citation 20 000 caractères, commande 128 Kio ; aucune troncature. Le document de revue est stocké par chapitre : les volumes extrêmes et limites de taille D1 restent à qualifier avant exploitation intensive. Pas de pagination d’historique dans ce lot de démonstration.

## Reproduction locale

Node 24, Go >=1.24 (base publiée), Chromium Playwright. Aucun changement de dépendances.

```sh
npm ci
# Configurer .env.local et .dev.vars selon README, même origine dans les deux.
# Ports isolés utilisés pour cette livraison : Next 3041, Worker 8841.
npm run db:migrate
npm test
npm run typecheck
npm run build
npx wrangler dev --ip 127.0.0.1 --port 8841 --inspector-port 9241
# second terminal
npm start -- --port 3041
# troisième terminal
npx playwright install chromium
TEST_BASE_URL=http://127.0.0.1:3041 node scripts/test-editorial-browser.mjs
```

Le script navigateur crée pour chaque largeur deux comptes fictifs `author-{largeur}-{timestamp}@example.test` et `editor-{largeur}-{timestamp}@example.test`, mot de passe de démonstration `Fictitious-password-2026!`, un livre, un chapitre et l’affectation D1 locale. Il n’envoie aucun courriel. Réserver une base locale à la recette. Les captures et le résultat JSON sont dans `test-results/editorial/`. Les tests Vitest utilisent une base temporaire indépendante, supprimée à la fin, et incluent un redémarrage du moteur.

L’intégration finale et la régression globale restent à Web ; la recette indépendante reste à Qualité. Aucun déploiement public effectué.

## Fichiers du lot

- `app/compte/page.tsx`
- `next-env.d.ts`
- `src/server/relay.ts`
- `src/worker/index.ts`
- `app/api/v1/chapters/[chapterId]/editorial/history/route.ts`
- `app/api/v1/chapters/[chapterId]/editorial/route.ts`
- `app/api/v1/editorial/route.ts`
- `app/editorial/editorial.css`
- `app/editorial/page.tsx`
- `app/editorial/workspace.tsx`
- `docs/editorial-integration.md`
- `migrations/0009_editorial.sql`
- `scripts/test-editorial-browser.mjs`
- `src/domain/editorial.ts`
- `src/server/editorial.ts`
- `tests/editorial.test.ts`
- `docs/editorial-validation.md` (rapport de recette).
