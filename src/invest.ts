import { arrondi, aujourdhui, db, enregistrerInstantane, nouvelId, type Actif, type Enveloppe, type Transaction, type TypeEnveloppe } from './db'
import type { OperationInvestLue } from './imports/types'
import { normaliser } from './categories'

export const TYPES_ENVELOPPE: Record<TypeEnveloppe, { nom: string; couleur: string; fond: string; emoji: string }> = {
  PEA: { nom: 'PEA', couleur: '#38BDF8', fond: '#0F2236', emoji: '🇫🇷' },
  CTO: { nom: 'Compte-titres', couleur: '#818CF8', fond: '#191C3A', emoji: '🌍' },
  AV: { nom: 'Assurance-vie', couleur: '#A78BFA', fond: '#1F1A36', emoji: '🛡️' },
  PER: { nom: 'PER', couleur: '#F472B6', fond: '#2A1525', emoji: '🏖️' },
  Crypto: { nom: 'Crypto', couleur: '#FBBF24', fond: '#2A2214', emoji: '🪙' },
  Autre: { nom: 'Autre', couleur: '#94A3B8', fond: '#1A2133', emoji: '💼' },
}

/** Plafond de versements d'un PEA classique. */
export const PLAFOND_PEA = 150000

export interface Position {
  actif: Actif
  quantite: number
  /** Coût de revient restant (frais compris) */
  cout: number
  /** Prix de revient unitaire */
  pru: number
  cours: number
  /** Le cours vient d'une saisie (sinon : dernier ordre) */
  coursSaisi: boolean
  coursDate?: string
  valeur: number
  plusValue: number
  /** Part dans la valeur des positions de l'enveloppe */
  poids: number
}

export interface Bilan {
  depots: number
  retraits: number
  achats: number
  ventes: number
  dividendes: number
  frais: number
  liquidites: number
  /** Faux quand les espèces ne sont pas suivies dans l'enveloppe (compte courant externe, ou aucun dépôt saisi) */
  especesSuivies: boolean
  /** Argent mis de sa poche (net) */
  investi: number
  valeurPositions: number
  valeur: number
  plusValue: number
  performance: number
  positions: Position[]
  nbOrdres: number
}

/** Dernier cours connu d'un actif à une date : cours saisis à la main ou prix des ordres, le plus récent gagne. */
export function coursA(actif: Actif, tx: Transaction[], date = '9999-12-31'): { cours: number; date: string; saisi: boolean } | null {
  const points: { cours: number; date: string; saisi: boolean }[] = []
  for (const h of actif.historique ?? []) points.push({ ...h, saisi: true })
  if (actif.cours != null && actif.coursDate) points.push({ cours: actif.cours, date: actif.coursDate, saisi: true })
  for (const t of tx) {
    if (t.deleted || t.actifId !== actif.id || !t.quantite || (t.type !== 'achat' && t.type !== 'vente')) continue
    const c = t.cours ?? t.montant / t.quantite
    if (c > 0) points.push({ cours: c, date: t.date, saisi: false })
  }
  const avant = points.filter((p) => p.date <= date).sort((a, b) => a.date.localeCompare(b.date) || Number(a.saisi) - Number(b.saisi))
  return avant.length ? avant[avant.length - 1] : null
}

