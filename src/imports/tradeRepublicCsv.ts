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
    ['datetime', 'date', 'account_type', 'category', 'type', 'asset_class', 'name', 'symbol', 'shares', 'price', 'amount', 'fee', 'description', 'counterparty_name', 'payment_reference'].map((n) => [n, col(n)]),
  ) as Record<string, number>

  const operations: OperationLue[] = []
  const parEnveloppe = new Map<'PEA' | 'CTO' | 'Crypto', OperationInvestLue[]>()
  const ajouterInvest = (env: 'PEA' | 'CTO' | 'Crypto', o: OperationInvestLue) => parEnveloppe.set(env, [...(parEnveloppe.get(env) ?? []), o])

  for (const l of lignes.slice(1)) {
    const c = decouperCsv(l, sep)
    const v = (n: string) => (C[n] >= 0 ? (c[C[n]] ?? '').trim() : '')
    const date = (v('date') || v('datetime')).slice(0, 10)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue
    const compte = v('account_type').toUpperCase()
    const estPea = /PEA|TAX/.test(compte)
    const categorie = v('category').toUpperCase()
    const type = v('type').toUpperCase().replace(/[\s-]+/g, '_')
    const classe = v('asset_class').toUpperCase()
    const symbole = v('symbol').toUpperCase()
    const parts = nombre(v('shares'))
    const montant = nombre(v('amount')) ?? 0
    const frais = Math.abs(nombre(v('fee')) ?? 0)
    const prix = nombre(v('price'))
    const nom = v('name')
    const tiers = v('counterparty_name')
    const description = v('description')
    const texteLigne = `${type} ${categorie} ${description}`.replace(/_/g, ' ')

    const estTitre = !!parts && Math.abs(parts) > 0 && (ISIN.test(symbole) || classe === 'CRYPTO' || !!nom)
    const env: 'PEA' | 'CTO' | 'Crypto' = estPea ? 'PEA' : classe === 'CRYPTO' ? 'Crypto' : 'CTO'

    // 1. Ordres et titres reçus
    if (estTitre) {
      const vente = /SELL|VENTE/.test(type) || (parts ?? 0) < 0 || (montant > 0 && !/RECEIPT|DELIVERY|GIFT|BONUS/.test(`${type} ${categorie}`))
      const gratuit = /RECEIPT|DELIVERY|GIFT|BONUS|REWARD/.test(`${type} ${categorie}`) && Math.abs(montant) < 0.005
      const q = Math.abs(parts!)
      ajouterInvest(env, {
        date,
        type: vente ? 'vente' : 'achat',
        isin: ISIN.test(symbole) ? symbole : undefined,
        nom: nom ? nomActif(nom) : symbole,
        quantite: q,
        cours: prix && prix > 0 ? prix : undefined,
        frais: frais && !gratuit ? frais : undefined,
        montant: gratuit ? 0 : Math.abs(montant),
        libelle: gratuit ? 'Reçu gratuitement' : /SAVINGS|PLAN/.test(type) ? 'Plan d’investissement' : undefined,
      })
    }
    // 2. Dividendes
    else if (/DIVIDEND|DISTRIBUTION/.test(texteLigne) && montant > 0) {
      ajouterInvest(env, { date, type: 'dividende', isin: ISIN.test(symbole) ? symbole : undefined, nom: nom ? nomActif(nom) : undefined, montant })
    }
    // 3. Versements et retraits sur le PEA
    else if (estPea) {
      if (montant > 0 && !/INTEREST/.test(texteLigne)) ajouterInvest('PEA', { date, type: 'depot', montant, libelle: 'Versement' })
      else if (montant < 0 && !/FEE|TAX/.test(texteLigne)) ajouterInvest('PEA', { date, type: 'retrait', montant: -montant, libelle: 'Retrait' })
    }

    // 4. Opérations du compte espèces (dépenses, virements, intérêts…), comme sur le relevé PDF
    if (!estPea && Math.abs(montant) >= 0.005) {
      const libelle = (tiers || (estTitre ? `Investissement ${nom ? nomActif(nom) : symbole}` : '') || description || nom || type.replace(/_/g, ' ').toLowerCase()).slice(0, 90)
      operations.push({
        date,
        libelle,
        brut: [type.replace(/_/g, ' '), tiers, description, v('payment_reference'), estTitre ? 'SAVINGS PLAN INVESTISSEMENT' : ''].filter(Boolean).join(' '),
        montant,
        compte: 'Trade Republic',
        categorieForcee: estTitre || /PEA/.test(`${description} ${tiers}`.toUpperCase()) ? 'cat-investissements' : undefined,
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
