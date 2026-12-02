import { useId } from 'react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { dateCourte, euros } from '../format'

/** Courbe simple d'un montant dans le temps. */
export function Courbe({
  points,
  couleur = '#5EEAD4',
  hauteur = 80,
  libelle = 'Solde',
  forme = 'stepAfter',
}: {
  points: { date: string; valeur: number }[]
  couleur?: string
  hauteur?: number
  libelle?: string
  forme?: 'stepAfter' | 'monotone'
}) {
  const id = useId().replace(/:/g, '')
  if (points.length < 2) return null
  return (
    <div style={{ height: hauteur }} className="-mx-1" role="img" aria-label={`Courbe : ${libelle} de ${euros(points[0].valeur)} à ${euros(points[points.length - 1].valeur)}`}>
      <ResponsiveContainer width="100%" height="100%">
        {/* Marge à droite : le dernier point (aujourd'hui) n'est pas collé au bord. */}
        <AreaChart data={points.map((x) => ({ ...x, t: new Date(`${x.date}T12:00:00`).getTime() }))} margin={{ top: 8, right: 22, bottom: 4, left: 4 }}>
          <defs>
            <linearGradient id={`d${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={couleur} stopOpacity={0.25} />
              <stop offset="1" stopColor={couleur} stopOpacity={0} />
            </linearGradient>
          </defs>
          {/* Axe du temps réel : les points sont placés à leur date, pas à intervalles réguliers */}
              <XAxis dataKey="t" type="number" scale="time" domain={['dataMin', 'dataMax']} hide />
              <YAxis hide domain={[(min: number) => min - (Math.abs(min) * 0.02 + 1), (max: number) => max + (Math.abs(max) * 0.02 + 1)]} />
          <Tooltip
            cursor={{ stroke: '#1E293B' }}
            contentStyle={{ background: '#0B1120', border: '1px solid #1E293B', borderRadius: 12, fontSize: 13 }}
            labelStyle={{ color: '#94A3B8' }}
            itemStyle={{ color: '#F8FAFC' }}
            labelFormatter={(_, p) => (p?.[0] ? dateCourte(p[0].payload.date) : '')}
            formatter={(v) => [euros(Number(v)), libelle]}
          />
          <Area
            type={forme}
            dataKey="valeur"
            stroke={couleur}
            strokeWidth={2.5}
            fill={`url(#d${id})`}
            isAnimationActive={false}
            dot={(p: { cx?: number; cy?: number; index?: number }) =>
              p.index === points.length - 1 && p.cx != null && p.cy != null ? (
                <g key="dernier">
                  <circle cx={p.cx} cy={p.cy} r={9} fill={couleur} opacity={0.2} />
                  <circle cx={p.cx} cy={p.cy} r={4.5} fill={couleur} stroke="#0B1120" strokeWidth={2} />
                </g>
              ) : (
                <g key={p.index} />
              )
            }
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
