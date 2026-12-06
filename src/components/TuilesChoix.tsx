/** Grille de grandes tuiles colorées (même style que le choix d'une catégorie ou d'une enveloppe). */
export function TuilesChoix<T extends string>({
  options,
  choisie,
  onChoisir,
  libelle,
}: {
  options: { cle: T; emoji: string; nom: string; couleur: string }[]
  choisie?: T
  onChoisir: (cle: T) => void
  libelle: string
}) {
  return (
    <div className="grid grid-cols-3 gap-2.5" role="group" aria-label={libelle}>
      {options.map((o) => (
        <button
          key={o.cle}
          type="button"
          aria-pressed={choisie === o.cle}
          onClick={() => onChoisir(o.cle)}
          className="h-[92px] rounded-[22px] flex flex-col items-center justify-center gap-1.5 px-1 active:scale-95 transition-transform"
          style={{ background: `${o.couleur}${choisie === o.cle ? '55' : '22'}`, outline: choisie === o.cle ? `2px solid ${o.couleur}` : 'none' }}
        >
          <span className="text-[28px] leading-none" aria-hidden="true">
            {o.emoji}
          </span>
          <span className="text-[13px] font-semibold text-texte text-center leading-tight line-clamp-2">{o.nom}</span>
        </button>
      ))}
    </div>
  )
}
