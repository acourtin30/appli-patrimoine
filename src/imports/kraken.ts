import { decouperCsv } from './dime'
import type { OperationInvestLue, ReleveLu } from './types'

/**
 * Export CSV Kraken « Spot trades » (Documents › Exports › Trades).
 * Colonnes utiles : txid, pair, time (UTC), type (buy/sell), price, cost (hors frais), fee, vol.
 * Seuls les achats et ventes contre l'euro sont repris : ce fichier ne contient ni dépôts ni retraits.
 */
export const estKraken = (texte: string) => {
  const entete = texte.replace(/^﻿/, '').split(/\r?\n/)[0].toLowerCase()
  return ['txid', 'ordertxid', 'pair', 'vol', 'cost', 'fee'].every((c) => entete.includes(`"${c}"`) || entete.split(',').includes(c))
}

/** Anciens codes Kraken → symbole courant */
const SYMBOLES: Record<string, string> = { XBT: 'BTC', XXBT: 'BTC', XDG: 'DOGE', XXDG: 'DOGE', XETH: 'ETH', XXRP: 'XRP', XLTC: 'LTC', XXLM: 'XLM', XXMR: 'XMR', XETC: 'ETC', XZEC: 'ZEC', XREP: 'REP', XMLN: 'MLN' }

export const NOMS_CRYPTO: Record<string, string> = {
  BTC: 'Bitcoin', ETH: 'Ethereum', SOL: 'Solana', XRP: 'XRP', ADA: 'Cardano', DOT: 'Polkadot', DOGE: 'Dogecoin', LTC: 'Litecoin',
  LINK: 'Chainlink', AVAX: 'Avalanche', MATIC: 'Polygon', POL: 'Polygon', ATOM: 'Cosmos', XLM: 'Stellar', USDC: 'USD Coin', USDT: 'Tether',
  BNB: 'BNB', TRX: 'TRON', XMR: 'Monero', ETC: 'Ethereum Classic', UNI: 'Uniswap', NEAR: 'NEAR', SUI: 'Sui', TON: 'Toncoin', PEPE: 'Pepe',
}

/** « XXBTZEUR », « XBT/EUR », « SOLEUR » → { base: 'BTC' | 'SOL', devise: 'EUR' } */
export function lirePaire(paire: string): { base: string; devise: string } | null {
  const p = paire.toUpperCase().trim()
  let base: string
  let devise: string
  if (p.includes('/')) [base, devise] = p.split('/')
  else {
    const m = p.match(/^(.+?)(Z?EUR|Z?USD|ZGBP|GBP|USDT|USDC|XXBT|XBT|XETH|ETH)$/)
    if (!m) return null
    ;[, base, devise] = m
  }
  base = SYMBOLES[base] ?? base
  devise = devise.replace(/^Z(EUR|USD|GBP)$/, '$1')
  devise = SYMBOLES[devise] ?? devise
  return base ? { base, devise } : null
}

export function lireKraken(texte: string): ReleveLu {
  const lignes = texte.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim())
  const entete = decouperCsv(lignes[0]).map((c) => c.toLowerCase())
  const col = (n: string) => entete.indexOf(n)
  const [iTx, iPaire, iDate, iType, iPrix, iCout, iFrais, iVol] = ['txid', 'pair', 'time', 'type', 'price', 'cost', 'fee', 'vol'].map(col)
  const nb = (s?: string) => Number((s ?? '').replace(',', '.'))

  if (lignes.length < 2) throw new Error('Ce fichier Kraken ne contient aucune transaction. Sur Kraken, choisis une période où tu as acheté ou vendu, puis exporte à nouveau.')

  const ops: OperationInvestLue[] = []
  const ignorees = new Set<string>()
  for (const l of lignes.slice(1)) {
    const c = decouperCsv(l)
    const paire = lirePaire(c[iPaire] ?? '')
    const type = (c[iType] ?? '').toLowerCase()
    if (!paire || (type !== 'buy' && type !== 'sell')) continue
    if (paire.devise !== 'EUR') {
      ignorees.add(c[iPaire])
      continue
    }
    const cout = nb(c[iCout])
    const frais = nb(c[iFrais]) || 0
    const vol = nb(c[iVol])
    if (!(cout > 0) || !(vol > 0)) continue
    const achat = type === 'buy'
    ops.push({
      date: (c[iDate] ?? '').slice(0, 10),
      type: achat ? 'achat' : 'vente',
      isin: paire.base,
      nom: NOMS_CRYPTO[paire.base] ?? paire.base,
      quantite: vol,
      cours: nb(c[iPrix]) || undefined,
      frais: frais || undefined,
      // Achat : payé frais compris ; vente : reçu net de frais
      montant: Math.round((achat ? cout + frais : cout - frais) * 100) / 100,
      libelle: `Kraken ${achat ? 'achat' : 'vente'} ${paire.base}${c[iTx] ? ` · ${c[iTx]}` : ''}`,
    })
  }

  if (!ops.length) {
    throw new Error(
      ignorees.size
        ? `Aucun achat ou vente en euros dans ce fichier (paires ignorées : ${[...ignorees].join(', ')}).`
        : 'Aucun achat ou vente trouvé dans ce fichier Kraken.',
    )
  }
  const dates = ops.map((o) => o.date).sort()
  return {
    source: 'kraken',
    titulaire: [],
    periode: `${dates[0]} → ${dates[dates.length - 1]}`,
    operations: [],
    soldesLivrets: [],
    mouvementsLivrets: [],
    investissements: [{ enveloppe: 'Crypto', banque: 'Kraken', ops: ops.sort((a, b) => a.date.localeCompare(b.date)) }],
  }
}
