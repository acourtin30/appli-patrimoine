# Notes pour reprendre le projet

Appli personnelle de patrimoine et de budget (type Finary) d'Alexandre. Usage perso, non commercial.
En ligne : https://acourtin30.github.io/appli-patrimoine/ — chaque `git push` sur `main` redéploie (GitHub Actions › Pages).

## Règles

- **Données 100 % locales** : IndexedDB via Dexie, aucun serveur, aucune API bancaire. Ne jamais committer de vraies données (`.csv`, `.pdf`, `patrimoine-*.json` sont dans `.gitignore`).
- Téléphone d'abord (iPhone, PWA installée depuis Safari), puis ordi (≥ 900 px : menu latéral).
- Interface en français, montants en euros, code et noms de variables en français.
- Direction artistique sombre : fond `#0B1120`, cartes `#131B2E`, bordures `#1E293B`, texte `#F8FAFC` / `#94A3B8`, accent menthe `#5EEAD4`. Couleurs par domaine : épargne `#5EEAD4`, investissements `#38BDF8`, dépenses corail `#FF8A7A` (fond `#2B1817`, texte doux `#E7B8B1`), objectifs `#A78BFA`. Polices Space Grotesk (titres, montants) et Inter. Cartes arrondies 24–28 px, emojis pour les catégories. Panneaux de création : un choix en grandes tuiles colorées (`TuilesChoix`, `GrilleCategories`) plutôt qu'une rangée de pastilles. Style apprécié : fond en dégradé de la couleur du domaine vers `#131B2E` + contour fin de la même couleur (épargne, investissements, dépenses, budget).
- Toute modification de schéma : nouvelle `version()` Dexie dans `src/db.ts`, et ajouter la table à `TABLES_SYNCHRO` si elle doit être sauvegardée.
- Chaque élément synchronisé a `id`, `updatedAt`, `deleted?` (suppression douce) : la fusion des sauvegardes garde la version la plus récente.

## Code de verrouillage

