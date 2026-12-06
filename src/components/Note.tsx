import { useEffect, useRef, useState } from 'react'

/**
 * Note avec mise en forme légère, affichée mise en forme et modifiable d'un toucher.
 * « # Titre », « - puce », « [ ] à faire » / « [x] fait » (case cochable directement), lignes vides = espace.
 */
export function Note({ texte, onChange, couleur, exemple }: { texte?: string; onChange: (t: string) => void; couleur: string; exemple: string }) {
  const [edition, setEdition] = useState(false)
  const [brouillon, setBrouillon] = useState(texte ?? '')
  const zone = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!edition) setBrouillon(texte ?? '')
  }, [texte, edition])

  useEffect(() => {
    if (!edition || !zone.current) return
    zone.current.style.height = 'auto'
    zone.current.style.height = `${Math.max(160, zone.current.scrollHeight)}px`
  }, [edition, brouillon])

  const terminer = () => {
    setEdition(false)
    if (brouillon !== (texte ?? '')) onChange(brouillon.replace(/\s+$/, ''))
  }

  const cocher = (index: number) => {
    const lignes = (texte ?? '').split('\n')
    lignes[index] = lignes[index].replace(/^(\s*)\[( |x|X)\]/, (_, esp, c) => `${esp}[${c === ' ' ? 'x' : ' '}]`)
    onChange(lignes.join('\n'))
  }

  if (edition) {
    return (
      <div className="flex flex-col gap-2">
        <textarea
          ref={zone}
          autoFocus
          value={brouillon}
          onChange={(e) => setBrouillon(e.target.value)}
          placeholder={exemple}
          className="w-full rounded-2xl bg-fond border border-ligne p-3 text-[15px] leading-relaxed text-texte outline-none focus:border-white/30 resize-none"
          aria-label="Note"
        />
        <div className="flex items-center gap-2">
          <span className="flex-1 text-[11px] text-doux leading-snug"># titre · - puce · [ ] case à cocher</span>
          <button type="button" onClick={terminer} className="h-10 px-5 rounded-full font-semibold text-[14px] text-fond" style={{ background: couleur }}>
            Terminé
          </button>
        </div>
      </div>
    )
  }

  if (!texte?.trim()) {
    return (
      <button type="button" onClick={() => setEdition(true)} className="w-full rounded-2xl border border-dashed p-4 text-left text-[14px] text-doux leading-relaxed" style={{ borderColor: `${couleur}55` }}>
        ✍️ Écris ton plan ici…
        <span className="block text-xs mt-1 opacity-80 whitespace-pre-line">{exemple}</span>
      </button>
    )
  }

  const lignes = texte.split('\n')
  return (
    <div className="flex flex-col gap-1">
      {lignes.map((l, i) => {
        const titre = l.match(/^\s*#+\s*(.*)$/)
        if (titre)
          return (
            <h3 key={i} className="m-0 mt-1.5 first:mt-0 font-titre font-semibold text-[15px]" style={{ color: couleur }}>
              {titre[1]}
            </h3>
          )
        const caseC = l.match(/^\s*\[( |x|X)\]\s*(.*)$/)
        if (caseC) {
          const fait = caseC[1] !== ' '
          return (
            <button key={i} type="button" role="checkbox" aria-checked={fait} onClick={() => cocher(i)} className="flex items-start gap-2.5 text-left text-[14px] leading-relaxed py-0.5">
              <span className="w-5 h-5 mt-0.5 rounded-md border-2 shrink-0 flex items-center justify-center text-[12px] font-bold text-fond" style={{ borderColor: couleur, background: fait ? couleur : 'transparent' }}>
                {fait ? '✓' : ''}
              </span>
              <span className={fait ? 'line-through text-doux' : ''}>{caseC[2]}</span>
            </button>
          )
        }
        const puce = l.match(/^\s*[-•*]\s+(.*)$/)
        if (puce)
          return (
            <p key={i} className="m-0 flex gap-2 text-[14px] leading-relaxed">
              <span style={{ color: couleur }}>•</span>
              <span>{puce[1]}</span>
            </p>
          )
        if (!l.trim()) return <span key={i} className="h-1.5" />
        return (
          <p key={i} className="m-0 text-[14px] leading-relaxed">
            {l}
          </p>
        )
      })}
      <button type="button" onClick={() => setEdition(true)} className="self-start mt-1.5 text-[13px] font-semibold" style={{ color: couleur }}>
        Modifier la note
      </button>
    </div>
  )
}
