import type { ComponentType } from 'react'
import { Carte, Page } from '../components/ui'

export default function Bientot({
  titre,
  texte,
  etape,
  couleur,
  Icone,
}: {
  titre: string
  texte: string
  etape: string
  couleur: string
  Icone: ComponentType<{ taille?: number }>
}) {
  return (
    <Page titre={titre} retour>
      <Carte className="flex flex-col items-start gap-3 p-6">
        <span className="w-12 h-12 rounded-2xl flex items-center justify-center" style={{ background: `${couleur}29`, color: couleur }}>
          <Icone taille={24} />
        </span>
        <p className="m-0 font-titre font-bold text-lg">Arrive bientôt</p>
        <p className="m-0 text-doux text-[15px] leading-relaxed">{texte}</p>
        <span className="text-xs font-semibold px-3 py-1 rounded-full" style={{ background: `${couleur}1f`, color: couleur }}>
          Prévu : {etape}
        </span>
      </Carte>
    </Page>
  )
}
