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
import Investissements from './pages/Investissements'
import EnveloppeInvest from './pages/EnveloppeInvest'
import { FournisseurAjoutRapide } from './components/AjoutRapide'
import Reglages from './pages/Reglages'
import { IcObjectifs, IcSimulation } from './components/Icones'
import { Verrou } from './components/Verrou'

export default function App() {
  return (
    <Verrou>
    <FournisseurMasque>
      <HashRouter>
        <FournisseurAjoutRapide>
        {/* Bande opaque sous la barre d'état (voir .bande-haut dans index.css) : évite le flou d'iOS 26 en haut de l'écran. */}
        <div aria-hidden="true" className="bande-haut" />
        <div className="flex min-h-screen">
          <NavOrdi />
          <main className="flex-1 min-w-0">
            <div className="max-w-[1100px] mx-auto px-5 pt-safe pt-app pb-32 min-[900px]:px-10 min-[900px]:pt-8 min-[900px]:pb-12">
              <Routes>
                <Route path="/" element={<Accueil />} />
                <Route path="/epargne" element={<Epargne />} />
                <Route path="/epargne/:id" element={<Livret />} />
                <Route path="/investissements" element={<Investissements />} />
                <Route path="/investissements/:id" element={<EnveloppeInvest />} />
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
                <Route
                  path="/simulations"
                  element={
                    <Bientot
                      titre="Simulations"
                      couleur="#FB923C"
                      Icone={IcSimulation}
                      etape="prochaine étape"
                      texte="Simule tes projets : intérêts composés, rente à 45–50 ans, achat immobilier, installation du cabinet."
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
    </Verrou>
  )
}
