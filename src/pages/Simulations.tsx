import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { db, type Simulation } from '../db'
import { euros } from '../format'
import { Montant, useMasque } from '../components/Montant'
import { Page } from '../components/ui'
import { ORANGE } from '../components/Simulation'
import { AVANCE_DEFAUT, FISCALITES, PEA_DEFAUT, simulerAvance, simulerPea, type ParamsAvance, type ParamsPea } from '../simulations'

const SIMULATEURS = [
  { vers: '/simulations/pea', emoji: '📈', nom: 'Épargne PEA', texte: 'Ce que devient ton épargne, net d’impôts', couleur: '#38BDF8' },
  { vers: '/simulations/avancee', emoji: '🧮', nom: 'Intérêts composés', texte: 'Fiscalité, frais, inflation, fourchette de marché', couleur: ORANGE },
  { emoji: '🏠', nom: 'Achat immobilier', texte: 'Bientôt', couleur: '#5EEAD4' },
  { emoji: '🩺', nom: 'Création d’entreprise', texte: 'Bientôt', couleur: '#A78BFA' },
]

export default function Simulations() {
  const scenarios = useLiveQuery(() => db.simulations.filter((s) => !s.deleted).toArray(), [])
  const tries = useMemo(() => [...(scenarios ?? [])].sort((a, b) => b.updatedAt - a.updatedAt), [scenarios])

  return (
    <Page titre="Simulations" retour>
      <div className="grid grid-cols-2 gap-3">
        {SIMULATEURS.map((s) => {
          const contenu = (
            <>
              <span className="w-11 h-11 rounded-[14px] flex items-center justify-center text-[24px]" style={{ background: `${s.couleur}2E` }} aria-hidden="true">
                {s.emoji}
              </span>
              <span className="flex flex-col gap-0.5">
                <span className="font-titre font-bold text-[16px] leading-tight">{s.nom}</span>
                <span className="text-[12px] text-doux leading-snug">{s.texte}</span>
              </span>
            </>
          )
          const classe = 'rounded-[26px] p-4 min-h-[150px] flex flex-col justify-between gap-3 border no-underline text-texte text-left'
          const style = { background: `linear-gradient(150deg, ${s.couleur}2B, #131B2E 70%)`, borderColor: `${s.couleur}40` }
          return s.vers ? (
            <Link key={s.nom} to={s.vers} className={`${classe} active:scale-[0.98] transition-transform`} style={style}>
              {contenu}
            </Link>
          ) : (
            <div key={s.nom} className={`${classe} opacity-45`} style={style} aria-disabled="true">
              {contenu}
            </div>
          )
        })}
      </div>

      <h2 className="m-0 mt-2 px-1 text-sm font-semibold text-doux">Mes scénarios</h2>
      {scenarios === undefined ? null : tries.length === 0 ? (
        <div className="rounded-[26px] border border-dashed p-5 flex flex-col gap-1.5" style={{ borderColor: `${ORANGE}55` }}>
          <span className="font-semibold" style={{ color: ORANGE }}>
            Aucun scénario pour l’instant
          </span>
          <span className="text-[13px] text-doux leading-relaxed">Ouvre un simulateur, règle les curseurs, puis touche « Enregistrer » pour garder le scénario et le comparer plus tard.</span>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {tries.map((s) => (
            <CarteScenario key={s.id} s={s} />
          ))}
        </div>
      )}
    </Page>
  )
}

function CarteScenario({ s }: { s: Simulation }) {
  const { masque } = useMasque()
  const resume = useMemo(() => {
    if (s.type === 'pea') {
      const p = { ...PEA_DEFAUT, ...(s.params as Partial<ParamsPea>) }
      return { emoji: '📈', couleur: '#38BDF8', type: 'Épargne PEA', p, net: simulerPea(p).net }
    }
    const p = { ...AVANCE_DEFAUT, ...(s.params as Partial<ParamsAvance>) }
    const f = FISCALITES.find((x) => x.cle === p.fiscalite) ?? FISCALITES[0]
    return { emoji: '🧮', couleur: f.couleur, type: `${f.nom}${p.mode === 'fourchette' ? ' · médian' : ''}`, p, net: simulerAvance(p).net }
  }, [s])
  return (
    <Link
      to={`/simulations/${s.type === 'pea' ? 'pea' : 'avancee'}/${s.id}`}
      className="rounded-[24px] p-4 flex items-center gap-3 border no-underline text-texte active:opacity-80"
      style={{ background: `linear-gradient(150deg, ${resume.couleur}1F, #131B2E 65%)`, borderColor: `${resume.couleur}33` }}
    >
      <span className="w-11 h-11 rounded-[14px] flex items-center justify-center text-[22px] shrink-0" style={{ background: `${resume.couleur}2E` }} aria-hidden="true">
        {resume.emoji}
      </span>
      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className="font-semibold text-[15px] truncate">{s.nom}</span>
        <span className="text-[12px] text-doux truncate">{resume.type}</span>
        <span className="text-[12px] text-doux truncate">
          {masque ? '••' : euros(resume.p.versement)}/mois · {resume.p.duree} ans
        </span>
      </span>
      <span className="font-titre font-bold text-[17px] shrink-0" style={{ color: resume.couleur }}>
        <Montant valeur={resume.net} />
      </span>
    </Link>
  )
}
