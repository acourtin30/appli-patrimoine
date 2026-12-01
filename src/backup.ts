import { db, ecrireReglage, enregistrerInstantane, TABLES_SYNCHRO, type Base, type TableSynchro } from './db'
import { aujourdhui } from './db'

export const FORMAT_SAUVEGARDE = 1

export interface Sauvegarde {
  app: 'appli-patrimoine'
  format: number
  exporteLe: string
  donnees: Record<TableSynchro, Base[]>
}

export interface Bilan {
  ajoutes: number
  misAJour: number
  inchanges: number
}

export interface PlanFusion {
  parTable: Record<TableSynchro, { aEcrire: Base[]; bilan: Bilan }>
  total: Bilan
}

export async function construireSauvegarde(): Promise<Sauvegarde> {
  const donnees = {} as Record<TableSynchro, Base[]>
  for (const t of TABLES_SYNCHRO) donnees[t] = await db.table(t).toArray()
  return { app: 'appli-patrimoine', format: FORMAT_SAUVEGARDE, exporteLe: new Date().toISOString(), donnees }
}

/** Crée le fichier et ouvre le menu de partage (iPhone) ou le télécharge (ordi). */
export async function exporterSauvegarde(): Promise<'partage' | 'telechargement' | 'annule'> {
  const sauvegarde = await construireSauvegarde()
  const nom = `patrimoine-${aujourdhui()}.json`
  const contenu = JSON.stringify(sauvegarde, null, 1)
  const fichier = new File([contenu], nom, { type: 'application/json' })

  if (navigator.canShare?.({ files: [fichier] })) {
    try {
      await navigator.share({ files: [fichier], title: nom })
      await ecrireReglage('derniereSauvegarde', Date.now())
      return 'partage'
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'annule'
      // sinon on retombe sur le téléchargement
    }
  }
  const url = URL.createObjectURL(fichier)
  const a = document.createElement('a')
  a.href = url
  a.download = nom
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  await ecrireReglage('derniereSauvegarde', Date.now())
  return 'telechargement'
}

export async function lireSauvegarde(fichier: File): Promise<Sauvegarde> {
  let json: unknown
  try {
    json = JSON.parse(await fichier.text())
  } catch {
    throw new Error('Ce fichier n’est pas une sauvegarde valide (JSON illisible).')
  }
  const s = json as Partial<Sauvegarde>
  if (s?.app !== 'appli-patrimoine' || typeof s.format !== 'number' || !s.donnees) {
    throw new Error('Ce fichier n’est pas une sauvegarde de l’appli patrimoine.')
  }
  if (s.format > FORMAT_SAUVEGARDE) {
    throw new Error('Cette sauvegarde vient d’une version plus récente de l’appli. Mets l’appli à jour puis réessaie.')
  }
  for (const t of TABLES_SYNCHRO) {
    const lignes = s.donnees[t] ?? []
    if (!Array.isArray(lignes) || lignes.some((l) => typeof l?.id !== 'string' || typeof l?.updatedAt !== 'number')) {
      throw new Error(`Sauvegarde abîmée (table « ${t} »).`)
    }
    s.donnees[t] = lignes
  }
  return s as Sauvegarde
}

/** Compare la sauvegarde aux données locales : la version la plus récente de chaque élément gagne. */
export async function analyserFusion(s: Sauvegarde): Promise<PlanFusion> {
  const parTable = {} as PlanFusion['parTable']
  const total: Bilan = { ajoutes: 0, misAJour: 0, inchanges: 0 }
  for (const t of TABLES_SYNCHRO) {
    const locaux = new Map((await db.table(t).toArray()).map((l: Base) => [l.id, l]))
    const aEcrire: Base[] = []
    const bilan: Bilan = { ajoutes: 0, misAJour: 0, inchanges: 0 }
    for (const ligne of s.donnees[t]) {
      const local = locaux.get(ligne.id)
      if (!local) {
        aEcrire.push(ligne)
        if (!ligne.deleted) bilan.ajoutes++
      } else if (ligne.updatedAt > local.updatedAt) {
        aEcrire.push(ligne)
        bilan.misAJour++
      } else {
        bilan.inchanges++
      }
    }
    parTable[t] = { aEcrire, bilan }
    total.ajoutes += bilan.ajoutes
    total.misAJour += bilan.misAJour
    total.inchanges += bilan.inchanges
  }
  return { parTable, total }
}

export async function appliquerFusion(plan: PlanFusion) {
  await db.transaction('rw', TABLES_SYNCHRO.map((t) => db.table(t)), async () => {
    for (const t of TABLES_SYNCHRO) await db.table(t).bulkPut(plan.parTable[t].aEcrire)
  })
  await enregistrerInstantane()
}

export async function remplacerTout(s: Sauvegarde) {
  await db.transaction('rw', TABLES_SYNCHRO.map((t) => db.table(t)), async () => {
    for (const t of TABLES_SYNCHRO) {
      await db.table(t).clear()
      await db.table(t).bulkPut(s.donnees[t])
    }
  })
}
