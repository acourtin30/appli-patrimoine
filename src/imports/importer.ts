import { categorieDepuisDime, categorieParMcc, categoriser, CAT_NON_CLASSE, CAT_VIREMENTS_INTERNES, initialiserCategories, normaliser, reclasserTout } from '../categories'
import { arrondi, db, enregistrerInstantane, nouvelId, recalculerSolde, type Categorie, type Compte, type Mouvement, type Operation } from '../db'
import type { ReleveLu } from './types'
import { appliquerInvest, compterNouvellesInvest } from '../invest'

export const NOMS_SOURCES: Record<string, string> = {
  'banque-postale': 'Banque Postale',
  'trade-republic': 'Trade Republic',
  dime: 'Dime',
  kraken: 'Kraken',
  manuel: 'Saisie manuelle',
}

const PLAFONDS: Record<string, number> = { 'Livret A': 22950, LDDS: 12000, LEP: 10000 }

export interface ApercuImport {
  releve: ReleveLu
  nouvelles: number
  dejaImportees: number
  depenses: number
  revenus: number
  livrets: { livret: string; solde: number; date: string; nouveau: boolean }[]
  mouvementsLivrets: number
  /** Nouvelles opérations d'investissement (ordres, versements PEA, dividendes), par enveloppe */
  investissements: number
  investParEnveloppe: { enveloppe: string; n: number }[]
  du?: string
  au?: string
}

/**
 * Clés anti-doublon : deux opérations identiques le même jour sont numérotées dans l'ordre du relevé.
 * Pour Trade Republic, le libellé n'entre pas dans la clé : le PDF et l'export CSV n'écrivent pas les mêmes textes,
 * mais une même opération a la même date et le même montant.
 */
function cles(releve: ReleveLu, ancienFormat = false): string[] {
  const vus = new Map<string, number>()
  return releve.operations.map((o) => {
    const sansLibelle = releve.source === 'trade-republic' && !ancienFormat
    const base = `${releve.source}|${o.date}|${o.montant.toFixed(2)}${sansLibelle ? '' : `|${normaliser(o.libelle).slice(0, 40)}`}`
    const n = (vus.get(base) ?? 0) + 1
    vus.set(base, n)
    return `${base}#${n}`
  })
}

/** Index des opérations déjà importées (clé actuelle ou ancien format). */
function dejaVues(releve: ReleveLu, existantes: Set<string>) {
  const k = cles(releve)
  const anciennes = releve.source === 'trade-republic' ? cles(releve, true) : k
  return releve.operations.map((_, i) => existantes.has(k[i]) || existantes.has(anciennes[i]))
}

const cleMouvement = (livret: string, date: string, montant: number, n: number) => `${livret}|${date}|${montant.toFixed(2)}#${n}`

