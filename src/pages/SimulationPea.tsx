import { useMemo, useState } from 'react'
import { Area, AreaChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { euros } from '../format'
import { Montant, useMasque } from '../components/Montant'
import { Page } from '../components/ui'
import { ActionsScenario, BoutonObjectif, CarteSim, Curseur, Info, lireMesChiffres, PanneauObjectif, PanneauScenario, useScenario } from '../components/Simulation'
import { FLAT_TAX, LIVRET_A_PLAFOND, LIVRET_A_TAUX, PEA_DEFAUT, PLAFOND_VERSEMENTS_PEA, PS_DROIT_COMMUN, simulerPea, type ParamsPea } from '../simulations'

const BLEU = '#38BDF8'
const GRIS = '#64748B'
const fr = (n: number) => n.toLocaleString('fr-FR')

export default function SimulationPea() {
  const { masque } = useMasque()
  const { params, setParams, scenario, introuvable, modifie, enregistrer, supprimer } = useScenario('pea', PEA_DEFAUT as ParamsPea & Record<string, number>)
  const [panneau, setPanneau] = useState<'scenario' | 'objectif' | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const r = useMemo(() => simulerPea(params), [params])
  const maj = (champ: keyof ParamsPea) => (v: number) => setParams((p) => ({ ...p, [champ]: v }))

  const mesChiffres = async () => {
    const c = await lireMesChiffres()
    const pea = Math.round(c.parType.PEA ?? 0)
    const mois = Math.round(c.epargneMensuelle)
    if (!pea && !mois) {
      setInfo('Aucun chiffre trouvé : ajoute ton PEA dans Investissements ou ton épargne dans Budget.')
      return
    }
    setParams((p) => ({ ...p, depart: pea, versement: mois || p.versement }))
    setInfo(`Repris : ${masque ? '••' : euros(pea)} sur tes PEA${mois ? `, ${masque ? '••' : euros(mois)} d’épargne par mois` : ''}. Modifie les curseurs si besoin.`)
  }

  return (
    <Page titre={scenario ? scenario.nom : 'Épargne PEA'} retour retourVers="/simulations">
      {introuvable && <Info texte="Ce scénario n’existe plus : voici une nouvelle simulation." onFermer={() => {}} />}
      {info && <Info texte={info} onFermer={() => setInfo(null)} />}

      <CarteSim>
        <Curseur libelle="Versement par mois" valeur={params.versement} min={0} max={2000} pas={10} unite="€" montant onChange={maj('versement')} />
        <Curseur libelle="Somme de départ" valeur={params.depart} min={0} max={50000} pas={500} unite="€" montant onChange={maj('depart')} />
        <Curseur libelle="Rendement par an" valeur={params.rendement} min={1} max={12} pas={0.5} unite="%" onChange={maj('rendement')} />
        <Curseur libelle="Durée" valeur={params.duree} min={1} max={45} pas={1} unite="ans" onChange={(v) => maj('duree')(Math.max(1, Math.round(v)))} />
        <ActionsScenario onMesChiffres={mesChiffres} onEnregistrer={() => setPanneau('scenario')} scenario={scenario} modifie={modifie} />
      </CarteSim>

      <CarteSim couleur={BLEU} className="items-center text-center">
        <span className="text-[14px] text-doux">
          Dans {params.duree} an{params.duree > 1 ? 's' : ''}, tu aurais (net, sur un PEA)
        </span>
        <span className="font-titre font-bold text-[38px] leading-none" style={{ color: BLEU }}>
          <Montant valeur={r.net} />
        </span>
        <div className="w-full h-2.5 rounded-full overflow-hidden flex" style={{ background: BLEU }} aria-hidden="true">
          <i className="block h-full" style={{ width: `${r.net > 0 ? Math.min(100, (r.verse / r.net) * 100) : 100}%`, background: GRIS }} />
        </div>
        <div className="w-full grid grid-cols-2 gap-2 text-left">
          <div className="rounded-2xl bg-black/25 p-3">
            <span className="block text-[12px] text-doux">Tu as versé</span>
            <span className="font-titre font-bold text-[18px]">
              <Montant valeur={r.verse} />
            </span>
          </div>
          <div className="rounded-2xl bg-black/25 p-3">
            <span className="block text-[12px]" style={{ color: BLEU }}>
              Gagné, net d’impôts
            </span>
            <span className="font-titre font-bold text-[18px]" style={{ color: BLEU }}>
              <Montant valeur={r.net - r.verse} />
            </span>
          </div>
        </div>
        <p className="m-0 text-[13px] text-doux leading-relaxed">
          Avant impôts : <Montant valeur={r.brut} /> · prélèvements sociaux PEA : <Montant valeur={r.prelevements} /> (contre <Montant valeur={r.flatTax} /> hors PEA)
        </p>
        {r.plafondDepasse && (
          <p className="m-0 text-[13px] text-ambre leading-relaxed">
            ⚠︎ Tes versements dépassent le plafond du PEA ({euros(PLAFOND_VERSEMENTS_PEA)}) : le surplus devrait aller ailleurs (compte-titres, assurance-vie…).
          </p>
        )}
      </CarteSim>

      <CarteSim couleur="#5EEAD4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-[14px] text-doux">Sur un Livret A à {fr(LIVRET_A_TAUX)} %</span>
            {r.net > r.livret && (
              <span className="text-[13px] text-doux">
                Soit <Montant valeur={r.net - r.livret} /> de moins qu’en bourse
              </span>
            )}
          </div>
          <span className="font-titre font-bold text-[22px] text-menthe shrink-0">
            <Montant valeur={r.livret} />
          </span>
        </div>
      </CarteSim>

      {!masque && (
        <CarteSim couleur={BLEU}>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-doux">
            <Legende couleur={BLEU} texte="Capital net" />
            <Legende couleur="#5EEAD4" texte="Livret A" />
            <Legende couleur={GRIS} texte="Argent versé" />
          </div>
          <div className="h-[200px] -mx-1" role="img" aria-label={`Évolution du capital sur ${params.duree} ans`}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={r.points} margin={{ top: 6, right: 8, bottom: 0, left: 4 }}>
                <defs>
                  <linearGradient id="degradePea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={BLEU} stopOpacity={0.45} />
                    <stop offset="100%" stopColor={BLEU} stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="annee" type="number" domain={[0, 'dataMax']} tick={{ fill: '#94A3B8', fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(a) => `${a} a`} />
                <YAxis width={50} tick={{ fill: '#94A3B8', fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={court} />
                <Tooltip
                  contentStyle={{ background: '#0B1120', border: '1px solid #1E293B', borderRadius: 12, fontSize: 12 }}
                  labelStyle={{ color: '#94A3B8' }}
                  labelFormatter={(a) => `Année ${a}`}
                  formatter={(v, n) => [euros(Number(v)), n === 'capital' ? 'Capital net' : n === 'livret' ? 'Livret A' : 'Versé']}
                />
                <Area dataKey="capital" type="monotone" stroke={BLEU} strokeWidth={2.5} fill="url(#degradePea)" isAnimationActive={false} />
                <Area dataKey="verse" type="monotone" stroke="none" fill={GRIS} fillOpacity={0.55} isAnimationActive={false} />
                <Line dataKey="livret" type="monotone" stroke="#5EEAD4" strokeWidth={2.5} dot={false} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CarteSim>
      )}

      <BoutonObjectif onClick={() => setPanneau('objectif')} />

      <p className="m-0 text-xs text-doux text-center leading-relaxed px-2">
        Simulation à rendement constant, hors frais. Le montant net suppose un PEA de plus de 5 ans : seuls les prélèvements sociaux ({fr(PS_DROIT_COMMUN)} %) sont dus sur les gains, au lieu de{' '}
        {fr(FLAT_TAX)} % sur un compte-titres. En réalité, la bourse monte et descend d’une année à l’autre. Pour info, 8 %/an correspond à peu près à la moyenne historique des actions mondiales sur le
        long terme. Le Livret A est net d’impôts mais plafonné à {euros(LIVRET_A_PLAFOND)} de versements (non pris en compte ici). Ce n’est pas un conseil en investissement.
      </p>

      {panneau === 'scenario' && <PanneauScenario scenario={scenario} nomPropose="Mon PEA" onEnregistrer={enregistrer} onSupprimer={supprimer} onFermer={() => setPanneau(null)} />}
      {panneau === 'objectif' && <PanneauObjectif taux={params.rendement} epargne={params.versement} onFermer={() => setPanneau(null)} />}
    </Page>
  )
}

export function Legende({ couleur, texte, pointille }: { couleur: string; texte: string; pointille?: boolean }) {
  return (
    <span className="flex items-center gap-1.5">
      <i className="inline-block w-2.5 h-2.5 rounded-[3px]" style={pointille ? { border: `1.5px dashed ${couleur}` } : { background: couleur }} />
      {texte}
    </span>
  )
}

/** 12 k€, 1,2 M€ */
export const court = (v: number) =>
  v >= 1e6 ? `${(v / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} M€` : v >= 1e3 ? `${Math.round(v / 1e3).toLocaleString('fr-FR')} k€` : `${Math.round(v)} €`
