import Dexie, { type Table } from 'dexie'
import type { SourceImport } from './imports/types'

/** Champs communs à tout ce qui se sauvegarde et se fusionne entre appareils. */
export interface Base {
  id: string
  updatedAt: number
  /** Suppression « douce » : l'élément reste pour que la suppression se propage à la fusion. */
  deleted?: boolean
}

export type TypeCompte = 'courant' | 'livret' | 'plateforme'

export interface Compte extends Base {
  type: TypeCompte
  nom: string
  etablissement?: string
  /** Solde actuel, recalculé à partir des mouvements */
  solde: number
  /** Taux annuel en %, pour les livrets */
  taux?: number
  /** Plafond de versement en €, pour les livrets */
  plafond?: number
  /** Couleur choisie (sinon attribuée automatiquement, voir couleursComptes) */
  couleur?: string
  /** Emoji choisi (sinon déduit du nom, voir emojiCompte) */
  emoji?: string
}

export type TypeMouvement = 'versement' | 'retrait' | 'interets' | 'releve'

/** Mouvement sur un livret. « releve » fixe le solde à une date (création, correction, relevé bancaire). */
export interface Mouvement extends Base {
  compteId: string
  date: string // AAAA-MM-JJ
  type: TypeMouvement
  /** Montant signé pour versement/retrait/intérêts ; solde absolu pour un relevé */
  montant: number
  libelle?: string
  /** Ordre de saisie, pour départager deux mouvements du même jour */
  cree: number
  /** Clé anti-doublon pour les mouvements importés */
  cle?: string
}

/** depense = quotidien (enveloppes) ; fixe = charges fixes (loyer, abonnements…) ; transfert = mis à part */
export type TypeCategorie = 'depense' | 'fixe' | 'revenu' | 'transfert'

export interface Categorie extends Base {
  nom: string
  emoji?: string
  couleur: string
  type: TypeCategorie
  motsCles: string[]
  ordre: number
}

export interface Operation extends Base {
  date: string // AAAA-MM-JJ
  libelle: string
  brut: string
  /** Négatif = dépense, positif = entrée d'argent */
  montant: number
  compte: string
  source: SourceImport
  categorieId: string
  /** L'utilisateur a choisi la catégorie lui-même : le classement automatique n'y touche plus */
  categorieManuelle?: boolean
  note?: string
  /** Clé anti-doublon (même opération importée deux fois) */
  cle: string
  /** Opération Dime retrouvée sur un relevé bancaire : elle est cachée, l'opération bancaire la remplace */
  fusionneDans?: string
  /** Code commerçant (paiement par carte) */
  mcc?: string
}

export type GroupeBudget = 'entree' | 'fixe' | 'investissement' | 'variable'

/** Ligne du budget prévisionnel mensuel. */
export interface LigneBudget extends Base {
  groupe: GroupeBudget
  nom: string
  /** Montant prévu par mois */
  montant: number
  /** Jour du mois (prélèvement, paie…) */
  jour?: number
  /** Pour les dépenses variables : la catégorie suivie */
  categorieId?: string
  /** Pour reconnaître l'opération sur les relevés (ex. « BOUYGUES ») */
  motCle?: string
  ordre: number
  /** Premier mois où la ligne s'applique (AAAA-MM) ; absent = depuis toujours */
  debut?: string
  /** Dernier mois où la ligne s'applique ; absent = sans fin */
  fin?: string
  /** Changements pour un seul mois : autre montant, ou ligne retirée ce mois-là */
  exceptions?: Record<string, { montant?: number; nom?: string; jour?: number; retiree?: boolean }>
}

export type TypeEnveloppe = 'PEA' | 'CTO' | 'AV' | 'PER' | 'Crypto' | 'Autre'

/** Enveloppe d'investissement : PEA, compte-titres, assurance-vie… */
export interface Enveloppe extends Base {
  nom: string
  type: TypeEnveloppe
  banque?: string
  /** Date d'ouverture (AAAA-MM-JJ) : compte pour l'antériorité fiscale du PEA */
  ouverture?: string
  /** Les espèces restent sur le compte courant (ex. CTO Trade Republic) : pas de liquidités propres */
  especesExternes?: boolean
  ordre: number
}

export interface Actif extends Base {
  enveloppeId: string
  nom: string
  isin?: string
  /** Dernier cours connu, saisi à la main */
  cours?: number
  coursDate?: string
  /** Part visée dans l'enveloppe, en % (stratégie) */
  cible?: number
  /** Cours saisis au fil du temps, pour tracer la courbe */
  historique?: { date: string; cours: number }[]
}

export type TypeTransaction = 'depot' | 'retrait' | 'achat' | 'vente' | 'dividende' | 'frais'

export interface Transaction extends Base {
  enveloppeId: string
  date: string
  type: TypeTransaction
  actifId?: string
  quantite?: number
  /** Prix unitaire */
  cours?: number
  frais?: number
  /** Montant en euros : achat = payé frais compris ; vente = reçu net de frais ; autres = montant */
  montant: number
  libelle?: string
  cle?: string
}

