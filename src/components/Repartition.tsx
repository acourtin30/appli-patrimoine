import { useState } from 'react'
import { Cell, Pie, PieChart } from 'recharts'
import { Montant, useMasque } from './Montant'

type Part = { nom: string; valeur: number; couleur: string; emoji?: string }

/**
 * Camembert de répartition du patrimoine (livrets en vert, enveloppes d'investissement à leur couleur), avec la légende.
 * Un toucher sur une part ou une ligne de la légende la met en avant (les autres s'estompent) ; un second toucher désélectionne.
 */
export function Repartition({ parts }: { parts: Part[] }) {
  const { masque } = useMasque()
  const [choisi, setChoisi] = useState<string | null>(null)
  const total = parts.reduce((a, p) => a + p.valeur, 0)
  if (!total) return null

  const selection = parts.find((p) => p.nom === choisi) ?? null
  const basculer = (nom: string) => setChoisi((c) => (c === nom ? null : nom))
  const pct = (v: number) => (masque ? '••' : `${Math.round((v / total) * 100)} %`)

  return (
    <section className="bg-carte rounded-[28px] p-5 flex flex-col gap-3">
      <h2 className="m-0 text-sm font-semibold text-doux">Répartition</h2>
      <div className="flex items-center gap-3">
        <div className="relative w-[112px] h-[112px] shrink-0" role="img" aria-label={`Répartition : ${parts.map((p) => `${p.nom} ${Math.round((p.valeur / total) * 100)} %`).join(', ')}`}>
          <PieChart width={112} height={112}>
            <Pie
              data={parts}
              dataKey="valeur"
              nameKey="nom"
              innerRadius={36}
              outerRadius={54}
              paddingAngle={parts.length > 1 ? 3 : 0}
              stroke="none"
              isAnimationActive={false}
              startAngle={90}
              endAngle={-270}
              onClick={(_, i) => basculer(parts[i].nom)}
              style={{ cursor: 'pointer', outline: 'none' }}
            >
              {parts.map((p) => (
                <Cell
                  key={p.nom}
                  fill={p.couleur}
                  style={{
                    opacity: selection && selection.nom !== p.nom ? 0.25 : 1,
                    transition: 'opacity 200ms',
                    outline: 'none',
                  }}
                />
              ))}
            </Pie>
          </PieChart>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-6">
            {selection ? (
              <>
                <span className="text-[10px] text-doux">{pct(selection.valeur)}</span>
                <span className="text-[13px] font-semibold font-titre">
                  <Montant valeur={selection.valeur} />
                </span>
              </>
            ) : (
              <>
                <span className="text-[10px] text-doux uppercase tracking-wide">Total</span>
                <span className="text-[13px] font-semibold font-titre">
                  <Montant valeur={total} />
                </span>
              </>
            )}
          </div>
        </div>
        <ul className="flex-1 min-w-0 m-0 p-0 list-none flex flex-col gap-1">
          {parts.map((p) => {
            const estompe = selection != null && selection.nom !== p.nom
            return (
              <li key={p.nom}>
                <button
                  type="button"
                  aria-pressed={selection?.nom === p.nom}
                  onClick={() => basculer(p.nom)}
                  className={`w-full flex items-center gap-1.5 text-[13.5px] text-left rounded-xl px-1.5 py-1 -mx-1.5 transition-[opacity,filter,background-color] duration-200 ${
                    selection?.nom === p.nom ? 'bg-ligne' : ''
                  }`}
                  style={{ opacity: estompe ? 0.35 : 1, filter: estompe ? 'blur(1.2px)' : 'none' }}
                >
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: p.couleur }} aria-hidden="true" />
                  {p.emoji && (
                    <span className="w-5 shrink-0 text-center text-[15px] leading-none" aria-hidden="true">
                      {p.emoji}
                    </span>
                  )}
                  <span className="flex-1 min-w-0 truncate">{p.nom}</span>
                  <span className="text-xs text-doux">{pct(p.valeur)}</span>
                  <span className="font-titre font-semibold text-right whitespace-nowrap">
                    <Montant valeur={p.valeur} />
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