/** Calcule tout ce qu'il faut savoir d'une enveloppe, éventuellement à une date passée. */
export function bilanEnveloppe(e: Enveloppe, tousActifs: Actif[], toutes: Transaction[], date?: string): Bilan {
  const propres = toutes.filter((t) => t.enveloppeId === e.id && !t.deleted)
  // Sans aucun dépôt ni retrait saisi, on ne peut pas suivre les espèces : on suit l'argent investi (achats − ventes),
  // sinon chaque achat creuserait une « caisse » négative (cas d'une enveloppe crypto créée à la main).
  const externe = !!e.especesExternes || !propres.some((t) => t.type === 'depot' || t.type === 'retrait')
  const tx = propres.filter((t) => !date || t.date <= date).sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt - b.updatedAt)
  const actifs = tousActifs.filter((a) => a.enveloppeId === e.id && !a.deleted)
  const b = { depots: 0, retraits: 0, achats: 0, ventes: 0, dividendes: 0, frais: 0 }
  const parActif = new Map<string, { q: number; cout: number; dernierCours?: number }>()
  for (const t of tx) {
    b.frais += t.frais ?? 0
    if (t.type === 'depot') b.depots += t.montant
    else if (t.type === 'retrait') b.retraits += t.montant
    else if (t.type === 'dividende') b.dividendes += t.montant
    else if (t.type === 'frais') b.frais += t.montant
    else if (t.actifId && t.quantite) {
      const p = parActif.get(t.actifId) ?? { q: 0, cout: 0 }
      if (t.type === 'achat') {
        b.achats += t.montant
        p.cout += t.montant
        p.q += t.quantite
      } else {
        b.ventes += t.montant
        const part = p.q > 0 ? Math.min(1, t.quantite / p.q) : 0
        p.cout -= p.cout * part
        p.q = Math.max(0, p.q - t.quantite)
      }
      p.dernierCours = t.cours ?? (t.quantite ? t.montant / t.quantite : undefined)
      parActif.set(t.actifId, p)
    }
  }
  const positions: Position[] = []
  for (const a of actifs) {
    const p = parActif.get(a.id)
    if (!p || p.q < 1e-9) continue
    const c = coursA(a, tx, date)
    const cours = c?.cours ?? p.dernierCours ?? 0
    const valeur = p.q * cours
    positions.push({ actif: a, quantite: p.q, cout: p.cout, pru: p.cout / p.q, cours, coursSaisi: !!c?.saisi, coursDate: c?.date, valeur, plusValue: valeur - p.cout, poids: 0 })
  }
  const valeurPositions = positions.reduce((s, p) => s + p.valeur, 0)
  positions.forEach((p) => (p.poids = valeurPositions ? p.valeur / valeurPositions : 0))
  positions.sort((x, y) => y.valeur - x.valeur)
  const fraisSeuls = tx.filter((t) => t.type === 'frais').reduce((s, t) => s + t.montant, 0)
  // Espèces externes : l'argent part du compte courant à l'achat et y revient à la vente ou au dividende.
  const liquidites = externe ? 0 : b.depots - b.retraits - b.achats + b.ventes + b.dividendes - fraisSeuls
  const investi = externe ? b.achats - b.ventes - b.dividendes + fraisSeuls : b.depots - b.retraits
  const valeur = valeurPositions + liquidites
  const plusValue = valeur - investi
  return {
    ...Object.fromEntries(Object.entries(b).map(([k, v]) => [k, arrondi(v)])),
    liquidites: arrondi(liquidites),
    especesSuivies: !externe,
    investi: arrondi(investi),
    valeurPositions: arrondi(valeurPositions),
    valeur: arrondi(valeur),
    plusValue: arrondi(plusValue),
    performance: investi > 0 ? plusValue / investi : 0,
    positions,
    nbOrdres: tx.filter((t) => t.type === 'achat' || t.type === 'vente').length,
  } as Bilan
}

export interface PointPerf {
  date: string
  valeur: number
  investi: number
}

/** Courbe d'une enveloppe : valeur et argent investi à chaque date où quelque chose est connu (ordre, versement, cours saisi). */
export function serieEnveloppe(e: Enveloppe, actifs: Actif[], tx: Transaction[]): PointPerf[] {
  const propres = tx.filter((t) => t.enveloppeId === e.id && !t.deleted)
  if (!propres.length) return []
  const dates = new Set(propres.map((t) => t.date))
  for (const a of actifs) if (a.enveloppeId === e.id) for (const h of [...(a.historique ?? []), ...(a.coursDate ? [{ date: a.coursDate }] : [])]) dates.add(h.date)
  const auj = aujourdhui()
  dates.add(auj)
  const debut = [...dates].sort()[0]
  return [...dates]
    .filter((d) => d >= debut && d <= auj)
    .sort()
    .map((d) => {
      const b = bilanEnveloppe(e, actifs, tx, d)
      return { date: d, valeur: b.valeur, investi: b.investi }
    })
}

