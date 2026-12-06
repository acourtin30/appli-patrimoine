import { classeSaisie } from './ui'

/** Premier emoji d'un texte (gère les emojis composés : drapeaux, familles, tons de peau…). */
export function premierEmoji(texte: string): string | undefined {
  const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? [...new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(texte)].map((x) => x.segment) : [...texte]
  return seg.find((g) => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(g))
}

export const EMOJIS_COURANTS = ['💶', '🤝', '🌱', '🏠', '🎒', '🐷', '🏦', '💳', '📱', '💼', '🪙', '💰', '🛟', '✈️', '🚗', '🎓', '🎁', '💍', '🏖️', '🩺', '🐶', '⭐']

/**
 * Choix d'un emoji (grille de raccourcis + n'importe quel emoji tapé au clavier) et, si une palette est fournie, d'une couleur.
 * `emoji` : celui choisi (undefined = automatique) ; `affiche` : celui montré (choisi ou deviné).
 */
export function ChoixEmoji({
  emoji,
  affiche,
  onEmoji,
  couleur,
  palette,
  onCouleur,
  emojis = EMOJIS_COURANTS,
}: {
  emoji?: string
  affiche: string
  onEmoji: (e: string | undefined) => void
  couleur: string
  palette?: string[]
  onCouleur?: (c: string) => void
  emojis?: string[]
}) {
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] text-doux">Emoji{emoji && !emojis.includes(emoji) ? ` : ${emoji}` : ''}</span>
        <input
          className={classeSaisie}
          value=""
          onChange={(e) => {
            const x = premierEmoji(e.target.value)
            if (x) onEmoji(x)
          }}
          placeholder="Tape n’importe quel emoji (clavier 😀)…"
          aria-label="Emoji personnalisé"
          enterKeyHint="done"
        />
        <div className="grid grid-cols-8 gap-1.5" role="group" aria-label="Emoji">
          {emojis.map((x) => (
            <button
              key={x}
              type="button"
              aria-pressed={affiche === x}
              onClick={() => onEmoji(emoji === x ? undefined : x)}
              className="h-10 rounded-xl text-[20px] transition-colors"
              style={{ background: affiche === x ? `${couleur}33` : 'rgba(255,255,255,0.04)', outline: affiche === x ? `2px solid ${couleur}` : 'none' }}
            >
              {x}
            </button>
          ))}
        </div>
      </div>
      {palette && onCouleur && (
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] text-doux">Couleur</span>
          <div className="flex flex-wrap gap-2.5" role="group" aria-label="Couleur">
            {palette.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={couleur === c}
                aria-label={`Couleur ${c}`}
                onClick={() => onCouleur(c)}
                className="w-9 h-9 rounded-full transition-transform"
                style={{ background: c, boxShadow: couleur === c ? `0 0 0 3px #0B1120, 0 0 0 5px ${c}` : 'none', transform: couleur === c ? 'scale(1.05)' : 'none' }}
              />
            ))}
          </div>
        </div>
      )}
    </>
  )
}
