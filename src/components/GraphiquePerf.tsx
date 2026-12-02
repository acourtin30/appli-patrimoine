import { useMemo, useState } from 'react'
import { Area, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { dateCourte, euros, pourcent } from '../format'
import type { PointPerf } from '../invest'
import { useMasque } from './Montant'

const PERIODES = [
  { cle: '1M', jours: 31 },
  { cle: '6M', jours: 183 },
  { cle: '1A', jours: 366 },
  { cle: 'Max', jours: Infinity },
] as const

/**
 * Courbe de performance façon courtier : la valeur (trait plein) et l'argent investi (pointillés),
 * avec la variation sur la période choisie.
 */
export function GraphiquePerf({ points, couleur }: { points: PointPerf[]; couleur: string }) {
  const { masque } = useMasque()
  const [periode, setPeriode] = useState<(typeof PERIODES)[number]['cle']>('Max')

  const vue = useMemo(() => {
    const p = PERIODES.find((x) => x.cle === periode)!
    const debut = p.jours === Infinity ? '' : new Date(Date.now() - p.jours * 86400000).toISOString().slice(0, 10)
    const avant = points.filter((x) => x.date < debut)
    const dans = points.filter((x) => x.date >= debut)
    // On part de la dernière valeur connue avant la période, pour que la courbe démarre au bord gauche
    const depart = avant.length ? [{ ...avant[avant.length - 1], date: debut }] : []
    return [...depart, ...dans]
  }, [points, periode])

  if (points.length < 2 || masque) return null
  const a = vue[0]
  const b = vue[vue.length - 1]
  const apports = b.investi - a.investi
  const gain = b.valeur - a.valeur - apports
  const base = a.valeur + Math.max(0, apports)
  const pct = base > 0 ? gain / base : 0

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2 text-[13px]">
        <span className={`font-semibold ${gain >= 0 ? 'text-menthe' : 'text-rouge'}`}>
          {gain >= 0 ? '▲' : '▼'} {pourcent(Math.abs(pct)).replace('+', '')} · {gain >= 0 ? '+' : '−'}
          {euros(Math.abs(gain))}
        </span>
        <span className="text-doux">{periode === 'Max' ? 'depuis le début' : `sur ${periode === '1A' ? '1 an' : periode === '1M' ? '1 mois' : '6 mois'}`}</span>
      </div>
      {vue.length >= 2 && (
        <div className="h-[150px] -mx-1" role="img" aria-label={`Valeur de ${euros(a.valeur)} à ${euros(b.valeur)}, investi ${euros(b.investi)}`}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={vue.map((x) => ({ ...x, t: new Date(`${x.date}T12:00:00`).getTime() }))} margin={{ top: 8, right: 22, bottom: 4, left: 4 }}>
              <defs>
                <linearGradient id="perf" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={couleur} stopOpacity={0.22} />
                  <stop offset="1" stopColor={couleur} stopOpacity={0} />
                </linearGradient>
              </defs>
              {/* Axe du temps réel : les points sont placés à leur date, pas à intervalles réguliers */}
              <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} hide />
              <YAxis hide domain={[(min: number) => min * 0.98, (max: number) => max * 1.02]} />
              <Tooltip
                cursor={{ stroke: '#334155' }}
                contentStyle={{ background: '#0B1120', border: '1px solid #1E293B', borderRadius: 12, fontSize: 13 }}
                labelStyle={{ color: '#94A3B8' }}
                itemStyle={{ color: '#F8FAFC' }}
                labelFormatter={(_, p) => (p?.[0] ? dateCourte(p[0].payload.date) : '')}
                formatter={(v, n) => [euros(Number(v)), n === 'investi' ? 'Investi' : 'Valeur']}
              />
              <Line type="stepAfter" dataKey="investi" stroke="#64748B" strokeWidth={1.5} strokeDasharray="3 4" dot={false} isAnimationActive={false} />
              <Area
                type="linear"
                dataKey="valeur"
                stroke={couleur}
                strokeWidth={2.5}
                fill="url(#perf)"
                isAnimationActive={false}
                dot={(p: { cx?: number; cy?: number; index?: number }) =>
                  p.index === vue.length - 1 && p.cx != null && p.cy != null ? (
                    <g key="fin">
                      <circle cx={p.cx} cy={p.cy} r={9} fill={couleur} opacity={0.2} />
                      <circle cx={p.cx} cy={p.cy} r={4.5} fill={couleur} stroke="#0B1120" strokeWidth={2} />
                    </g>
                  ) : (
                    <g key={p.index} />
                  )
                }
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}
      <div className="flex gap-1.5" role="group" aria-label="Période">
        {PERIODES.map((p) => (
          <button
            key={p.cle}
            type="button"
            aria-pressed={periode === p.cle}
            onClick={() => setPeriode(p.cle)}
            className={`flex-1 h-8 rounded-[10px] text-xs ${periode === p.cle ? 'bg-black/30 text-texte font-semibold' : 'text-doux font-medium'}`}
          >
            {p.cle}
          </button>
        ))}
      </div>
      <p className="m-0 text-[11px] text-doux">Pointillés : argent investi. La courbe suit le prix de tes ordres et les cours que tu saisis.</p>
    </div>
  )
}
