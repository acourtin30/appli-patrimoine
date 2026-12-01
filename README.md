# Mon patrimoine

Appli personnelle de suivi du patrimoine, de l’épargne et du budget, inspirée de Finary.
Usage perso, non commercial.

**Appli en ligne :** https://acourtin30.github.io/appli-patrimoine/

## Principe

- Application web installable (PWA) : sur iPhone, ouvrir le lien dans Safari › Partager › « Sur l’écran d’accueil ».
- Fonctionne hors ligne. **Toutes les données restent sur l’appareil** (IndexedDB) : rien n’est envoyé sur Internet, rien n’est stocké sur GitHub.
- Sauvegardes : Réglages › Exporter (fichier JSON daté) et Importer (fusion ou remplacement).

## Avancement

- [x] Soirée 1 : base, navigation, Vue globale, Épargne, sauvegardes
- [x] Soirée 2 : imports Banque Postale (PDF), Trade Republic (PDF) et Dime (CSV), page Dépenses avec catégories et classement automatique, livrets avec versements/retraits et courbe
- [x] Soirée 3 : saisie rapide (bouton +), Budget prévisionnel (entrées, charges fixes, épargne, enveloppes), camembert sur l’accueil
- [x] Soirée 4 : Investissements (PEA, CTO… positions, PRU, plus-value, stratégie, import PDF Trade Republic), Dépenses par enveloppes, charges fixes dans Budget
- [ ] Soirée 5 : Objectifs et projections, Bilans

## Développement

```bash
npm install
npm run dev      # serveur local
npm run build    # version de production dans dist/
```

Stack : React + Vite + TypeScript, Tailwind, Dexie (IndexedDB), Recharts, vite-plugin-pwa.
Chaque `git push` sur `main` met l’appli en ligne automatiquement (GitHub Actions › GitHub Pages).

Ne jamais ajouter de vraies données au dépôt : les fichiers `.csv`, `.pdf` et `patrimoine-*.json` sont ignorés par Git.
