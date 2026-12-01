import { iso, lireNombreFr, MOIS_FR, type ElementTexte, type OperationInvestLue, type OperationLue, type ReleveLu } from './types'

export const estTradeRepublic = (el: ElementTexte[]) => el.some((e) => /TRADE REPUBLIC/i.test(e.str))

const MONTANT_EUR = /-?\d[\d\s.]*,\d{2}\s*€/g
const avant = (a: ElementTexte, b: ElementTexte) => a.page < b.page || (a.page === b.page && a.y > b.y)

interface Ligne {
  date: string
  type: string
  description: string
  entree?: number
  sortie?: number
}

/** Lit le tableau « TRANSACTIONS » d'une section du relevé. */
function lireTransactions(zone: ElementTexte[]): Ligne[] {
  const lignes: Ligne[] = []
  for (const page of [...new Set(zone.map((e) => e.page))]) {
    const el = zone.filter((e) => e.page === page)
    const colEntree = el.find((e) => /^ENTRÉE$/i.test(e.str.trim()))?.x ?? 428
    const colSortie = el.find((e) => /^SORTIE$/i.test(e.str.trim()))?.x ?? 459
    const colSolde = el.find((e) => /^SOLDE$/i.test(e.str.trim()))?.x ?? 500
    const enTete = el.find((e) => /^DESCRIPTION$/i.test(e.str.trim()))?.y ?? Infinity

    const montants: { y: number; entree?: number; sortie?: number }[] = []
    const ligneA = (y: number) => {
      let l = montants.find((m) => Math.abs(m.y - y) <= 2)
      if (!l) montants.push((l = { y }))
      return l
    }
    for (const e of el) {
      if (e.y >= enTete - 1) continue
      if (e.x < colEntree - 8) {
        // Parfois le montant est collé à la fin de la description : « Incoming transfer from … 100,00 € »
        const colle = e.x > 120 && e.str.match(/(\d[\d\s.]*,\d{2})\s*€\s*$/)
        if (!colle) continue
        const l = ligneA(e.y)
        if (e.x + e.w < colSortie + 6) l.entree = Math.abs(lireNombreFr(colle[1]))
        else l.sortie = Math.abs(lireNombreFr(colle[1]))
        continue
      }
      const jetons = e.str.match(MONTANT_EUR)
      if (!jetons) continue
      const v = Math.abs(lireNombreFr(jetons[0])) // un 2e jeton dans le même morceau est le solde
      const dE = Math.abs(e.x - colEntree)
      const dS = Math.abs(e.x - colSortie)
      if (e.x >= colSolde - 14 && dS > 12) {
        ligneA(e.y)
        continue // colonne solde
      }
      const l = ligneA(e.y)
      if (dE < dS) l.entree = v
      else l.sortie = v
    }

    for (const lm of montants) {
      if (lm.entree == null && lm.sortie == null) continue
      const proches = el.filter((e) => Math.abs(e.y - lm.y) <= 9.5)
      const type = proches.filter((e) => e.x >= 95 && e.x < 138).sort((a, b) => b.y - a.y).map((e) => e.str).join(' ')
      let description = proches
        .filter((e) => e.x >= 138 && e.x < colEntree - 8)
        .sort((a, b) => b.y - a.y)
        .map((e) => e.str.replace(/\s*\d[\d\s.]*,\d{2}\s*€\s*$/, ''))
        .join(' ')
      if (!description.trim()) description = type
      // Date : « 01 » / « nov. » / « 2026 » sur trois lignes, ou « 16 nov. » / « 2026 »
      const morceaux = el
        .filter((e) => e.x < 95 && Math.abs(e.y - lm.y) <= 11)
        .sort((a, b) => b.y - a.y)
        .map((e) => e.str.trim())
        .join(' ')
      const d = morceaux.match(/(\d{1,2})\s+(\p{L}+)\.?\s+(\d{4})/u)
      if (!d) continue
      const m = MOIS_FR[d[2].toLowerCase()]
      if (!m) continue
      lignes.push({ date: iso(Number(d[3]), m, Number(d[1])), type, description: description.replace(/\s+/g, ' ').trim(), entree: lm.entree, sortie: lm.sortie })
    }
  }
  return lignes.sort((a, b) => a.date.localeCompare(b.date))
}

