# Candidat éditeur riche — IGG-121

Base : `06d471e8af0f40a7cb8db1887102c5970d453827`, livraison IGG-118. Branche isolée : `feat/igg121-rich-editor`. Conception : [IGG-120](/IGG/issues/IGG-120#document-editeur-riche). Aucun déploiement autorisé dans ce lot ; la configuration Vercel désactive le déclenchement Git pour cette branche seulement ([documentation officielle](https://vercel.com/docs/project-configuration/git-configuration)). Les branches de livraison existantes restent intactes. La recette indépendante et l’accord de Regi restent préalables à une éventuelle production.

## Contrat et migration

Le document est `{version:1, doc:<arbre JSON>}`. Tiptap communautaire 3.35.2 gère sélection logique, composition, historique et commandes ; aucun service Tiptap ni abonnement. Paragraphes, titres 1–3, listes à trois niveaux maximum, citations, sauts de ligne ; gras, italique, souligné et liens http/https/mailto. Alignement de paragraphes/titres. Pas d’images, tableaux, HTML arbitraire ou styles libres. Limites : profondeur totale 12, 50 000 nœuds, texte 500 000 caractères, JSON 1 500 000 caractères ; plafond HTTP existant de 2 Mio. Une transaction hors schéma est refusée avant de modifier le document ; message explicite.

`0015_rich_document.sql` ajoute `rich_document` nullable aux chapitres, mutations et révisions. Aucun texte ni historique existant n’est réécrit. Un ancien chapitre est importé paresseusement en paragraphes, un par LF ; accents, CR, espaces, tabulations et lignes vides sont conservés sans interprétation Markdown. Les copies locales anciennes restent lisibles. Un brouillon incompatible bloque l’édition et peut être exporté octet pour octet ; il faut exporter cette copie avant de choisir explicitement la version serveur.

L’API accepte le champ facultatif `richDocument`, valide le schéma et exige que son texte canonique soit exactement `content`. La même transaction SQL protège identité, révision, quota, document, historique, reçu et événements. Les nouvelles commandes incluent le document dans l’empreinte ; les anciennes gardent leur empreinte pour les reprises déjà confirmées. Un ancien client tentant une nouvelle écriture sans document sur un chapitre enrichi reçoit 409 ; son brouillon doit être comparé et migré, jamais écrasé implicitement. Cette garde ne révèle pas les chapitres d’un autre auteur (404).

Texte canonique : contenu des nœuds texte dans l’ordre ; LF entre blocs et pour les sauts de ligne ; aucune balise, URL de destination ou numérotation générée. Le compteur `whitespace-v1` reste inchangé pour préserver quotas et résultats historiques. Formatage seul : aucun mot ni activité d’écriture ajoutés. Les deux acquis existants sont conservés, sans nouvelle récompense. Les changements de révision rendent la validation éditoriale antérieure périmée, y compris à texte identique.

`pendingContent` et `pendingRichDocument` figent ensemble la commande en vol ; `content` et `richDocument` restent modifiables pendant l’envoi. Une réponse ancienne ne confirme pas une mise en forme plus récente. Session par onglet puis secours local partagé, comparaison et export conservent les protections d’IGG-111. Le moteur d’édition n’est resynchronisé que lors d’un chargement, d’une restauration ou d’un choix explicite : ni une frappe ni un reçu ne réinitialisent sa sélection ou son historique.

## Interface et exports

Barre accessible avec entrée Tab sur Style, flèches gauche/droite et Home/End entre contrôles, Tab vers le manuscrit. Les menus natifs utilisent haut/bas ; commandes primaires et panneau Plus mobile. Ctrl/Cmd+B/I/U, annuler/rétablir ; Ctrl/Cmd+Home/End dans l’éditeur utilisent les positions logiques. La sélection mixte des marques est annoncée. Le dialogue de lien conserve la sélection et permet texte, URL, retrait et annulation. Le collage passe par un DOM inerte nettoyé puis par le schéma fermé ; le rendu React est construit uniquement à partir de la liste autorisée.

Concentration conserve le même éditeur et rend le reste de l’espace inerte ; sortie explicite ou Échap avec retour du focus. Boutons, champs une ligne et déclencheurs sont pill ; les zones multiligne et contenus de menus restent rectangulaires arrondis. Progrès confirmés et acquis restent visibles au bureau ; mobile affiche le total et conserve les acquis dans Planning et progression. Reprise bienveillante, aucune célébration non traçable, animation supprimée sous mouvement réduit.

Export texte exact, export JSON `chapitre-riche-v1.json`. Ce JSON contient la structure complète et se réinjecte via la commande API validée avec une nouvelle intention et la révision courante ; aucune interface d’import, export DOCX/PDF ou fusion automatique n’est promise. Relecture mise en forme à côté d’une vue textuelle explicitement nommée pour sélectionner les ancrages Unicode existants. Les ancrages ne sont pas des offsets DOM ; une sélection dans le rendu riche ne crée pas directement un commentaire.

## Reproduction locale

Node 24, Go >=1.24 sur PATH, navigateur Chromium Playwright et bibliothèques système requises. Aucun identifiant de production nécessaire.

1. Cloner la branche ou le bundle livré, `npm ci`.
2. Copier `.env.example` vers `.env.local` et `.dev.vars.example` vers `.dev.vars`. Générer deux secrets **locaux fictifs** distincts de 32 caractères minimum. Mettre la même valeur de service dans `ATELIER_SERVICE_TOKEN` et `SERVICE_TOKEN`, l’autre dans `BETTER_AUTH_SECRET`.
3. Choisir la même origine dans `ATELIER_PUBLIC_ORIGIN` et `PUBLIC_ORIGIN`, par exemple `http://127.0.0.1:3021`. `ATELIER_WORKER_URL=http://127.0.0.1:8791`.
4. `npm run db:migrate` (local uniquement), puis `npx wrangler dev --ip 127.0.0.1 --port 8791 --local` dans un terminal ; `npm run dev -- --port 3021` dans un autre. Aucun binding remote configuré.
5. `npm test`, `npm run build`, `npm run typecheck`, `git diff --check`.
6. Si Chromium manque : `npx playwright install chromium` (téléchargement local). Puis `TEST_BASE_URL=http://127.0.0.1:3021 node scripts/test-rich-editor-live.mjs`, `test-tab-drafts-live.mjs`, `test-usage-live.mjs`, `test-author-ux.mjs` avec les mêmes variables. `PLAYWRIGHT_BROWSERS_PATH` peut pointer vers une installation existante ; `TEST_SCREENSHOTS_DIR` choisit les captures.

Les trois scripts `*-live` ci-dessus utilisent de vraies API locales et uniquement des comptes fictifs. `test-author-ux.mjs` contrôle aussi les pannes avec des réponses simulées ; il ne prouve pas une intégration de production. Les helpers de saisie pilotent le clavier de l’éditeur : le remplacement DOM brut d’un textarea n’est pas une saisie ProseMirror. Le dossier de preuves Paperclip donne les sorties, captures, dates et limites du candidat exact.

## Retour arrière

Avant toute production : sauvegarde D1 vérifiée, export texte et JSON des brouillons de chaque onglet, recette indépendante et accord de Regi. Ordre technique : migration additive, API compatible, puis frontend riche ; ne pas activer le frontend riche sur l’ancienne API. Aucune de ces opérations distantes n’a été exécutée ici.

Retour recommandé : rétablir le frontend `06d471e8` et **conserver la nouvelle API et la migration additive**. Les textes restent lisibles ; les anciennes commandes confirmées restent rejouables. Les chapitres déjà enrichis sont protégés contre l’écriture de l’ancien client (409). Les chapitres non enrichis restent modifiables. Pour un retour complet en écriture, prévoir une conversion explicite après export/vérification de toutes les structures et variantes ; ne pas supprimer automatiquement les colonnes ni les documents. Restaurer l’ancien Worker sur la nouvelle base conserve la garde SQL, donc ne rétablit pas implicitement l’écriture des chapitres enrichis. Aucun rollback destructif fourni ou exécuté.

## Limites de recette

Essais automatisés Chromium local, fenêtres 320×740, 390×844, bureau, faible hauteur ; ce ne sont ni des tests physiques iOS/Android, ni des essais utilisateurs, lecteur d’écran, dictée, IME matériel ou zoom natif 200/400 %. Historique annuler/rétablir de session uniquement ; pas de restauration de cet historique après recharge. La fermeture définitive de plusieurs onglets peut perdre leurs variantes : exporter chacune avant fermeture, comme dans la version approuvée. La capacité à donner envie de revenir reste à valider avec des auteurs humains.
