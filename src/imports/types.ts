/** Un morceau de texte d'un PDF, avec sa position (origine en bas à gauche, comme dans pdf.js). */
export interface ElementTexte {
  str: string
  x: number
  y: number
  w: number
  page: number
}

export type SourceImport = 'banque-postale' | 'trade-republic' | 'dime' | 'kraken' | 'manuel'

export interface OperationLue {
  /** Date retenue (date d'achat si connue, sinon date de l'opération), AAAA-MM-JJ */
  date: string
  /** Libellé lisible */
  libelle: string
  /** Texte complet d'origine, pour le classement et la détection des virements internes */
  brut: string
  /** Négatif = sortie d'argent, positif = entrée */
  montant: number
  /** Nom du compte d'où vient l'opération */
  compte: string
  /** Catégorie donnée par la source (Dime) */
  categorieSource?: string
  /** Catégorie imposée par l'import (ex. achat de titres → investissements) */
  categorieForcee?: string
  /** Code commerçant de la carte (MCC), pour classer quand aucun mot-clé ne correspond */
  mcc?: string
}

export interface MouvementLivretLu {
  livret: string
  date: string
  montant: number
  libelle: string
}

export interface SoldeLivretLu {
  livret: string
  date: string
  solde: number
}

export interface OperationInvestLue {
  date: string
  type: 'depot' | 'retrait' | 'achat' | 'vente' | 'dividende'
  isin?: string
  nom?: string
  quantite?: number
  /** Prix unitaire, s'il est connu */
  cours?: number
  /** Frais de l'ordre (déjà compris dans le montant) */
  frais?: number
  /** Montant en euros (positif) */
  montant: number
  libelle?: string
}

export interface ReleveLu {
  source: Exclude<SourceImport, 'manuel'>
  /** Mots qui identifient le titulaire (nom, prénoms) : sert à repérer les virements entre ses propres comptes */
  titulaire: string[]
  periode?: string
  operations: OperationLue[]
  soldesLivrets: SoldeLivretLu[]
  mouvementsLivrets: MouvementLivretLu[]
  /** Opérations d'investissement, par enveloppe (PEA, CTO…) */
  investissements?: { enveloppe: 'PEA' | 'CTO' | 'Crypto'; banque: string; ops: OperationInvestLue[] }[]
}

export const MOIS_FR: Record<string, number> = {
  janvier: 1, janv: 1, fevrier: 2, février: 2, fevr: 2, févr: 2, mars: 3, avril: 4, avr: 4, mai: 5, juin: 6,
  juillet: 7, juil: 7, aout: 8, août: 8, septembre: 9, sept: 9, octobre: 10, oct: 10, novembre: 11, nov: 11,
  decembre: 12, décembre: 12, dec: 12, déc: 12,
}

export const iso = (a: number, m: number, j: number) => `${a}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}`

/** « 5 000,26 » → 5000.26 ; « -34,41 » → -34.41 */
export const lireNombreFr = (s: string) => Number(s.replace(/[^\d,-]/g, '').replace(',', '.'))

/** Regroupe les morceaux de texte en lignes (même page, même hauteur à ±tol près), de haut en bas. */
export function enLignes(elements: ElementTexte[], tol = 2.5): ElementTexte[][] {
  const tries = [...elements].sort((a, b) => a.page - b.page || b.y - a.y || a.x - b.x)
  const lignes: ElementTexte[][] = []
  for (const e of tries) {
    const derniere = lignes[lignes.length - 1]
    if (derniere && derniere[0].page === e.page && Math.abs(derniere[0].y - e.y) <= tol) derniere.push(e)
    else lignes.push([e])
  }
  for (const l of lignes) l.sort((a, b) => a.x - b.x)
  return lignes
}

export const texteLigne = (l: ElementTexte[]) => l.map((e) => e.str).join(' ').replace(/\s+/g, ' ').trim()
