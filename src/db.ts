import Dexie, { type Table } from 'dexie'

/** Champs communs à tout ce qui se sauvegarde et se fusionne entre appareils. */
export interface Base {
  id: string
  updatedAt: number
  /** Suppression « douce » : l'élément reste pour que la suppression se propage à la fusion. */
  deleted?: boolean
}

export type TypeCompte = 'courant' | 'livret'

export interface Compte extends Base {
  type: TypeCompte
  nom: string
  etablissement?: string
  solde: number
  /** Taux annuel en %, pour les livrets */
  taux?: number
  /** Plafond de versement en €, pour les livrets */
  plafond?: number
}

/** Photo du patrimoine à une date, pour tracer l'évolution. Une par jour. */
export interface Instantane extends Base {
  date: string // AAAA-MM-JJ
  total: number
  parClasse: Record<string, number>
}

export interface Reglage {
  cle: string
  valeur: unknown
}

class BasePatrimoine extends Dexie {
  comptes!: Table<Compte, string>
  instantanes!: Table<Instantane, string>
  reglages!: Table<Reglage, string>

  constructor() {
    super('patrimoine')
    this.version(1).stores({
      comptes: 'id, type, updatedAt',
      instantanes: 'id, date',
      reglages: 'cle',
    })
  }
}

export const db = new BasePatrimoine()

/** Tables incluses dans les sauvegardes et la fusion. */
export const TABLES_SYNCHRO = ['comptes', 'instantanes'] as const
export type TableSynchro = (typeof TABLES_SYNCHRO)[number]

export const nouvelId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

export const aujourdhui = () => {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const j = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${j}`
}

export const CLASSES: Record<TypeCompte, string> = {
  courant: 'Comptes courants',
  livret: 'Épargne',
}

export async function enregistrerCompte(compte: Omit<Compte, 'updatedAt'>) {
  await db.comptes.put({ ...compte, updatedAt: Date.now() })
  await enregistrerInstantane()
}

export async function supprimerCompte(id: string) {
  const c = await db.comptes.get(id)
  if (!c) return
  await db.comptes.put({ ...c, deleted: true, updatedAt: Date.now() })
  await enregistrerInstantane()
}

/** Recalcule le patrimoine du jour et l'enregistre (écrase celui du même jour). */
export async function enregistrerInstantane() {
  const comptes = (await db.comptes.toArray()).filter((c) => !c.deleted)
  const parClasse: Record<string, number> = {}
  for (const c of comptes) {
    const classe = CLASSES[c.type]
    parClasse[classe] = arrondi((parClasse[classe] ?? 0) + c.solde)
  }
  const total = arrondi(Object.values(parClasse).reduce((a, b) => a + b, 0))
  const date = aujourdhui()
  await db.instantanes.put({ id: `instantane-${date}`, date, total, parClasse, updatedAt: Date.now() })
}

export const arrondi = (n: number) => Math.round(n * 100) / 100

export async function lireReglage<T>(cle: string, defaut: T): Promise<T> {
  const r = await db.reglages.get(cle)
  return r ? (r.valeur as T) : defaut
}

export async function ecrireReglage(cle: string, valeur: unknown) {
  await db.reglages.put({ cle, valeur })
}

/** Demande au navigateur de ne pas effacer les données en cas de manque de place. */
export async function demanderStockagePersistant() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) {
      await navigator.storage.persist()
    }
  } catch {
    // Pas grave : la sauvegarde manuelle reste la vraie sécurité.
  }
}