/** « BNP PARIBAS EASY FR - BNP PARIBAS EASY S&P 500 UCITS ETF EUR C CAPITALISATION » → « BNP Paribas Easy S&P 500 » */
export function nomActif(brut: string): string {
  let s = brut.includes(' - ') ? brut.split(' - ').pop()! : brut
  s = s.replace(/\s+(UCITS|ETF|EUR|USD|ACC|DIST|C CAPITALISATION|CAPITALISATION|\(ACC\)).*$/i, '').trim() || brut
  if (s === s.toUpperCase())
    s = s
      .toLowerCase()
      .replace(/(^|[\s(-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
      .replace(/\bBnp\b/g, 'BNP')
      .replace(/\bS&p\b/g, 'S&P')
      .replace(/\bMsci\b/g, 'MSCI')
  return s
}

const ORDRE = /([A-Z]{2}[A-Z0-9]{9}\d)\s+(.+?),\s*quantity:\s*([\d.,]+)/i

/** Transforme les lignes d'une section en opérations d'investissement (ordres, versements, dividendes). */
function versInvest(lignes: Ligne[], estPea: boolean): OperationInvestLue[] {
  const ops: OperationInvestLue[] = []
  for (const l of lignes) {
    const o = l.description.match(ORDRE)
    if (o) {
      const quantite = Number(o[3].replace(',', '.'))
      const montant = l.sortie ?? l.entree ?? 0
      if (!quantite || !montant) continue
      const vente = /sell|vente|verkauf/i.test(`${l.type} ${l.description}`) || (l.entree != null && l.sortie == null)
      ops.push({
        date: l.date,
        type: vente ? 'vente' : 'achat',
        isin: o[1],
        nom: nomActif(o[2]),
        quantite,
        montant,
        libelle: /savings plan/i.test(l.description) ? 'Plan d’investissement' : undefined,
      })
      continue
    }
    const div = l.description.match(/dividend.*?([A-Z]{2}[A-Z0-9]{9}\d)/i)
    if (div && l.entree) {
      ops.push({ date: l.date, type: 'dividende', isin: div[1], montant: l.entree })
      continue
    }
    if (estPea && /versement|deposit|einzahlung/i.test(l.description) && l.entree) {
      ops.push({ date: l.date, type: 'depot', montant: l.entree, libelle: 'Versement' })
      continue
    }
    if (estPea && /retrait|withdraw/i.test(l.description) && l.sortie) {
      ops.push({ date: l.date, type: 'retrait', montant: l.sortie, libelle: 'Retrait' })
    }
  }
  return ops
}

export function lireTradeRepublic(elements: ElementTexte[]): ReleveLu {
  // Titulaire : nom en majuscules en haut à gauche de la première page
  const titulaire: string[] = []
  const nom = elements
    .filter((e) => e.page === 1 && e.x < 120 && e.y > 640 && e.y < 720 && /^[A-ZÀ-Ý' -]{6,}$/.test(e.str.trim()))
    .sort((a, b) => b.y - a.y)[0]
  if (nom) {
    const mots = nom.str.trim().split(/\s+/)
    if (mots.length >= 2) {
      titulaire.push(mots[mots.length - 1])
      if (mots.length >= 3) titulaire.push(mots.slice(0, -1).join(' '))
    }
  }
  const periode = elements.find((e) => /\d{2} \p{L}+\.? \d{4} - \d{2} \p{L}+\.? \d{4}/u.test(e.str))?.str

  // Le relevé enchaîne des sections (compte courant, compte PEA…), chacune commence par « SYNTHÈSE DU RELEVÉ DE COMPTE ».
  const debuts = elements.filter((e) => /SYNTHÈSE DU RELEVÉ/i.test(e.str)).sort((a, b) => a.page - b.page || b.y - a.y)
  const sections = debuts.map((debut, i) => {
    const suivant = debuts[i + 1]
    const zone = elements.filter((e) => !avant(e, debut) && (!suivant || avant(e, suivant)))
    const produit = zone.find((e) => e.x < 120 && /^Compte\b/i.test(e.str.trim()))?.str.trim() ?? 'Compte courant'
    const titre = zone.find((e) => /^TRANSACTIONS$/i.test(e.str.trim()))
    const fin = zone.find((e) => /^(COMPTES ESPÈCES|FONDS MONÉTAIRE|REMARQUES SUR)/i.test(e.str.trim()))
    const tableau = zone.filter((e) => (!titre || avant(titre, e)) && (!fin || avant(e, fin)))
    return { produit, lignes: lireTransactions(tableau) }
  })
  if (!sections.length) sections.push({ produit: 'Compte courant', lignes: lireTransactions(elements) })

  const operations: OperationLue[] = []
  const investissements: NonNullable<ReleveLu['investissements']> = []
  for (const s of sections) {
    const estPea = /PEA/i.test(s.produit)
    if (!estPea) {
      for (const l of s.lignes) {
        operations.push({
          date: l.date,
          libelle: l.description.replace(/\s*\((?:[A-Z]{2}\d{2}[A-Z0-9]+)\)\s*$/, '').slice(0, 90),
          brut: `${l.type} ${l.description}`.trim(),
          montant: l.entree != null ? l.entree : -(l.sortie ?? 0),
          compte: 'Trade Republic',
        })
      }
    }
    const ops = versInvest(s.lignes, estPea)
    if (ops.length) investissements.push({ enveloppe: estPea ? 'PEA' : 'CTO', banque: 'Trade Republic', ops })
  }

  return { source: 'trade-republic', titulaire, periode, operations, soldesLivrets: [], mouvementsLivrets: [], investissements }
}