/** Toutes les enveloppes additionnées. */
export function serieTotale(enveloppes: Enveloppe[], actifs: Actif[], tx: Transaction[]): PointPerf[] {
  const series = enveloppes.filter((e) => !e.deleted).map((e) => serieEnveloppe(e, actifs, tx))
  const dates = [...new Set(series.flat().map((p) => p.date))].sort()
  return dates.map((date) => {
    let valeur = 0
    let investi = 0
    for (const s of series) {
      const avant = s.filter((p) => p.date <= date)
      if (avant.length) {
        valeur += avant[avant.length - 1].valeur
        investi += avant[avant.length - 1].investi
      }
    }
    return { date, valeur, investi }
  })
}

/** Courbe du cours d'un actif (ordres + cours saisis). */
export function serieCours(actif: Actif, tx: Transaction[]): { date: string; valeur: number }[] {
  const dates = new Set<string>()
  for (const h of actif.historique ?? []) dates.add(h.date)
  if (actif.coursDate) dates.add(actif.coursDate)
  for (const t of tx) if (t.actifId === actif.id && !t.deleted && t.quantite) dates.add(t.date)
  return [...dates].sort().flatMap((d) => {
    const c = coursA(actif, tx, d)
    return c ? [{ date: d, valeur: c.cours }] : []
  })
}

export const valeurEnveloppe = (e: Enveloppe, actifs: Actif[], tx: Transaction[], date?: string) => bilanEnveloppe(e, actifs, tx, date).valeur

/** Date à partir de laquelle les gains du PEA sont exonérés d'impôt sur le revenu (5 ans après l'ouverture). */
export function dateFiscalePea(ouverture: string) {
  const d = new Date(`${ouverture}T12:00:00`)
  d.setFullYear(d.getFullYear() + 5)
  return d.toISOString().slice(0, 10)
}

export function tempsRestant(date: string): string {
  const fin = new Date(`${date}T12:00:00`).getTime()
  const jours = Math.ceil((fin - Date.now()) / 86400000)
  if (jours <= 0) return 'atteint'
  const ans = Math.floor(jours / 365)
  const mois = Math.floor((jours % 365) / 30.44)
  return [ans ? `${ans} an${ans > 1 ? 's' : ''}` : '', mois ? `${mois} mois` : ''].filter(Boolean).join(' et ') || `${jours} jours`
}

// ————— Écritures —————

export async function enregistrerTransaction(t: Omit<Transaction, 'updatedAt'>) {
  await db.transactions.put({ ...t, montant: arrondi(t.montant), updatedAt: Date.now() })
  await enregistrerInstantane()
}

export async function supprimerTransaction(id: string) {
  const t = await db.transactions.get(id)
  if (!t) return
  await db.transactions.put({ ...t, deleted: true, updatedAt: Date.now() })
  await enregistrerInstantane()
}

/** Trouve un actif de l'enveloppe par ISIN puis par nom, ou le crée. */
export async function actifPour(enveloppeId: string, nom: string, isin?: string): Promise<Actif> {
  const actifs = await db.actifs.where('enveloppeId').equals(enveloppeId).filter((a) => !a.deleted).toArray()
  const trouve = (isin && actifs.find((a) => a.isin === isin)) || actifs.find((a) => normaliser(a.nom) === normaliser(nom))
  if (trouve) {
    if (isin && !trouve.isin) await db.actifs.put({ ...trouve, isin, updatedAt: Date.now() })
    return trouve
  }
  const a: Actif = { id: nouvelId(), enveloppeId, nom: nom.trim() || isin || 'Actif', isin, updatedAt: Date.now() }
  await db.actifs.put(a)
  return a
}

export async function mettreAJourCours(actifId: string, cours: number, date: string) {
  const a = await db.actifs.get(actifId)
  if (!a) return
  // Le cours du jour remplace celui déjà saisi le même jour ; les autres restent dans l'historique de la courbe
  const historique = [...(a.historique ?? []).filter((h) => h.date !== date), { date, cours }].sort((x, y) => x.date.localeCompare(y.date)).slice(-400)
  await db.actifs.put({ ...a, cours, coursDate: date, historique, updatedAt: Date.now() })
  await enregistrerInstantane()
}

