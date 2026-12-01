import { NavLink } from 'react-router-dom'
import { useAjoutRapide } from './AjoutRapide'
import { IcAccueil, IcBudget, IcEpargne, IcInvestir, IcObjectifs, IcPlus, IcReglages, IcCalendrier } from './Icones'

const GAUCHE = [
  { vers: '/', libelle: 'Accueil', Icone: IcAccueil },
  { vers: '/epargne', libelle: 'Épargne', Icone: IcEpargne },
]
const DROITE = [
  { vers: '/depenses', libelle: 'Dépenses', Icone: IcBudget },
  { vers: '/budget', libelle: 'Budget', Icone: IcCalendrier },
]

const Lien = ({ vers, libelle, Icone }: (typeof GAUCHE)[number]) => (
  <NavLink
    to={vers}
    end={vers === '/'}
    aria-label={libelle}
    className={({ isActive }) => `w-[56px] h-12 rounded-full flex flex-col items-center justify-center gap-0.5 transition-colors ${isActive ? 'text-menthe' : 'text-doux active:bg-ligne'}`}
  >
    <Icone taille={21} />
    <span className="text-[10px] font-semibold">{libelle}</span>
  </NavLink>
)

/** Barre flottante en bas sur téléphone, avec le bouton d'ajout au centre. */
export function NavMobile() {
  const { ouvrir } = useAjoutRapide()
  return (
    <nav aria-label="Navigation principale" className="min-[900px]:hidden fixed inset-x-0 bottom-0 z-30 flex justify-center pb-safe pointer-events-none">
      <div className="pointer-events-auto flex items-center gap-1 p-1.5 rounded-full bg-carte/95 backdrop-blur border border-ligne shadow-lg shadow-black/40">
        {GAUCHE.map((l) => (
          <Lien key={l.vers} {...l} />
        ))}
        <button type="button" onClick={ouvrir} aria-label="Ajouter une dépense" className="w-[64px] h-12 rounded-full bg-menthe text-fond flex items-center justify-center active:scale-95 transition-transform">
          <IcPlus taille={26} strokeWidth={2.6} />
        </button>
        {DROITE.map((l) => (
          <Lien key={l.vers} {...l} />
        ))}
      </div>
    </nav>
  )
}

/** Menu latéral sur ordinateur. */
export function NavOrdi() {
  const { ouvrir } = useAjoutRapide()
  const liens = [
    ...GAUCHE,
    ...DROITE,
    { vers: '/investissements', libelle: 'Investissements', Icone: IcInvestir },
    { vers: '/objectifs', libelle: 'Objectifs', Icone: IcObjectifs },
    { vers: '/reglages', libelle: 'Réglages', Icone: IcReglages },
  ]
  return (
    <nav aria-label="Navigation principale" className="hidden min-[900px]:flex flex-col gap-1 w-56 shrink-0 sticky top-0 h-screen p-5 border-r border-ligne">
      <div className="font-titre font-bold text-xl mb-4 px-3">Patrimoine</div>
      <button type="button" onClick={ouvrir} className="h-11 mb-3 rounded-xl bg-menthe text-fond font-semibold text-sm flex items-center justify-center gap-2">
        <IcPlus taille={18} /> Ajouter une dépense
      </button>
      {liens.map(({ vers, libelle, Icone }) => (
        <NavLink
          key={vers}
          to={vers}
          end={vers === '/'}
          className={({ isActive }) => `flex items-center gap-3 h-11 px-3 rounded-xl text-sm font-medium transition-colors ${isActive ? 'bg-carte text-menthe' : 'text-doux hover:bg-carte hover:text-texte'}`}
        >
          <Icone taille={20} />
          {libelle}
        </NavLink>
      ))}
    </nav>
  )
}