/** Photo du patrimoine à une date, pour tracer l'évolution. Une par jour. */
export interface Instantane extends Base {
  date: string
  total: number
  parClasse: Record<string, number>
}

/** Source d'un objectif : un compte d'épargne (`c:<id>`) ou une enveloppe d'investissement (`e:<id>`), en entier ou pour une part. */
export interface SourceObjectif {
  ref: string
  /** Part réservée à l'objectif (€). Absent : tout le solde compte. */
  montant?: number
}

/**
 * Objectif. « principal » (un seul) : liberté financière, relié à tout le patrimoine.
 * « secondaire » : montant + date, rempli par ses sources.
 */
export interface Objectif extends Base {
  type: 'principal' | 'secondaire'
  nom: string
  emoji?: string
  couleur?: string
  /** Texte libre (mise en forme légère : # titre, - puce, [ ] / [x] case) */
  note?: string
  ordre: number
  // Secondaire
  montant?: number
  /** Date cible AAAA-MM-JJ */
  date?: string
  sources?: SourceObjectif[]
  // Principal
  /** « rente » : vivre d'une rente mensuelle (capital = rente × 12 / retrait) ; « capital » : atteindre un montant */
  mode?: 'rente' | 'capital'
  /** Rente mensuelle visée (€), mode rente */
  rente?: number
  /** Montant visé (€), mode capital */
  capital?: number
  /** Année visée */
  anneeVisee?: number
  /** Ancien champ (âge visé) : sert à retrouver l'année visée avec l'année de naissance */
  ageVise?: number
  /** Facultatif : pour afficher les âges */
  anneeNaissance?: number
  /** Rendement annuel supposé, en % */
  taux?: number
  /** Taux de retrait annuel, en % (règle des 4 %) */
  tauxRetrait?: number
  /** Épargne mensuelle (€) ; absente : celle prévue au budget */
  epargneMensuelle?: number
}

/** Scénario enregistré d'un simulateur (page Simulations). */
export interface Simulation extends Base {
  nom: string
  type: 'pea' | 'avancee'
  params: Record<string, number | string | boolean>
}

export interface Reglage {
  cle: string
  valeur: unknown
}

class BasePatrimoine extends Dexie {
  comptes!: Table<Compte, string>
  mouvements!: Table<Mouvement, string>
  categories!: Table<Categorie, string>
  operations!: Table<Operation, string>
  instantanes!: Table<Instantane, string>
  budget!: Table<LigneBudget, string>
  enveloppes!: Table<Enveloppe, string>
  actifs!: Table<Actif, string>
  transactions!: Table<Transaction, string>
  objectifs!: Table<Objectif, string>
  simulations!: Table<Simulation, string>
  reglages!: Table<Reglage, string>

  constructor() {
    super('patrimoine')
    this.version(1).stores({
      comptes: 'id, type, updatedAt',
      instantanes: 'id, date',
      reglages: 'cle',
    })
    this.version(2)
      .stores({
        comptes: 'id, type, updatedAt',
        mouvements: 'id, compteId, date, cle',
        categories: 'id',
        operations: 'id, date, categorieId, source, cle, fusionneDans',
        instantanes: 'id, date',
        reglages: 'cle',
      })
      .upgrade(async (tx) => {
        // Les livrets créés avant cette version reçoivent un premier point de courbe.
        const comptes = await tx.table('comptes').toArray()
        for (const c of comptes as Compte[]) {
          if (c.type !== 'livret' || c.deleted) continue
          await tx.table('mouvements').put({
            id: `mvt-init-${c.id}`,
            compteId: c.id,
            date: jourDe(c.updatedAt),
            type: 'releve',
            montant: c.solde,
            libelle: 'Solde de départ',
            cree: c.updatedAt,
            updatedAt: c.updatedAt,
          } satisfies Mouvement)
        }
      })
    this.version(3).stores({
      comptes: 'id, type, updatedAt',
      mouvements: 'id, compteId, date, cle',
      categories: 'id',
      operations: 'id, date, categorieId, source, cle, fusionneDans',
      instantanes: 'id, date',
      budget: 'id, groupe',
      reglages: 'cle',
    })
    this.version(4).stores({
      comptes: 'id, type, updatedAt',
      mouvements: 'id, compteId, date, cle',
      categories: 'id',
      operations: 'id, date, categorieId, source, cle, fusionneDans',
      instantanes: 'id, date',
      budget: 'id, groupe',
      enveloppes: 'id',
      actifs: 'id, enveloppeId, isin',
      transactions: 'id, enveloppeId, actifId, date, cle',
      reglages: 'cle',
    })
    this.version(5).stores({
      comptes: 'id, type, updatedAt',
      mouvements: 'id, compteId, date, cle',
      categories: 'id',
      operations: 'id, date, categorieId, source, cle, fusionneDans',
      instantanes: 'id, date',
      budget: 'id, groupe',
      enveloppes: 'id',
      actifs: 'id, enveloppeId, isin',
      transactions: 'id, enveloppeId, actifId, date, cle',
      objectifs: 'id, type',
      reglages: 'cle',
    })
    this.version(6).stores({
      comptes: 'id, type, updatedAt',
      mouvements: 'id, compteId, date, cle',
      categories: 'id',
      operations: 'id, date, categorieId, source, cle, fusionneDans',
      instantanes: 'id, date',
      budget: 'id, groupe',
      enveloppes: 'id',
      actifs: 'id, enveloppeId, isin',
      transactions: 'id, enveloppeId, actifId, date, cle',
      objectifs: 'id, type',
      simulations: 'id, type',
      reglages: 'cle',
    })
  }
}

