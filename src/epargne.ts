import type { Compte, TypeCompte } from './db'

/** Comptes qui comptent dans l'épargne (onglet Épargne, patrimoine net). */
export const TYPES_EPARGNE: TypeCompte[] = ['livret', 'courant', 'plateforme']
export const estEpargne = (c: Pick<Compte, 'type' | 'deleted'>) => !c.deleted && TYPES_EPARGNE.includes(c.type)

export const TYPES_COMPTE: Record<TypeCompte, { nom: string; groupe: string; emoji: string }> = {
  livret: { nom: 'Livret', groupe: 'Livrets', emoji: '🐷' },
  courant: { nom: 'Compte courant', groupe: 'Comptes', emoji: '🏦' },
  plateforme: { nom: 'Plateforme', groupe: 'Comptes', emoji: '💼' },
}

/**
 * Couleurs des comptes : bien distinctes entre elles, et différentes de celles des enveloppes d'investissement
 * (PEA bleu, CTO indigo, AV violet, PER rose, crypto ambre) pour ne pas les confondre dans le camembert.
 */
export const PALETTE_EPARGNE = ['#5EEAD4', '#FB923C', '#A3E635', '#E879F9', '#FCA5A5', '#D6B98C', '#67E8F9', '#FDE68A']

/** Couleur de chaque compte : celle choisie, sinon la première libre de la palette (ordre stable, par id). */
export function couleursComptes(comptes: Compte[]): Map<string, string> {
  const res = new Map<string, string>()
  const prises = new Set(comptes.map((c) => c.couleur).filter(Boolean))
  let i = 0
  for (const c of [...comptes].sort((a, b) => a.id.localeCompare(b.id))) {
    if (c.couleur) res.set(c.id, c.couleur)
    else {
      const libres = PALETTE_EPARGNE.filter((p) => !prises.has(p))
      const choix = (libres.length ? libres : PALETTE_EPARGNE)[i++ % (libres.length || PALETTE_EPARGNE.length)]
      prises.add(choix)
      res.set(c.id, choix)
    }
  }
  return res
}

/** Emoji d'un compte, déduit de son type et de son nom (comme les emojis des enveloppes d'investissement). */
export function emojiCompte(c: Pick<Compte, 'nom' | 'type' | 'emoji'>): string {
  if (c.emoji) return c.emoji
  const n = c.nom
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
  if (c.type === 'courant') return /joint/.test(n) ? '👫' : '🏦'
  if (c.type === 'plateforme') {
    if (/kraken|binance|coinbase|bitpanda|crypto/.test(n)) return '🪙'
    if (/paypal|lydia|revolut|wise|n26|sumeria/.test(n)) return '💳'
    if (/trade republic|bourso|boursorama|degiro|fortuneo/.test(n)) return '📱'
    return '💼'
  }
  return emojiLivret(c.nom)
}

/** Emoji d'un livret, déduit de son nom. */
export function emojiLivret(nom: string): string {
  const n = nom
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
  if (/\blep\b|populaire/.test(n)) return '🤝'
  if (/\bldds?\b|durable|solidaire/.test(n)) return '🌱'
  if (/\bpel\b|\bcel\b|epargne logement/.test(n)) return '🏠'
  if (/jeune/.test(n)) return '🎒'
  if (/livret a\b/.test(n)) return '💶'
  return '🐷'
}
