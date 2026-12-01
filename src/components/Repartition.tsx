import { Cell, Pie, PieChart } from 'recharts'
import type { Compte } from '../db'
import { Montant, useMasque } from './Montant'

/** Teintes de menthe pour les livrets ; d'autres familles (investissements, crypto…) auront leur couleur. */
const TEINTES = ['#5EEAD4', '#2DD4BF', '#99F6E4', '#14B8A6', '#CCFBF1', '#0D9488']

/** Camembert de répartition du patrimoine, avec la légende à côté. */
export function Repartition({ comptes }: { comptes: Compte[] }) {
  const { masque } = useMasque()
  const parts = comptes
    .filter((c) => c.solde > 0)
    .sort((a, b) => b.solde - a.solde)
    .map((c, i) => ({ nom: c.nom, valeur: c.solde, couleur: TEINTES[i % TEINTES.length] }))
  const total = parts.reduce((a, p) => a + p.valeur, 0)
  if (!total) return null

  return (
    <section className="bg-carte rounded-[28px] p-5 flex flex-col gap-3">
      <h2 className="m-0 text-sm font-semibold text-doux">Répartition</h2>
      <div className="flex items-center gap-5">
        <div className="relative w-[124px] h-[124px] shrink-0" role="img" aria-label={`Répartition : ${parts.map((p) => `${p.nom} ${Math.round((p.valeur / total) * 100)} %`).join(', ')}`}>
          <PieChart width={124} height={124}>
            <Pie data={parts} dataKey="valeur" nameKey="nom" innerRadius={40} outerRadius={60} paddingAngle={parts.length > 1 ? 3 : 0} stroke="none" isAnimationActive={false} startAngle={90} endAngle={-270}>
              {parts.map((p) => (
                <Cell key={p.nom} fill={p.couleur} />
              ))}
            </Pie>
          </PieChart>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
            <span className="text-[10px] text-doux uppercase tracking-wide">Total</span>
            <span className="text-[13px] font-semibold font-titre">
              <Montant valeur={total} />
            </span>
          </div>
        </div>
        <ul className="flex-1 min-w-0 m-0 p-0 list-none flex flex-col gap-2.5">
          {parts.map((p) => (
            <li key={p.nom} className="flex items-center gap-2 text-[14px]">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: p.couleur }} />
              <span className="flex-1 min-w-0 truncate">{p.nom}</span>
              <span className="text-xs text-doux">{masque ? '••' : `${Math.round((p.valeur / total) * 100)} %`}</span>
              <span className="font-titre font-semibold text-right whitespace-nowrap">
                <Montant valeur={p.valeur} />
              </span>
            </li>
          ))}
          <li className="flex items-center gap-2 text-[13px] text-doux">
            <span className="w-2.5 h-2.5 rounded-full shrink-0 border border-ligne" />
            <span className="flex-1">Investissements</span>
            <span>bientôt</span>
          </li>
        </ul>
      </div>
    </section>
  )
}