/** Met à jour le même titre partout où il est détenu (même ISIN ou même nom), ex. S&P 500 dans le PEA et le CTO. */
export async function mettreAJourCoursPartout(actif: Actif, cours: number, date: string) {
  const tous = (await db.actifs.toArray()).filter((a) => !a.deleted && (a.id === actif.id || (actif.isin && a.isin === actif.isin) || normaliser(a.nom) === normaliser(actif.nom)))
  for (const a of tous) await mettreAJourCours(a.id, cours, date)
}

// ————— Import des relevés —————

async function enveloppePour(type: 'PEA' | 'CTO' | 'Crypto', banque: string): Promise<Enveloppe> {
  const toutes = (await db.enveloppes.toArray()).filter((e) => !e.deleted)
  const e = toutes.find((x) => x.type === type && normaliser(x.banque ?? '') === normaliser(banque)) ?? toutes.find((x) => x.type === type)
  if (e) return e
  const nouvelle: Enveloppe = {
    id: nouvelId(),
    nom: type,
    type,
    banque,
    // Chez Trade Republic, le compte-titres et la crypto utilisent les espèces du compte courant.
    // Kraken : l'export des trades n'a pas les dépôts d'euros, on suit donc le montant investi (achats − ventes).
    especesExternes: type !== 'PEA' && /trade republic|kraken/i.test(banque),
    ordre: toutes.length,
    updatedAt: Date.now(),
  }
  await db.enveloppes.put(nouvelle)
  return nouvelle
}

/** Clés anti-doublon des opérations d'investissement d'un relevé. */
export function clesInvest(groupe: { enveloppe: string; banque: string; ops: OperationInvestLue[] }) {
  const vus = new Map<string, number>()
  return groupe.ops.map((o) => {
    const base = `inv|${groupe.banque}|${groupe.enveloppe}|${o.date}|${o.type}|${o.montant.toFixed(2)}|${o.isin ?? ''}`
    const n = (vus.get(base) ?? 0) + 1
    vus.set(base, n)
    return `${base}#${n}`
  })
}

export async function compterNouvellesInvest(groupes: NonNullable<import('./imports/types').ReleveLu['investissements']>) {
  const existantes = new Set((await db.transactions.toArray()).map((t) => t.cle).filter(Boolean))
  return groupes.map((g) => ({ enveloppe: g.enveloppe, n: clesInvest(g).filter((k) => !existantes.has(k)).length })).filter((x) => x.n > 0)
}

export async function appliquerInvest(groupes: NonNullable<import('./imports/types').ReleveLu['investissements']>): Promise<number> {
  const existantes = new Set((await db.transactions.toArray()).map((t) => t.cle).filter(Boolean))
  let n = 0
  for (const g of groupes) {
    const env = await enveloppePour(g.enveloppe, g.banque)
    // Date d'ouverture du PEA : la première opération connue (compte pour l'antériorité fiscale)
    const premiere = g.ops.map((o) => o.date).sort()[0]
    if (env.type === 'PEA' && premiere && (!env.ouverture || premiere < env.ouverture)) {
      env.ouverture = premiere
      await db.enveloppes.put({ ...env, updatedAt: Date.now() })
    }
    const cles = clesInvest(g)
    for (let i = 0; i < g.ops.length; i++) {
      const o = g.ops[i]
      if (existantes.has(cles[i])) continue
      let actifId: string | undefined
      if (o.isin || o.nom) actifId = (await actifPour(env.id, o.nom ?? o.isin!, o.isin)).id
      await db.transactions.put({
        id: nouvelId(),
        enveloppeId: env.id,
        date: o.date,
        type: o.type,
        actifId: o.type === 'depot' || o.type === 'retrait' ? undefined : actifId,
        quantite: o.quantite,
        cours: o.cours ?? (o.quantite ? Math.round((o.montant / o.quantite) * 10000) / 10000 : undefined),
        frais: o.frais,
        montant: o.montant,
        libelle: o.libelle,
        cle: cles[i],
        updatedAt: Date.now(),
      })
      n++
    }
  }
  if (n) await enregistrerInstantane()
  return n
}
