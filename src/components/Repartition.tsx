import { Cell, Pie, PieChart } from 'recharts'
import { Montant, useMasque } from './Montant'

/** Camembert de répartition du patrimoine (livrets en vert, enveloppes d'investissement à leur couleur), avec la légende. */
export function Repartition({ parts }: { parts: { nom: string; valeur: number; couleur: string; emoji?: string }[] }) {
  const { masque } = useMasque()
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
            <li key={p.nom} className="flex items-center gap-1.5 text-[14px]">
              <span className="w-5 shrink-0 flex items-center justify-center text-[15px] leading-none" aria-hidden="true">
                {p.emoji ?? <span className="w-2.5 h-2.5 rounded-full" style={{ background: p.couleur }} />}
              </span>
              <span className="flex-1 min-w-0 truncate">{p.nom}</span>
              <span className="text-xs text-doux">{masque ? '••' : `${Math.round((p.valeur / total) * 100)} %`}</span>
              <span className="font-titre font-semibold text-right whitespace-nowrap">
                <Montant valeur={p.valeur} />
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
