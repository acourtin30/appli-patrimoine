import { HashRouter, Route, Routes } from 'react-router-dom'
import { FournisseurMasque } from './components/Montant'
import { NavMobile, NavOrdi } from './components/Navigation'
import Accueil from './pages/Accueil'
import Bientot from './pages/Bientot'
import Epargne from './pages/Epargne'
import Depenses from './pages/Depenses'
import Categories from './pages/Categories'
import Livret from './pages/Livret'
import Budget from './pages/Budget'
import { FournisseurAjoutRapide } from './components/AjoutRapide'
import Reglages from './pages/Reglages'
import { IcInvestir, IcObjectifs } from './components/Icones'

export default function App() {
  return (
    <FournisseurMasque>
      <HashRouter>
        <FournisseurAjoutRapide>
        <div className="flex min-h-screen">
          <NavOrdi />
          <main className="flex-1 min-w-0">
            <div className="max-w-[1100px] mx-auto px-5 pt-safe pb-32 min-[900px]:px-10 min-[900px]:pt-8 min-[900px]:pb-12">
              <Routes>
                <Route path="/" element={<Accueil />} />
                <Route path="/epargne" element={<Epargne />} />
                <Route path="/epargne/:id" element={<Livret />} />
                <Route
                  path="/investissements"
                  element={
                    <Bientot
                      titre="Investissements"
                      couleur="#38BDF8"
                      Icone={IcInvestir}
                      etape="soirée 4"
                      texte="Un onglet par enveloppe (PEA, CTO, assurance-vie, crypto…) avec tes lignes, leur valeur et ta plus-value."
                    />
                  }
                />
                <Route path="/depenses" element={<Depenses />} />
                <Route path="/budget" element={<Budget />} />
                <Route path="/categories" element={<Categories />} />
                <Route
                  path="/objectifs"
                  element={
                    <Bientot
                      titre="Objectifs"
                      couleur="#A78BFA"
                      Icone={IcObjectifs}
                      etape="soirée 5"
                      texte="Tes objectifs avec leur progression, et un simulateur pour voir ce que donne ton épargne sur 1 à 30 ans."
                    />
                  }
                />
                <Route path="/reglages" element={<Reglages />} />
                <Route path="*" element={<Accueil />} />
              </Routes>
            </div>
          </main>
        </div>
        <NavMobile />
        </FournisseurAjoutRapide>
      </HashRouter>
    </FournisseurMasque>
  )
}