Verrou d'écran, pas un chiffrement. Empreinte PBKDF2 + sel dans `localStorage` (clés `patrimoine-code*`), donc jamais dans les sauvegardes JSON. Deux options indépendantes : code à l'ouverture (`Verrou`, redemandé après 30 s hors de l'appli, rien n'est rendu tant que c'est verrouillé) et code pour afficher les montants (l'appli s'ouvre masquée, `FournisseurMasque`). Pause croissante après 5 erreurs. Désactiver ou changer exige le code actuel. Code oublié = supprimer l'appli (données perdues sans sauvegarde).

## Stack

React + Vite + TypeScript, Tailwind v4 (`@theme` dans `src/index.css`), Dexie + dexie-react-hooks, Recharts, vite-plugin-pwa, pdfjs-dist (chargé à la demande), HashRouter. `npm run build` vérifie les types.

## Organisation

| Onglet | Fichier | Contenu |
| --- | --- | --- |
| Accueil | `pages/Accueil.tsx` | Patrimoine net (épargne + investissements), courbe, camembert (pastille couleur + emoji, toucher une part ou une ligne la met en avant), 6 tuiles dans l'ordre des onglets : Épargne, Investissements, Dépenses, Budget du mois, puis Objectifs et Simulations ; bouton + flottant corail = saisie rapide d'une dépense (`useAjoutRapide`) |
| Épargne | `pages/Epargne.tsx`, `pages/Livret.tsx`, `epargne.ts` | « Épargne disponible » : livrets + comptes annexes (types `livret`, `courant`, `plateforme`, cf. `estEpargne`, comptés aussi dans le patrimoine net et le camembert). Chaque compte a sa couleur (`couleur` choisie ou `couleursComptes`, palette `PALETTE_EPARGNE` distincte des enveloppes d'investissement) et son emoji (`emoji` choisi dans la grille ou tapé librement au clavier, `premierEmoji`, sinon `emojiCompte`) ; cartes teintées, barre de répartition, sections Livrets / Comptes. Versements/retraits (+/−), courbe, mise à jour par relevé PDF |
| Investir | `pages/Investissements.tsx`, `pages/EnveloppeInvest.tsx` | Enveloppes PEA/CTO/AV/PER/Crypto, positions, PRU, plus-value, stratégie (cibles), courbes, cours saisis à la main. Enveloppe Crypto : mise en forme dédiée (`crypto.ts` : pastille couleur par crypto, quantités en BTC/SOL à 8 décimales, « 1 BTC = … », bloc fiscal ventes de l'année vs seuil 305 € et flat tax 31,4 %, rappel 3916-bis pour plateforme étrangère, bouton Importer) |
| Dépenses | `pages/Depenses.tsx` | Dépenses du quotidien (catégories de type `depense`) rangées par enveloppes, bouton + flottant (saisie rapide façon Dime) |
| Budget | `pages/Budget.tsx`, `budget.ts` | Entrées fixes, charges fixes, épargne, enveloppes variables ; validité par mois (`debut`, `fin`, `exceptions`) avec choix « ce mois-ci / et les suivants / tous les mois ». Chaque groupe a sa couleur, son fond teinté et son emoji (`GROUPES`) : entrées vert `#4ADE80` (+), fixes rose `#FB7185`, épargne bleu `#38BDF8`, variables ambre `#FBBF24` (−) ; barre de répartition des entrées en haut |
| Objectifs | `pages/Objectifs.tsx`, `objectifs.ts`, `components/Note.tsx`, `components/ChoixEmoji.tsx`, `components/TuilesChoix.tsx` | Table `objectifs` (Dexie v5, synchronisée). **Appli partagée avec des amis : aucun texte, exemple ou placeholder personnel à Alexandre.** Un objectif `principal`, au choix (tuiles) : « Vivre de mes placements » (`mode: 'rente'`, revenu mensuel → capital = rente × 12 / retrait), « Patrimoine à atteindre » ou « Grand projet » (`mode: 'capital'`, montant). Année visée (`anneeVisee`, ou ancien `ageVise` + naissance via `anneeVisee()`), année de naissance facultative (affiche les âges), taux unique (5 %), retrait (4 %), épargne mensuelle (sinon budget). Calcule l'année/âge atteint au rythme actuel, l'effort pour l'année visée, courbe par année. Note « Mon plan ». Objectifs `secondaire` (étapes, modèles en tuiles) : montant, date, emoji/couleur (repliés dans « Personnaliser »), note, `ordre` (↑↓), `sources` `c:<id>` / `e:<id>` en entier ou pour une part. `suivreObjectifs` sert l'épargne par priorité → 🟢/🟠/🔴. Note : `# titre`, `- puce`, `[ ]`/`[x]` cochable. Tuile accueil : âge ou année projetés |
| Simulations | `pages/Simulations.tsx`, `pages/SimulationPea.tsx`, `pages/SimulationAvancee.tsx`, `simulations.ts`, `components/Simulation.tsx` | Orange `#FB923C`. Accueil des simulateurs en grandes tuiles (immo et entreprise « bientôt ») + « Mes scénarios » (table `simulations`, Dexie v6, synchronisée : `nom`, `type` `pea`/`avancee`, `params`). Routes `/simulations/pea[/:id]`, `/simulations/avancee[/:id]` (`useScenario` charge le scénario, enregistrer / comme nouveau / supprimer). **PEA** : même calcul que le premier simulateur d'Alexandre (versements en début de mois, net = brut − 18,6 % des gains, Livret A comparé, hors frais), alerte plafond 150 000 €. **Avancé** : frais, inflation, hausse des versements, fiscalité en tuiles (PEA, CTO 31,4 %, AV > 8 ans 7,5 %/12,8 % + 17,2 % après abattement 4 600/9 200 €, livret, aucune), mode « Fourchette » = 1 000 tirages log-normaux à graine fixe (10e/50e/90e centiles, risque de finir sous le versé). Valeurs d'exemple au départ ; « Partir de mes chiffres » lit les enveloppes/livrets et l'épargne mensuelle (objectif sinon budget). « Utiliser pour mon objectif » écrit `taux` (après frais) et `epargneMensuelle` dans l'objectif principal après confirmation. Taux réglementaires en constantes en tête de `simulations.ts` (Livret A 1,7 % jusqu'au 31/01/2027, plafond 22 950 € qui va changer) |
| Réglages | `pages/Reglages.tsx`, `backup.ts`, `code.ts`, `components/Verrou.tsx`, `components/SaisieCode.tsx` | Prénom, export/import JSON (fusion ou remplacement), carte Sécurité : code à 4 ou 6 chiffres (voir ci-dessous) |

Catégories (`categories.ts`) : types `depense` (quotidien), `fixe` (charges fixes), `revenu`, `transfert` (mis à part). Classement par mots-clés (le mot-clé doit commencer un mot ; le plus tôt dans le libellé gagne), puis code commerçant MCC, catégories par défaut à id fixe.

Espèces d'une enveloppe (`bilanEnveloppe`) : suivies seulement s'il existe au moins un dépôt ou retrait et que `especesExternes` est faux. Sinon on suit l'investi (achats − ventes) : une enveloppe créée à la main sans dépôt ne doit jamais afficher une caisse négative. `Bilan.especesSuivies` pilote l'affichage (Dépôts/Liquidités vs Investi). Les courbes (`Courbe`, `GraphiquePerf`) ont un axe du temps réel (`XAxis` numérique sur la date).

## Imports (`src/imports/`)

- `banquePostale.ts` : PDF Banque Postale (opérations du CCP, mouvements et soldes des livrets).
- `tradeRepublic.ts` : PDF Trade Republic (sections compte courant / PEA, ordres avec ISIN et quantité).
- `tradeRepublicCsv.ts` : export CSV Trade Republic (`account_type` PEA/DEFAULT ; montant net = amount + fee + tax ; virements internes repérés par IBAN utilisé dans les deux sens).
- `dime.ts` : export CSV Dime.
- `kraken.ts` : export CSV Kraken « Spot trades » (achats/ventes en EUR seulement, paires `XXBTZEUR` / `BTC/EUR` / `SOLEUR` normalisées, symbole rangé dans `isin`). Pas de dépôts dans ce fichier : l'enveloppe Crypto Kraken a `especesExternes` (investi = achats − ventes). Fichier sans ligne → message clair.
- `capture.ts` : capture d'écran d'un ordre (Kraken, Trade Republic…) lue sur l'appareil par tesseract.js (modèle `fra`), bouton « 📷 Remplir depuis une capture » dans `PanneauTransaction` : pré-remplit type, actif, quantité, prix, frais, date, et signale un écart avec le total lu. Moteur et modèle copiés dans `public/tesseract` par `scripts/copier-ocr.mjs` (prebuild/predev, dossier ignoré par git), exclus du précache PWA mais gardés en cache après le premier usage. Aucun CDN.
- `importer.ts` : anti-doublon (Trade Republic : date + montant, commun au PDF et au CSV), rapprochement Dime/saisie rapide ↔ banque (±1 € ou 2 %, ±3 jours, jamais avec un prélèvement ou un virement interne), livrets, investissements (`invest.ts` › `appliquerInvest`).

## Tester

Le plus fiable : `npm run build && npx vite preview`, puis un script Playwright (Chrome est dans `/usr/bin/google-chrome`) qui importe les fichiers fournis par Alexandre et prend des captures à 390×844. Ne jamais mettre ses fichiers dans le dépôt.

## Idées en attente

- Simulations à venir : achat immobilier, création d'entreprise (cabinet). Mettre à jour le taux et le plafond du Livret A en février 2027.
- Barre d'état iPhone : iOS 26 floute la zone sous l'heure (un peu au-delà de la barre d'état). Bande fixe opaque `.bande-haut` + `.pt-app` (`index.css`, appli installée seulement, safe-area + 8 / + 14 px). Alexandre trouvait trop bas à + 44 px : garder l'en-tête à hauteur de Trade Republic.
- Récupération automatique des cours de bourse (optionnelle, service gratuit à trouver).
- Crédits et dettes dans le patrimoine net.

## Mise en page

Rien ne doit défiler horizontalement (`overflow-x: hidden` sur html, `clip` sur body et #root, coupé aussi dans `Panneau`). Ne jamais remettre `hidden` sur body : avec `overscroll-behavior-y: none`, le défilement au doigt est bloqué sur Android (vérifié avec un geste tactile Playwright, appareil Pixel 7). Sur iPhone, `input[type=date]` a une largeur minimale : il est contraint dans `index.css` ; dans une grille, garder `min-w-0` sur les cellules.

## Style du code

Guillemets simples, pas de point-virgule, lignes longues (≈ 200). Si besoin de reformater : `npx prettier@3 --single-quote --no-semi --print-width 200 --write <fichiers>` (jamais Prettier sans ces options : il n'y a pas de fichier de configuration).
