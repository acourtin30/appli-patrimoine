import { decouperCsv } from './dime'
import type { OperationInvestLue, OperationLue, ReleveLu } from './types'
import { nomActif } from './tradeRepublic'

/**
 * Export CSV de Trade Republic (Service › Relevés › Export des transactions), disponible depuis avril 2026.
 * Colonnes : datetime, date, account_type, category, type, asset_class, name, symbol, shares, price, amount, fee, tax,
 * currency, …, description, transaction_id, counterparty_name, counterparty_iban, payment_reference, mcc_code.
 * La colonne account_type sépare le compte principal (espèces + compte-titres) du PEA.
 */
export const estTradeRepublicCsv = (texte: string) => {
  const entete = texte.replace(/^﻿/, '').split(/\r?\n/)[0].toLowerCase()
  return entete.includes('account_type') && entete.includes('transaction_id') && entete.includes('amount')
}

const nombre = (s?: string) => {
  if (!s) return undefined
  const n = Number(s.replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : undefined
}

const ISIN = /^[A-Z]{2}[A-Z0-9]{9}\d$/

export function lireTradeRepublicCsv(texte: string): ReleveLu {
  const lignes = texte.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim())
  const sep = (lignes[0].match(/;/g)?.length ?? 0) > (lignes[0].match(/,/g)?.length ?? 0) ? ';' : ','
  const entete = decouperCsv(lignes[0], sep).map((c) => c.toLowerCase().trim())
  const col = (nom: string) => entete.indexOf(nom)
  const C = Object.fromEntries(
    ['datetime', 'date', 'account_type', 'category', 'type', 'asset_class', 'name', 'symbol', 'shares', 'price', 'amount', 'fee', 'tax', 'description', 'counterparty_name', 'counterparty_iban', 'payment_reference', 'mcc_code'].map((n) => [n, col(n)]),
  ) as Record<string, number>

  const rows = lignes.slice(1).map((l) => {
    const c = decouperCsv(l, sep)
    const v = (n: string) => (C[n] >= 0 ? (c[C[n]] ?? '').trim() : '')
    return v
  })

  // Comptes du titulaire : un IBAN vers lequel il envoie ET dont il reçoit de l'argent est le sien.
  const sens = new Map<string, Set<string>>()
  const nomsParIban = new Map<string, string>()
  for (const v of rows) {
    const iban = v('counterparty_iban')
    if (!iban || !/TRANSFER/.test(v('type').toUpperCase())) continue
    const s = sens.get(iban) ?? new Set<string>()
    s.add((nombre(v('amount')) ?? 0) > 0 ? 'in' : 'out')
    sens.set(iban, s)
    nomsParIban.set(iban, v('counterparty_name'))
  }
  const mesIbans = new Set([...sens.entries()].filter(([, s]) => s.size === 2).map(([i]) => i))
  const mots = (n: string) => new Set(n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z]+/).filter((m) => m.length > 2 && m !== 'MR' && m !== 'MME'))
  const mesNoms = [...mesIbans].map((i) => mots(nomsParIban.get(i) ?? '')).filter((m) => m.size >= 2)
  const estAMoi = (iban: string, nom: string) => {
    if (mesIbans.has(iban)) return true
    const m = mots(nom)
    return m.size >= 2 && mesNoms.some((n) => [...m].every((x) => n.has(x)))
  }

  const operations: OperationLue[] = []
  const parEnveloppe = new Map<'PEA' | 'CTO' | 'Crypto', OperationInvestLue[]>()
  const ajouterInvest = (env: 'PEA' | 'CTO' | 'Crypto', o: OperationInvestLue) => parEnveloppe.set(env, [...(parEnveloppe.get(env) ?? []), o])

  for (const v of rows) {
    const date = (v('date') || v('datetime')).slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue
    const estPea = /PEA|TAX/.test(v('account_type').toUpperCase())
    const categorie = v('category').toUpperCase()
    const type = v('type').toUpperCase().replace(/[\s-]+/g, '_')
    const classe = v('asset_class').toUpperCase()
    const symbole = v('symbol').toUpperCase()
    const parts = nombre(v('shares'))
    const brutMontant = nombre(v('amount')) ?? 0
    const fraisSigne = nombre(v('fee')) ?? 0 // négatif
    const taxe = nombre(v('tax')) ?? 0 // négative
    // Montant réellement passé sur le compte : montant + frais + impôts (comme sur le relevé PDF)
    const net = Math.round((brutMontant + fraisSigne + taxe) * 100) / 100
    const frais = Math.abs(fraisSigne)
    const prix = nombre(v('price'))
    const nom = v('name')
    const tiers = v('counterparty_name')
    const iban = v('counterparty_iban')
    // Les identifiants techniques (« … 3866af6e-0103-… for reservation: … ») n'apportent rien au libellé
    const description = v('description').replace(/\s+(for payout collection|for reservation:)?\s*[0-9a-f]{8}-[0-9a-f]{4}-.*$/i, '').trim()
    const texteLigne = `${type} ${categorie} ${description}`.replace(/_/g, ' ')
    const env: 'PEA' | 'CTO' | 'Crypto' = estPea ? 'PEA' : classe === 'CRYPTO' ? 'Crypto' : 'CTO'
    const isin = ISIN.test(symbole) ? symbole : undefined

    const estDividende = /DIVIDEND|DISTRIBUTION/.test(texteLigne)
    const estOrdre = !estDividende && !!parts && (/TRADING|DELIVERY/.test(categorie) || /^(BUY|SELL)$|SAVINGS|EXECUTION/.test(type))

    if (estOrdre) {
      // 1. Ordres (achat, vente, plan d'investissement) et titres reçus
      const vente = /SELL/.test(type) || parts! < 0
      const gratuit = /RECEIPT|DELIVERY|GIFT|BONUS|REWARD/.test(`${type} ${categorie}`) && Math.abs(brutMontant) < 0.005
      ajouterInvest(env, {
        date,
        type: vente ? 'vente' : 'achat',
        isin,
        nom: nom ? nomActif(nom) : symbole,
        quantite: Math.abs(parts!),
        cours: prix && prix > 0 ? prix : undefined,
        frais: frais || undefined,
        montant: gratuit ? 0 : Math.abs(net),
        libelle: gratuit ? 'Reçu gratuitement' : /SAVINGS/.test(`${type} ${description.toUpperCase()}`) ? 'Plan d’investissement' : undefined,
      })
    } else if (estDividende && net > 0) {
      // 2. Dividendes (montant net d'impôt)
      ajouterInvest(env, { date, type: 'dividende', isin, nom: nom ? nomActif(nom) : undefined, montant: net })
    } else if (estPea && Math.abs(net) >= 0.005) {
      // 3. Espèces du PEA : versements, primes, retraits
      if (net > 0 && /MARKETING|REWARD|BONUS|REFERRAL/.test(type)) ajouterInvest('PEA', { date, type: 'dividende', montant: net, libelle: 'Prime' })
      else if (net > 0 && !/INTEREST/.test(texteLigne)) ajouterInvest('PEA', { date, type: 'depot', montant: net, libelle: 'Versement' })
      else if (net < 0 && !/FEE|TAX/.test(texteLigne)) ajouterInvest('PEA', { date, type: 'retrait', montant: -net, libelle: 'Retrait' })
    }

    // 4. Compte espèces (dépenses, virements, intérêts, frais de carte…), comme sur le relevé PDF
    if (!estPea && Math.abs(net) >= 0.005) {
      const interne = /TRANSFER/.test(type) && !/PEA/i.test(description) && estAMoi(iban, tiers)
      const libelle = (estOrdre ? `Investissement ${nom ? nomActif(nom) : symbole}` : (tiers || (type === 'CARD_TRANSACTION' ? nom : '') || description || nom || type.replace(/_/g, ' ').toLowerCase())).slice(0, 90)
      operations.push({
        date,
        libelle: type === 'CARD_ORDERING_FEE' ? `Frais de carte (${description || 'Trade Republic'})` : libelle,
        brut: [type.replace(/_/g, ' '), nom, tiers, description, v('payment_reference'), estOrdre ? 'SAVINGS PLAN INVESTISSEMENT' : ''].filter(Boolean).join(' '),
        montant: net,
        compte: 'Trade Republic',
        mcc: v('mcc_code') || undefined,
        categorieForcee: estOrdre || /VERSEMENT PEA/i.test(description) ? 'cat-investissements' : interne ? 'cat-virements-internes' : undefined,
      })
    }
  }

  const investissements: NonNullable<ReleveLu['investissements']> = [...parEnveloppe.entries()].map(([enveloppe, ops]) => ({
    enveloppe,
    banque: 'Trade Republic',
    ops: ops.sort((a, b) => a.date.localeCompare(b.date)),
  }))
  return { source: 'trade-republic', titulaire: [], operations: operations.sort((a, b) => a.date.localeCompare(b.date)), soldesLivrets: [], mouvementsLivrets: [], investissements }
}