function clesMouvements(releve: ReleveLu) {
  const vus = new Map<string, number>()
  return releve.mouvementsLivrets.map((m) => {
    const base = cleMouvement(m.livret, m.date, m.montant, 0).replace(/#0$/, '')
    const n = (vus.get(base) ?? 0) + 1
    vus.set(base, n)
    return `${base}#${n}`
  })
}

const trouverLivret = (comptes: Compte[], nom: string) =>
  comptes.find((c) => c.type === 'livret' && !c.deleted && normaliser(c.nom) === normaliser(nom)) ??
  comptes.find((c) => c.type === 'livret' && !c.deleted && normaliser(c.nom).includes(normaliser(nom)))

export async function apercuImport(releve: ReleveLu): Promise<ApercuImport> {
  const existantes = new Set((await db.operations.toArray()).map((o) => o.cle))
  const vues = dejaVues(releve, existantes)
  const nouvellesOps = releve.operations.filter((_, i) => !vues[i])
  const comptes = await db.comptes.toArray()
  const mvtsExistants = new Set((await db.mouvements.toArray()).map((m) => m.cle).filter(Boolean))
  const km = clesMouvements(releve)
  const dates = releve.operations.map((o) => o.date).sort()
  return {
    releve,
    nouvelles: nouvellesOps.length,
    dejaImportees: releve.operations.length - nouvellesOps.length,
    depenses: arrondi(nouvellesOps.filter((o) => o.montant < 0).reduce((a, o) => a - o.montant, 0)),
    revenus: arrondi(nouvellesOps.filter((o) => o.montant > 0).reduce((a, o) => a + o.montant, 0)),
    livrets: releve.soldesLivrets.map((s) => ({ ...s, nouveau: !trouverLivret(comptes, s.livret) })),
    mouvementsLivrets: km.filter((c) => !mvtsExistants.has(c)).length,
    ...(await (async () => {
      const par = releve.investissements?.length ? await compterNouvellesInvest(releve.investissements) : []
      return { investParEnveloppe: par, investissements: par.reduce((a, x) => a + x.n, 0) }
    })()),
    du: dates[0],
    au: dates[dates.length - 1],
  }
}

export async function appliquerImport(releve: ReleveLu): Promise<{ ajoutees: number; rapprochees: number; investissements: number }> {
  await initialiserCategories()
  const categories = await db.categories.toArray()

  // 1. Le nom du titulaire sert à reconnaître les virements entre ses propres comptes.
  if (releve.titulaire.length) {
    const vi = categories.find((c) => c.id === CAT_VIREMENTS_INTERNES)
    if (vi) {
      const manquants = releve.titulaire.filter((t) => !vi.motsCles.some((m) => normaliser(m) === normaliser(t)))
      if (manquants.length) {
        vi.motsCles = [...vi.motsCles, ...manquants]
        await db.categories.put({ ...vi, updatedAt: Date.now() })
      }
    }
  }

  // 2. Opérations
  const existantes = new Set((await db.operations.toArray()).map((o) => o.cle))
  const k = cles(releve)
  const vues = dejaVues(releve, existantes)
  const now = Date.now()
  const nouvelles: Operation[] = []
  for (let i = 0; i < releve.operations.length; i++) {
    const o = releve.operations[i]
    if (vues[i]) continue
    let categorieId =
      o.categorieForcee && categories.some((c) => c.id === o.categorieForcee)
        ? o.categorieForcee
        : releve.source === 'dime' && o.categorieSource
          ? await categorieDepuisDime(o.categorieSource, o.montant, categories)
          : categoriser(o.brut, o.montant, categories)
    // Aucun mot-clé trouvé : le code commerçant de la carte donne souvent la bonne catégorie
    const parMcc = categorieId === CAT_NON_CLASSE ? categorieParMcc(o.mcc) : undefined
    if (parMcc && categories.some((c) => c.id === parMcc && !c.deleted)) categorieId = parMcc
    nouvelles.push({
      id: nouvelId(),
      date: o.date,
      libelle: o.libelle,
      brut: o.brut,
      montant: o.montant,
      compte: o.compte,
      source: releve.source,
      categorieId,
      // Catégorie imposée (investissement, virement interne) : le reclassement automatique n'y touche pas
      categorieManuelle: o.categorieForcee ? true : undefined,
      mcc: o.mcc,
      cle: k[i],
      updatedAt: now,
    })
  }
  if (nouvelles.length) await db.operations.bulkPut(nouvelles)

  // 3. Livrets : mouvements et soldes du relevé
  const comptes = await db.comptes.toArray()
  const mvtsExistants = new Set((await db.mouvements.toArray()).map((m) => m.cle).filter(Boolean))
  const km = clesMouvements(releve)
  const touches = new Set<string>()
  const livretPour = async (nom: string) => {
    let c = trouverLivret(comptes, nom)
    if (!c) {
      c = { id: nouvelId(), type: 'livret', nom, etablissement: NOMS_SOURCES[releve.source], solde: 0, plafond: PLAFONDS[nom], updatedAt: Date.now() }
      await db.comptes.put(c)
      comptes.push(c)
    }
    return c
  }
  let ordre = Date.now()
  for (let i = 0; i < releve.mouvementsLivrets.length; i++) {
    const m = releve.mouvementsLivrets[i]
    if (mvtsExistants.has(km[i])) continue
    const c = await livretPour(m.livret)
    await db.mouvements.put({
      id: nouvelId(),
      compteId: c.id,
      date: m.date,
      type: m.montant >= 0 ? 'versement' : 'retrait',
      montant: m.montant,
      libelle: 'Relevé bancaire',
      cle: km[i],
      cree: ordre++,
      updatedAt: Date.now(),
    } satisfies Mouvement)
    touches.add(c.id)
  }
  const datesReleves = new Set<string>()
  for (const s of releve.soldesLivrets) {
    const c = await livretPour(s.livret)
    const cle = `releve|${s.livret}|${s.date}`
    if (mvtsExistants.has(cle)) continue
    await db.mouvements.put({
      id: nouvelId(),
      compteId: c.id,
      date: s.date,
      type: 'releve',
      montant: s.solde,
      libelle: `Solde du relevé ${NOMS_SOURCES[releve.source]}`,
      cle,
      cree: ordre++,
      updatedAt: Date.now(),
    } satisfies Mouvement)
    touches.add(c.id)
    datesReleves.add(s.date)
  }
  for (const id of touches) await recalculerSolde(id)
  for (const d of datesReleves) await enregistrerInstantane(d)
  if (touches.size) await enregistrerInstantane()

  // Les nouveaux mots-clés (nom du titulaire) peuvent reclasser des opérations déjà importées.
  await reclasserTout()
  const rapprochees = await rapprocherDime()
  const investissements = releve.investissements?.length ? await appliquerInvest(releve.investissements) : 0
  return { ajoutees: nouvelles.length, rapprochees, investissements }
}

const ecartJours = (a: string, b: string) => Math.abs(new Date(a).getTime() - new Date(b).getTime()) / 86400000

/**
 * Une dépense notée dans Dime et retrouvée sur un relevé (même montant à 1 € près, à 3 jours près) n'est comptée qu'une fois :
 * l'opération bancaire est gardée, avec la catégorie et la note de Dime.
 */
export async function rapprocherDime(): Promise<number> {
  const toutes = await db.operations.filter((o) => !o.deleted).toArray()
  // Un virement entre ses comptes n'est jamais une dépense Dime, même si le montant est identique.
  // …ni une charge fixe prélevée (loyer, forfait…) : Dime ne contient que les dépenses du quotidien.
  const misAPart = new Set((await db.categories.toArray()).filter((c) => c.type === 'transfert' || c.type === 'fixe').map((c) => c.id))
  // Les saisies rapides de l'appli fonctionnent comme Dime : elles se fondent dans l'opération bancaire correspondante.
  const dime = toutes.filter((o) => (o.source === 'dime' || o.source === 'manuel') && !o.fusionneDans)
  const banque = toutes.filter((o) => o.source !== 'dime' && o.source !== 'manuel' && !misAPart.has(o.categorieId) && !/PRELEVEMENT|PRLV/i.test(o.brut))
  const dejaLiees = new Set(toutes.filter((o) => o.fusionneDans).map((o) => o.fusionneDans!))
  const libres = banque.filter((b) => !dejaLiees.has(b.id))
  const maj: Operation[] = []
  const now = Date.now()
  for (const d of dime) {
    // Les montants notés dans Dime sont souvent arrondis (50 € pour 50,15 €) : on tolère 1 € ou 2 %, en préférant le plus proche.
    let meilleure: Operation | null = null
    let meilleurEcart = Infinity
    const tolerance = Math.max(1, Math.abs(d.montant) * 0.02)
    for (const b of libres) {
      if (Math.sign(b.montant) !== Math.sign(d.montant)) continue
      const ecartMontant = Math.abs(b.montant - d.montant)
      if (ecartMontant > tolerance) continue
      const e = ecartJours(b.date, d.date)
      if (e > 3) continue
      const score = ecartMontant * 10 + e
      if (score < meilleurEcart) {
        meilleure = b
        meilleurEcart = score
      }
    }
    if (!meilleure) continue
    libres.splice(libres.indexOf(meilleure), 1)
    maj.push({ ...d, fusionneDans: meilleure.id, updatedAt: now })
    maj.push({
      ...meilleure,
      categorieId: meilleure.categorieManuelle ? meilleure.categorieId : d.categorieId,
      // La catégorie choisie dans Dime est un choix de l'utilisateur : le reclassement automatique n'y touche plus.
      categorieManuelle: true,
      note: meilleure.note ?? d.libelle,
      updatedAt: now,
    })
  }
  if (maj.length) await db.operations.bulkPut(maj)
  return maj.length / 2
}

// ————— Saisie et modification à la main —————

export async function enregistrerOperation(op: Omit<Operation, 'updatedAt' | 'cle' | 'brut' | 'source'> & Partial<Pick<Operation, 'cle' | 'brut' | 'source'>>) {
  const existante = await db.operations.get(op.id)
  await db.operations.put({
    ...existante,
    ...op,
    brut: op.brut ?? existante?.brut ?? op.libelle,
    source: op.source ?? existante?.source ?? 'manuel',
    cle: op.cle ?? existante?.cle ?? `manuel|${op.id}`,
    updatedAt: Date.now(),
  } as Operation)
}

export async function supprimerOperation(id: string) {
  const o = await db.operations.get(id)
  if (!o) return
  await db.operations.put({ ...o, deleted: true, updatedAt: Date.now() })
  // Les opérations Dime fusionnées dans celle-ci réapparaissent.
  const liees = await db.operations.where('fusionneDans').equals(id).toArray()
  for (const l of liees) await db.operations.put({ ...l, fusionneDans: undefined, updatedAt: Date.now() })
}

/** Ajoute un mot-clé à une catégorie (en le retirant des autres) et reclasse. */
export async function apprendreMotCle(categorieId: string, mot: string) {
  const m = mot.trim()
  if (!m) return
  const cats = await db.categories.toArray()
  const maj: Categorie[] = []
  for (const c of cats) {
    const sans = c.motsCles.filter((x) => normaliser(x) !== normaliser(m))
    if (c.id === categorieId) maj.push({ ...c, motsCles: [...sans, m.toUpperCase()], updatedAt: Date.now() })
    else if (sans.length !== c.motsCles.length) maj.push({ ...c, motsCles: sans, updatedAt: Date.now() })
  }
  await db.categories.bulkPut(maj)
}
