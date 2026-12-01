import { iso, lireNombreFr, MOIS_FR, type ElementTexte, type OperationLue, type ReleveLu } from './types'

export const estTradeRepublic = (el: ElementTexte[]) => el.some((e) => /TRADE REPUBLIC/i.test(e.str))

const MONTANT_EUR = /-?\d[\d\s.]*,\d{2}\s*€/g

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

  // Le relevé contient d'abord le compte courant, puis d'autres produits (PEA…) : on s'arrête au 2e « SOLDE DÉBUT DE PÉRIODE ».
  const debuts = elements.filter((e) => /SOLDE DÉBUT DE PÉRIODE/i.test(e.str)).sort((a, b) => a.page - b.page || b.y - a.y)
  const fin = debuts[1]
  const transactions = elements.find((e) => /^TRANSACTIONS$/i.test(e.str.trim()))
  const dansLaZone = (e: ElementTexte) => {
    if (transactions && (e.page < transactions.page || (e.page === transactions.page && e.y >= transactions.y))) return false
    if (fin && (e.page > fin.page || (e.page === fin.page && e.y <= fin.y + 1))) return false
    return true
  }
  const zone = elements.filter(dansLaZone)

  const operations: OperationLue[] = []
  const pages = [...new Set(zone.map((e) => e.page))]

  for (const page of pages) {
    const el = zone.filter((e) => e.page === page)
    const colEntree = el.find((e) => /^ENTRÉE$/i.test(e.str.trim()))?.x ?? 428
    const colSortie = el.find((e) => /^SORTIE$/i.test(e.str.trim()))?.x ?? 459
    const colSolde = el.find((e) => /^SOLDE$/i.test(e.str.trim()))?.x ?? 500
    const enTete = el.find((e) => /^DESCRIPTION$/i.test(e.str.trim()))?.y ?? Infinity

    // Montants : regroupés par ligne
    const lignesMontants: { y: number; entree?: number; sortie?: number }[] = []
    for (const e of el) {
      if (e.y >= enTete - 1) continue
      if (e.x < colEntree - 8) {
        // Parfois le montant est collé à la fin de la description : « Incoming transfer from … 100,00 € »
        const colle = e.x > 120 && e.str.match(/(\d[\d\s.]*,\d{2})\s*€\s*$/)
        if (!colle) continue
        let ligne = lignesMontants.find((l) => Math.abs(l.y - e.y) <= 2)
        if (!ligne) lignesMontants.push((ligne = { y: e.y }))
        const fin = e.x + e.w
        if (fin < colSortie + 6) ligne.entree = Math.abs(lireNombreFr(colle[1]))
        else ligne.sortie = Math.abs(lireNombreFr(colle[1]))
        continue
      }
      const jetons = e.str.match(MONTANT_EUR)
      if (!jetons) continue
      let ligne = lignesMontants.find((l) => Math.abs(l.y - e.y) <= 2)
      if (!ligne) lignesMontants.push((ligne = { y: e.y }))
      jetons.forEach((j, i) => {
        const v = Math.abs(lireNombreFr(j))
        if (i > 0) return // le jeton suivant dans le même morceau est le solde
        const dE = Math.abs(e.x - colEntree)
        const dS = Math.abs(e.x - colSortie)
        if (e.x >= colSolde - 14 && dS > 12) return // colonne solde
        if (dE < dS) ligne!.entree = v
        else ligne!.sortie = v
      })
    }

    for (const lm of lignesMontants) {
      if (lm.entree == null && lm.sortie == null) continue
      const proches = el.filter((e) => Math.abs(e.y - lm.y) <= 9.5)
      const type = proches.filter((e) => e.x >= 95 && e.x < 138).sort((a, b) => b.y - a.y).map((e) => e.str).join(' ')
      let description = proches
        .filter((e) => e.x >= 138 && e.x < colEntree - 8)
        .sort((a, b) => b.y - a.y)
        .map((e) => e.str.replace(/\s*\d[\d\s.]*,\d{2}\s*€\s*$/, ''))
        .join(' ')
      if (!description.trim()) description = type
      const dateEl = el.filter((e) => e.x < 95 && Math.abs(e.y - lm.y) <= 11)
      const jour = dateEl.find((e) => /^\d{1,2}$/.test(e.str.trim()))
      const mois = dateEl.find((e) => /^\p{L}+\.?$/u.test(e.str.trim()))
      const annee = dateEl.find((e) => /^\d{4}$/.test(e.str.trim()))
      if (!jour || !mois || !annee) continue
      const m = MOIS_FR[mois.str.trim().replace('.', '').toLowerCase()]
      if (!m) continue
      const montant = lm.entree != null ? lm.entree : -lm.sortie!
      operations.push({
        date: iso(Number(annee.str), m, Number(jour.str)),
        libelle: description.replace(/\s*\((?:[A-Z]{2}\d{2}[A-Z0-9]+)\)\s*$/, '').replace(/\s+/g, ' ').trim().slice(0, 90),
        brut: `${type} ${description}`.replace(/\s+/g, ' ').trim(),
        montant,
        compte: 'Trade Republic',
      })
    }
  }

  operations.sort((a, b) => a.date.localeCompare(b.date))
  return { source: 'trade-republic', titulaire, periode, operations, soldesLivrets: [], mouvementsLivrets: [] }
}
