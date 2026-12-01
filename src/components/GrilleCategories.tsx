import { emojiDe } from '../categories'
import type { Categorie } from '../db'

/** Grille de tuiles de catégories (emoji + nom), façon Dime. */
export function GrilleCategories({ categories, choisie, onChoisir }: { categories: Categorie[]; choisie?: string; onChoisir: (c: Categorie) => void }) {
  return (
    <div className="grid grid-cols-3 gap-2.5">
      {categories.map((c) => (
        <button
          key={c.id}
          type="button"
          aria-pressed={choisie === c.id}
          onClick={() => onChoisir(c)}
          className="h-[92px] rounded-[22px] flex flex-col items-center justify-center gap-1.5 px-1 active:scale-95 transition-transform"
          style={{ background: `${c.couleur}${choisie === c.id ? '55' : '26'}`, outline: choisie === c.id ? `2px solid ${c.couleur}` : 'none' }}
        >
          <span className="text-[28px] leading-none" aria-hidden="true">
            {emojiDe(c)}
          </span>
          <span className="text-[13px] font-semibold text-texte text-center leading-tight line-clamp-2">{c.nom}</span>
        </button>
      ))}
    </div>
  )
}
