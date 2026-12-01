import { NavLink } from 'react-router-dom'
import { IcAccueil, IcBudget, IcEpargne, IcInvestir, IcObjectifs, IcReglages } from './Icones'

const LIENS = [
  { vers: '/', libelle: 'Accueil', Icone: IcAccueil },
  { vers: '/epargne', libelle: 'Épargne', Icone: IcEpargne },
  { vers: '/investissements', libelle: 'Investir', Icone: IcInvestir },
  { vers: '/budget', libelle: 'Dépenses', Icone: IcBudget },
  { vers: '/objectifs', libelle: 'Objectifs', Icone: IcObjectifs },
]

/** Pilule flottante en bas sur téléphone. */
export function NavMobile() {
  return (
    <nav aria-label="Navigation principale" className="min-[900px]:hidden fixed inset-x-0 bottom-0 z-30 flex justify-center pb-safe pointer-events-none">
      <div className="pointer-events-auto flex gap-1 p-1.5 rounded-full bg-carte/95 backdrop-blur border border-ligne shadow-lg shadow-black/40">
        {LIENS.map(({ vers, libelle, Icone }) => (
          <NavLink
            key={vers}
            to={vers}
            end={vers === '/'}
            aria-label={libelle}
            className={({ isActive }) =>
              `w-[52px] h-12 rounded-full flex items-center justify-center transition-colors ${
                isActive ? 'bg-menthe text-fond' : 'text-doux active:bg-ligne'
              }`
            }
          >
            <Icone />
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

/** Menu latéral sur ordinateur. */
export function NavOrdi() {
  return (
    <nav aria-label="Navigation principale" className="hidden min-[900px]:flex flex-col gap-1 w-56 shrink-0 sticky top-0 h-screen p-5 border-r border-ligne">
      <div className="font-titre font-bold text-xl mb-6 px-3">Patrimoine</div>
      {[...LIENS, { vers: '/reglages', libelle: 'Réglages', Icone: IcReglages }].map(({ vers, libelle, Icone }) => (
        <NavLink
          key={vers}
          to={vers}
          end={vers === '/'}
          className={({ isActive }) =>
            `flex items-center gap-3 h-11 px-3 rounded-xl text-sm font-medium transition-colors ${
              isActive ? 'bg-carte text-menthe' : 'text-doux hover:bg-carte hover:text-texte'
            }`
          }
        >
          <Icone taille={20} />
          {libelle}
        </NavLink>
      ))}
    </nav>
  )
}
