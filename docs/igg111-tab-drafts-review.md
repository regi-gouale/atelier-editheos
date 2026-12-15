# IGG-111 — correction des brouillons entre onglets

Base : `cf35bfb45a5c81abe1a814242ea47d6dc896305c`.
Branche locale : `fix/igg111-tab-drafts`. SHA exact dans le rapport Paperclip et le bundle livré.
Contrôle indépendant existant : IGG-116. Aucune fusion, aucun push, aucun déploiement.

## Correction

Chaque saisie et chaque changement de commande est copié dans `sessionStorage` avant l’écriture du secours partagé `localStorage`. À la recharge, la copie de l’onglet est prioritaire. La confirmation de A peut donc actualiser le secours partagé sans remplacer la saisie propre à B. Le format existant, la validation stricte, les identifiants idempotents, les révisions serveur et les API ne changent pas. Une erreur de stockage conserve l’alerte et les commandes de copie/export.

L’aide précise d’exporter les textes différents avant fermeture des onglets. La copie de session protège les rechargements de l’onglet ; elle n’est pas une archive de toutes les variantes après fermeture définitive. Le secours partagé garde la dernière copie écrite. La fermeture complète du navigateur, les appareils physiques et les utilisateurs réels ne sont pas qualifiés par ces tests.

## Relecture locale

Dans un clone contenant la base ci-dessus, récupérer le bundle fourni sur IGG-111 :

```sh
git bundle verify /chemin/igg111-tab-drafts.bundle
git fetch /chemin/igg111-tab-drafts.bundle fix/igg111-tab-drafts
git switch -c review/igg111-tab-drafts FETCH_HEAD
git diff cf35bfb45a5c81abe1a814242ea47d6dc896305c..HEAD -- app/compte/chapter-editor.tsx
```

Pour le serveur Next et Worker/D1 local, reprendre les instructions de `docs/igg111-review.md`, origines **http://127.0.0.1:3011**, ports 3011 et 8787, Node 24, Go >=1.24, compte fictif. Aucun tunnel ni accès de production nécessaire. Les variables locales existantes doivent utiliser cette origine dans `.env.local` et `.dev.vars`. Ne pas communiquer les secrets.

```sh
npm test
npm run build
npm run typecheck
# Next et Worker démarrés selon docs/igg111-review.md :
TEST_BASE_URL=http://127.0.0.1:3011 node scripts/test-tab-drafts-live.mjs
TEST_BASE_URL=http://127.0.0.1:3011 node scripts/test-author-ux.mjs
TEST_BASE_URL=http://127.0.0.1:3011 node scripts/test-usage-browser.mjs
TEST_BASE_URL=http://127.0.0.1:3011 node scripts/test-ux-resume.mjs
```

Chromium doit être disponible pour Playwright ; `PLAYWRIGHT_BROWSERS_PATH` peut pointer vers une installation existante (`/tmp/igg111-browsers` dans l’espace de travail). Les outils de compilation et tests ouvrent des sockets locales : le confinement réseau initial les refusait ; l’exécution locale autorisée a permis de les lancer. Le premier échec de build persistait dans le cache Turbopack : arrêt de Next, déplacement de `.next` dans `/tmp`, puis build propre réussi sans changement de configuration.

## Reproduction avant/après

Le nouveau script crée un compte, un livre et un chapitre fictifs via les vraies API. A et B partagent le même contexte navigateur et les cookies. Il effectue le POST réel, obtient HTTP 200 après écriture dans D1 et retarde uniquement la livraison de cette réponse à A. A saisit une suite, B saisit un texte distinct, puis le script libère la réponse.

Avant correction, le test échoue après recharge de B : attendu `Formulation distincte de B.\n\nÉléphant — fin.  `, obtenu `Été.\n\nTexte envoyé par A.\nSuite récente de A.`. La lecture serveur confirme seulement `Été.\n\nTexte envoyé par A.`.

Après correction, le script vérifie :

1. HTTP 200 réel retenu et version serveur égale au texte envoyé.
2. Deux brouillons exacts après recharge B/A puis A/B.
3. Deux exports exacts, accents, lignes vides et espaces finaux inclus.
4. Tentative d’envoi de B sur révision périmée refusée, texte conservé après recharge, serveur inchangé.
5. Réponse 200 réelle perdue : reprise après recharge avec même identifiant, même révision attendue et même texte envoyé ; aucune révision supplémentaire ; saisie plus récente et B conservés.
6. Lecture des anciens brouillons localStorage et sessionStorage sans `pendingContent`.
7. Reprise d’une ancienne commande sans `pendingContent`, nettoyage de la session confirmée et conservation de B.

Les autres suites couvrent notamment l’indisponibilité du stockage et le secours export/copie. Les résultats exacts et journaux sont joints au rapport Paperclip. Aucun test physique, utilisateur, lecteur d’écran ni zoom natif n’est revendiqué. IGG-116 conserve l’acceptation indépendante ; toute publication exigerait la validation préalable de Régi.

## Résultats du candidat

69/69 tests métier, 13/13 scénarios UX, 14/14 scénarios de régression et reprise à 320/390/1280 passent. Les sept contrôles du nouveau parcours réel passent en développement puis sur le build final. `npm run build`, `npm run typecheck` et `git diff --check` passent.