export const db = new BasePatrimoine()

/** Tables incluses dans les sauvegardes et la fusion. */
export const TABLES_SYNCHRO = ['comptes', 'mouvements', 'categories', 'operations', 'instantanes', 'budget', 'enveloppes', 'actifs', 'transactions', 'objectifs', 'simulations'] as const
export type TableSynchro = (typeof TABLES_SYNCHRO)[number]

export const nouvelId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

export const jourDe = (t: number | Date) => {
  const d = new Date(t)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const aujourdhui = () => jourDe(new Date())

export const arrondi = (n: number) => Math.round(n * 100) / 100

// ————— Livrets —————

/** Rejoue les mouvements dans l'ordre : un relevé fixe le solde, le reste s'ajoute. */
export function rejouer(mouvements: Mouvement[]): { date: string; solde: number }[] {
  const tries = mouvements.filter((m) => !m.deleted).sort((a, b) => a.date.localeCompare(b.date) || a.cree - b.cree)
  const points: { date: string; solde: number }[] = []
  let solde = 0
  for (const m of tries) {
    solde = arrondi(m.type === 'releve' ? m.montant : solde + m.montant)
    const dernier = points[points.length - 1]
    if (dernier?.date === m.date) dernier.solde = solde
    else points.push({ date: m.date, solde })
  }
  return points
}

export async function recalculerSolde(compteId: string) {
  const c = await db.comptes.get(compteId)
  if (!c) return
  const points = rejouer(await db.mouvements.where('compteId').equals(compteId).toArray())
  const solde = points.length ? points[points.length - 1].solde : 0
  if (solde !== c.solde) await db.comptes.put({ ...c, solde, updatedAt: Date.now() })
}

/** Crée ou modifie un livret. À la création, le solde saisi devient le premier point de la courbe. */
export async function enregistrerLivret(compte: Omit<Compte, 'updatedAt' | 'solde'> & { solde?: number }, soldeInitial?: number) {
  const existant = await db.comptes.get(compte.id)
  await db.comptes.put({ ...compte, solde: existant?.solde ?? soldeInitial ?? 0, updatedAt: Date.now() })
  if (!existant) {
    await ajouterMouvement(compte.id, { type: 'releve', montant: soldeInitial ?? 0, libelle: 'Solde de départ' })
  } else {
    await enregistrerInstantane()
  }
}

export async function ajouterMouvement(compteId: string, m: { type: TypeMouvement; montant: number; date?: string; libelle?: string; cle?: string }) {
  const now = Date.now()
  await db.mouvements.put({ id: nouvelId(), compteId, date: m.date ?? aujourdhui(), type: m.type, montant: arrondi(m.montant), libelle: m.libelle, cle: m.cle, cree: now, updatedAt: now })
  await recalculerSolde(compteId)
  await enregistrerInstantane()
}

export async function supprimerMouvement(id: string) {
  const m = await db.mouvements.get(id)
  if (!m) return
  await db.mouvements.put({ ...m, deleted: true, updatedAt: Date.now() })
  await recalculerSolde(m.compteId)
  await enregistrerInstantane()
}

export async function supprimerCompte(id: string) {
  const c = await db.comptes.get(id)
  if (!c) return
  await db.comptes.put({ ...c, deleted: true, updatedAt: Date.now() })
  await enregistrerInstantane()
}

// ————— Patrimoine —————

export const CLASSES = { livret: 'Épargne', invest: 'Investissements' } as const

/** Patrimoine à une date : chaque livret est rejoué jusqu'à cette date, chaque enveloppe valorisée à cette date. */
export async function enregistrerInstantane(date = aujourdhui()) {
  const { valeurEnveloppe } = await import('./invest')
  const { estEpargne } = await import('./epargne')
  const livrets = (await db.comptes.toArray()).filter(estEpargne)
  const mouvements = await db.mouvements.toArray()
  let epargne = 0
  for (const l of livrets) {
    const pts = rejouer(mouvements.filter((m) => m.compteId === l.id && m.date <= date))
    epargne += pts.length ? pts[pts.length - 1].solde : 0
  }
  const enveloppes = (await db.enveloppes.toArray()).filter((e) => !e.deleted)
  const actifs = await db.actifs.toArray()
  const transactions = await db.transactions.toArray()
  let invest = 0
  for (const e of enveloppes) invest += valeurEnveloppe(e, actifs, transactions, date)
  const parClasse = { [CLASSES.livret]: arrondi(epargne), [CLASSES.invest]: arrondi(invest) }
  const total = arrondi(epargne + invest)
  await db.instantanes.put({ id: `instantane-${date}`, date, total, parClasse, updatedAt: Date.now() })
}

// ————— Réglages —————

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
