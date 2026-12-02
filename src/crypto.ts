import type { Actif } from './db'
import { normaliser } from './categories'
import { NOMS_CRYPTO } from './imports/kraken'

/**
 * Fiscalité des particuliers en France (art. 150 VH bis CGI), à revoir si la loi change :
 * flat tax 31,4 % depuis 2026 (12,8 % IR + 18,6 % prélèvements sociaux), exonération si le total des cessions de l'année ≤ 305 €.
 * Les échanges crypto contre crypto ne sont pas imposables.
 */
export const SEUIL_CESSIONS_CRYPTO = 305
export const FLAT_TAX_CRYPTO = 0.314

/** Couleur et signe de chaque crypto, pour la pastille. */
const PIECES: Record<string, { couleur: string; signe: string }> = {
  BTC: { couleur: '#F7931A', signe: '₿' },
  ETH: { couleur: '#8A92B2', signe: 'Ξ' },
  SOL: { couleur: '#9945FF', signe: '◎' },
  XRP: { couleur: '#23292F', signe: '✕' },
  ADA: { couleur: '#0033AD', signe: '₳' },
  DOGE: { couleur: '#C2A633', signe: 'Ð' },
  LTC: { couleur: '#345D9D', signe: 'Ł' },
  DOT: { couleur: '#E6007A', signe: '●' },
  USDT: { couleur: '#26A17B', signe: '₮' },
  USDC: { couleur: '#2775CA', signe: '$' },
  LINK: { couleur: '#2A5ADA', signe: '⬡' },
  AVAX: { couleur: '#E84142', signe: 'A' },
  BNB: { couleur: '#F3BA2F', signe: 'B' },
  XLM: { couleur: '#14B6E7', signe: '*' },
  POL: { couleur: '#8247E5', signe: 'P' },
  MATIC: { couleur: '#8247E5', signe: 'P' },
}

/** Symbole d'une crypto (BTC…) : le code rangé dans l'actif, ou retrouvé d'après son nom. */
export function symboleCrypto(a: Pick<Actif, 'nom' | 'isin'>): string {
  if (a.isin && /^[A-Z]{2,6}$/.test(a.isin)) return a.isin
  const n = normaliser(a.nom)
  const trouve = Object.entries(NOMS_CRYPTO).find(([, nom]) => normaliser(nom) === n)
  if (trouve) return trouve[0]
  return /^[A-Za-z]{2,6}$/.test(a.nom) ? a.nom.toUpperCase() : a.nom.slice(0, 3).toUpperCase()
}

export function pieceCrypto(symbole: string) {
  return PIECES[symbole] ?? { couleur: '#FBBF24', signe: symbole.slice(0, 1) }
}

/** Quantité de crypto lisible : jusqu'à 8 décimales, sans zéros inutiles. */
export const qteCrypto = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: n >= 1000 ? 2 : 8 })
