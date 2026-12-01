import { useId } from 'react'
import { Area, AreaChart, ResponsiveContainer, Tooltip, YAxis } from 'recharts'
import { dateCourte, euros } from '../format'

/** Courbe simple d'un montant dans le temps. */
export function Courbe({ points, couleur = '#5EEAD4', hauteur = 80, libelle = 'Solde' }: { points: { date: string; valeur: number }[]; couleur?: string; hauteur?: number; libelle?: string }) {
  const id = useId().replace(/:/g, '')
  if (points.length < 2) return null
  return (
    <div style={{ height: hauteur }} className="-mx-1" role="img" aria-label={`Courbe : ${libelle} de ${euros(points[0].valeur)} à ${euros(points[points.length - 1].valeur)}`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
          <defs>
            <linearGradient id={`d${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={couleur} stopOpacity={0.25} />
              <stop offset="1" stopColor={couleur} stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={['dataMin', 'dataMax']} />
          <Tooltip
            cursor={{ stroke: '#1E293B' }}
            contentStyle={{ background: '#0B1120', border: '1px solid #1E293B', borderRadius: 12, fontSize: 13 }}
            labelStyle={{ color: '#94A3B8' }}
            itemStyle={{ color: '#F8FAFC' }}
            labelFormatter={(_, p) => (p?.[0] ? dateCourte(p[0].payload.date) : '')}
            formatter={(v) => [euros(Number(v)), libelle]}
          />
          <Area type="stepAfter" dataKey="valeur" stroke={couleur} strokeWidth={2.5} fill={`url(#d${id})`} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
