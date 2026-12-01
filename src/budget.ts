import { libelleLisible, motCleSuggere, normaliser } from './categories'
import { arrondi, db, nouvelId, type Categorie, type LigneBudget, type Operation } from './db'

export const moisDe = (date: string) => date.slice(0, 7)

export const moisPrecedent = (m: string) => {
  const d = new Date(`${m}-01T12:00:00`)
  d.setMonth(d.getMonth() - 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Les lignes du budget telles qu'elles s'appliquent à un mois (période de validité et changements ponctuels). */
export function lignesDuMois(lignes: LigneBudget[], mois: string): LigneBudget[] {
  return lignes
    .filter((l) => !l.deleted && (!l.debut || l.debut <= mois) && (!l.fin || mois <= l.fin) && !l.exceptions?.[mois]?.retiree)
    .map((l) => {
      const e = l.exceptions?.[mois]
      return e ? { ...l, montant: e.montant ?? l.montant, nom: e.nom ?? l.nom, jour: e.jour ?? l.jour } : l
    })
}

export type Portee = 'mois' | 'suite' | 'tous'

/** Enregistre une modification de ligne selon sa portée : ce mois-ci, ce mois et les suivants, ou tous les mois. */
export async function modifierLigne(ligne: LigneBudget, nouvelle: Omit<LigneBudget, 'id' | 'updatedAt' | 'ordre'>, mois: string, portee: Portee) {
  const now = Date.now()
  if (portee === 'mois') {
    const exceptions = { ...(ligne.exceptions ?? {}), [mois]: { montant: nouvelle.montant, nom: nouvelle.nom, jour: nouvelle.jour } }
    // Mot-clé et catégorie servent à reconnaître les opérations : ils restent communs à tous les mois
    await db.budget.put({ ...ligne, motCle: nouvelle.motCle, categorieId: nouvelle.categorieId, exceptions, updatedAt: now })
    return
  }
  if (portee === 'tous' || (ligne.debut ?? '0000-00') >= mois) {
    const garder = portee === 'tous' ? {} : Object.fromEntries(Object.entries(ligne.exceptions ?? {}).filter(([m]) => m < mois))
    await db.budget.put({ ...ligne, ...nouvelle, debut: ligne.debut, fin: ligne.fin, exceptions: Object.keys(garder).length ? garder : undefined, updatedAt: now })
    return
  }
  // « Ce mois et les suivants » : l'ancienne version s'arrête le mois d'avant, une nouvelle prend le relais
  const passees = Object.fromEntries(Object.entries(ligne.exceptions ?? {}).filter(([m]) => m < mois))
  await db.budget.put({ ...ligne, fin: moisPrecedent(mois), exceptions: Object.keys(passees).length ? passees : undefined, updatedAt: now })
  await db.budget.put({ ...ligne, ...nouvelle, id: nouvelId(), debut: mois, fin: ligne.fin, exceptions: undefined, updatedAt: now })
}

/** Retire une ligne selon sa portée. */
export async function retirerLigne(ligne: LigneBudget, mois: string, portee: Portee) {
  const now = Date.now()
  if (portee === 'mois') {
    await db.budget.put({ ...ligne, exceptions: { ...(ligne.exceptions ?? {}), [mois]: { retiree: true } }, updatedAt: now })
  } else if (portee === 'tous' || (ligne.debut ?? '0000-00') >= mois) {
    await db.budget.put({ ...ligne, deleted: true, updatedAt: now })
  } else {
    await db.budget.put({ ...ligne, fin: moisPrecedent(mois), updatedAt: now })
  }
}

/** L'opération correspond-elle au mot-clé d'une ligne du budget ? */
export const correspond = (o: Operation, motCle?: string) => !!motCle && normaliser(`${o.brut} ${o.libelle}`).includes(normaliser(motCle))

export interface SuiviLigne {
  ligne: LigneBudget
  /** Montant réellement passé ce mois-ci (valeur positive) */
  reel: number
  /** Pour une charge/entrée fixe : vue sur un relevé ce mois-ci */
  passe: boolean
}

export interface SuiviBudget {
  entrees: SuiviLigne[]
  fixes: SuiviLigne[]
  investissements: SuiviLigne[]
  variables: SuiviLigne[]
  totaux: { entrees: number; fixes: number; investissements: number; variables: number; marge: number }
  /** Dépenses variables du mois (catégories suivies) */
  depenseVariables: number
  /** Dépenses du mois qui ne correspondent à aucune ligne du budget */
  horsBudget: number
}

export function suivre(lignes: LigneBudget[], ops: Operation[], categories: Categorie[], mois: string): SuiviBudget {
  const duMois = ops.filter((o) => !o.deleted && !o.fusionneDans && moisDe(o.date) === mois)
  const typeDe = new Map(categories.map((c) => [c.id, c.type]))
  const actives = lignesDuMois(lignes, mois).sort((a, b) => a.ordre - b.ordre)
  const utilisees = new Set<string>()

  const suiviFixe = (l: LigneBudget, signe: 1 | -1): SuiviLigne => {
    // Reconnaissance par mot-clé, sinon par catégorie si aucune autre ligne ne l'utilise
    const seule = l.categorieId && actives.filter((x) => x.categorieId === l.categorieId && x.groupe === l.groupe).length === 1
    const ops = duMois.filter((o) => Math.sign(o.montant) === signe && !utilisees.has(o.id) && (l.motCle ? correspond(o, l.motCle) : seule && o.categorieId === l.categorieId))
    ops.forEach((o) => utilisees.add(o.id))
    const reel = arrondi(ops.reduce((a, o) => a + Math.abs(o.montant), 0))
    return { ligne: l, reel, passe: reel >= l.montant * 0.9 && reel > 0 }
  }

  const entrees = actives.filter((l) => l.groupe === 'entree').map((l) => suiviFixe(l, 1))
  const fixes = actives.filter((l) => l.groupe === 'fixe').map((l) => suiviFixe(l, -1))
  const investissements = actives.filter((l) => l.groupe === 'investissement').map((l) => suiviFixe(l, -1))
  const variables = actives
    .filter((l) => l.groupe === 'variable')
    .map((l) => {
      const ops = duMois.filter((o) => o.categorieId === l.categorieId && !utilisees.has(o.id))
      ops.forEach((o) => utilisees.add(o.id))
      return { ligne: l, reel: arrondi(-ops.reduce((a, o) => a + o.montant, 0)), passe: false }
    })

  const horsBudget = arrondi(
    -duMois.filter((o) => !utilisees.has(o.id) && o.montant < 0 && typeDe.get(o.categorieId) === 'depense').reduce((a, o) => a + o.montant, 0),
  )
  const somme = (l: SuiviLigne[]) => arrondi(l.reduce((a, s) => a + s.ligne.montant, 0))
  const t = { entrees: somme(entrees), fixes: somme(fixes), investissements: somme(investissements), variables: somme(variables) }
  return {
    entrees,
    fixes,
    investissements,
    variables,
    totaux: { ...t, marge: arrondi(t.entrees - t.fixes - t.investissements - t.variables) },
    depenseVariables: arrondi(variables.reduce((a, s) => a + s.reel, 0)),
    horsBudget,
  }
}

export interface Suggestion {
  nom: string
  montant: number
  jour: number
  motCle: string
  categorieId?: string
}

/** Propose des lignes fixes à partir des relevés des 3 derniers mois (prélèvements, revenus réguliers, versements). */
export function suggestions(groupe: 'entree' | 'fixe' | 'investissement', ops: Operation[], categories: Categorie[], dejaLa: LigneBudget[]): Suggestion[] {
  const limite = new Date()
  limite.setMonth(limite.getMonth() - 3)
  const depuis = limite.toISOString().slice(0, 10)
  const cat = new Map(categories.map((c) => [c.id, c]))
  const retenues = ops.filter((o) => {
    if (o.deleted || o.fusionneDans || o.date < depuis || o.source === 'dime' || o.source === 'manuel') return false
    const c = cat.get(o.categorieId)
    if (Math.abs(o.montant) < 5) return false
    if (groupe === 'entree') return o.montant > 0 && ['cat-salaire', 'cat-aides'].includes(o.categorieId)
    if (groupe === 'investissement') return o.montant < 0 && o.categorieId === 'cat-investissements'
    return o.montant < 0 && (c?.type === 'fixe' || (c?.type === 'depense' && /PRELEVEMENT|PRLV/i.test(o.brut)))
  })
  const parCle = new Map<string, Operation[]>()
  for (const o of retenues) {
    const k = motCleSuggere(o.libelle)
    if (!k) continue
    parCle.set(k, [...(parCle.get(k) ?? []), o])
  }
  const deja = dejaLa.filter((l) => !l.deleted && l.motCle).map((l) => normaliser(l.motCle!))
  return [...parCle.entries()]
    .filter(([k]) => !deja.some((d) => normaliser(k).includes(d) || d.includes(normaliser(k))))
    .map(([motCle, liste]) => {
      const derniere = liste.sort((a, b) => b.date.localeCompare(a.date))[0]
      return { nom: nomCourt(derniere.libelle), montant: Math.abs(derniere.montant), jour: Number(derniere.date.slice(8, 10)), motCle, categorieId: derniere.categorieId }
    })
    .sort((a, b) => b.montant - a.montant)
    .slice(0, 8)
}

/** Nom court et lisible pour une ligne de budget : « Virement de CAF DE L HERAULT 4881… » → « Caf de l'Hérault »… au plus 4 mots. */
export function nomCourt(libelle: string): string {
  const mots = libelleLisible(libelle)
    .replace(/^Virement (de|à|pour) /i, '')
    .split(/[\s/]+/)
    .filter((m) => m && !/\d/.test(m))
    .slice(0, 4)
  const s = mots.join(' ')
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : libelleLisible(libelle)
}

/** Moyenne mensuelle dépensée dans une catégorie sur les 3 derniers mois qui ont des données. */
export function moyenneCategorie(categorieId: string, ops: Operation[]): number | null {
  const parMois = new Map<string, number>()
  for (const o of ops) {
    if (o.deleted || o.fusionneDans || o.categorieId !== categorieId || o.montant >= 0) continue
    parMois.set(moisDe(o.date), (parMois.get(moisDe(o.date)) ?? 0) - o.montant)
  }
  const derniers = [...parMois.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 3)
  if (!derniers.length) return null
  return Math.round(derniers.reduce((a, [, v]) => a + v, 0) / derniers.length)
}
