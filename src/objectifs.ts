import type { Objectif, SourceObjectif } from './db'

/** Valeur actuelle de chaque source possible (`c:<id>` compte d'épargne, `e:<id>` enveloppe), et son nom. */
export type Soldes = Map<string, { nom: string; valeur: number; emoji: string; couleur: string }>

export const TAUX_DEFAUT = 5
export const RETRAIT_DEFAUT = 4

// ————— Objectif principal : liberté financière —————

export interface Projection {
  /** Capital qui permet de verser la rente visée (rente × 12 / taux de retrait) */
  capitalCible: number
  progression: number
  ageActuel?: number
  /** Âge auquel le capital cible est atteint au rythme actuel (undefined : jamais avec ces paramètres) */
  ageProjete?: number
  /** Année correspondante */
  anneeProjetee?: number
  /** Épargne mensuelle nécessaire pour atteindre la cible à l'âge visé */
  effortNecessaire?: number
  epargneMensuelle: number
  /** Points de la courbe projetée (âge → capital), jusqu'à la cible ou 70 ans */
  courbe: { age: number; capital: number; cible: number }[]
}

const tauxMensuel = (tauxAnnuel: number) => Math.pow(1 + tauxAnnuel / 100, 1 / 12) - 1

/** Capital après n mois, en partant de p0, avec e versé chaque mois et un rendement mensuel i. */
export function capitalApres(p0: number, e: number, i: number, n: number): number {
  if (i === 0) return p0 + e * n
  const f = Math.pow(1 + i, n)
  return p0 * f + (e * (f - 1)) / i
}

/** Nombre de mois pour passer de p0 à cible (Infinity si jamais). */
export function moisPourAtteindre(p0: number, e: number, i: number, cible: number): number {
  if (p0 >= cible) return 0
  if (i === 0) return e > 0 ? Math.ceil((cible - p0) / e) : Infinity
  const num = cible * i + e
  const den = p0 * i + e
  if (den <= 0 || num / den <= 0) return Infinity
  const n = Math.log(num / den) / Math.log(1 + i)
  return Number.isFinite(n) ? Math.ceil(n) : Infinity
}

/** Versement mensuel pour passer de p0 à cible en n mois. */
export function effortPourAtteindre(p0: number, i: number, cible: number, n: number): number {
  if (n <= 0) return Math.max(0, cible - p0)
  const reste = cible - capitalApres(p0, 0, i, n)
  if (reste <= 0) return 0
  return i === 0 ? reste / n : (reste * i) / (Math.pow(1 + i, n) - 1)
}

export function projeter(o: Objectif, patrimoine: number, epargneMensuelle: number, aujourdhui = new Date()): Projection {
  const taux = o.taux ?? TAUX_DEFAUT
  const retrait = o.tauxRetrait ?? RETRAIT_DEFAUT
  const capitalCible = ((o.rente ?? 0) * 12) / (retrait / 100)
  const i = tauxMensuel(taux)
  const annee = aujourdhui.getFullYear()
  const ageActuel = o.anneeNaissance ? annee - o.anneeNaissance : undefined
  const mois = moisPourAtteindre(patrimoine, epargneMensuelle, i, capitalCible)
  const ageProjete = ageActuel !== undefined && Number.isFinite(mois) ? ageActuel + mois / 12 : undefined
  const effortNecessaire =
    ageActuel !== undefined && o.ageVise ? effortPourAtteindre(patrimoine, i, capitalCible, Math.round((o.ageVise - ageActuel) * 12)) : undefined

  const courbe: Projection['courbe'] = []
  if (ageActuel !== undefined && capitalCible > 0) {
    const fin = Math.min(70, Math.max(o.ageVise ?? 0, Math.ceil(ageProjete ?? 70)) + 2)
    for (let a = ageActuel; a <= fin; a++) {
      courbe.push({ age: a, capital: Math.round(capitalApres(patrimoine, epargneMensuelle, i, (a - ageActuel) * 12)), cible: Math.round(capitalCible) })
    }
  }
  return {
    capitalCible,
    progression: capitalCible > 0 ? patrimoine / capitalCible : 0,
    ageActuel,
    ageProjete,
    anneeProjetee: ageProjete !== undefined && ageActuel !== undefined ? annee + Math.ceil(mois / 12) : undefined,
    effortNecessaire,
    epargneMensuelle,
    courbe,
  }
}

// ————— Objectifs secondaires —————

/** Montant déjà réuni : solde entier des sources sans part, sinon la part (plafonnée au solde). */
export function montantReuni(sources: SourceObjectif[] | undefined, soldes: Soldes): number {
  return (sources ?? []).reduce((a, s) => {
    const v = Math.max(0, soldes.get(s.ref)?.valeur ?? 0)
    return a + (s.montant != null ? Math.min(s.montant, v) : v)
  }, 0)
}

/** Mois entiers restants jusqu'à une date (au moins 1 si la date est dans le mois en cours ou future). */
export function moisRestants(date: string, aujourdhui = new Date()): number {
  const [a, m] = date.split('-').map(Number)
  return (a - aujourdhui.getFullYear()) * 12 + (m - 1 - aujourdhui.getMonth())
}

export type Etat = 'atteint' | 'ok' | 'juste' | 'retard' | 'depasse'

export interface Suivi {
  objectif: Objectif
  reuni: number
  reste: number
  progression: number
  mois: number
  /** Épargne mensuelle nécessaire pour tenir la date */
  effort: number
  /** Part de cet effort couverte par l'épargne mensuelle, une fois les objectifs plus prioritaires servis */
  couvert: number
  etat: Etat
}

/**
 * Suivi des objectifs secondaires, par ordre de priorité.
 * L'épargne mensuelle disponible sert d'abord le premier objectif, puis le suivant : vert s'il est entièrement couvert,
 * orange s'il l'est en partie, rouge sinon (ou si la date est passée).
 */
export function suivreObjectifs(objectifs: Objectif[], soldes: Soldes, epargneMensuelle: number, aujourdhui = new Date()): Suivi[] {
  let dispo = Math.max(0, epargneMensuelle)
  return [...objectifs]
    .sort((a, b) => a.ordre - b.ordre)
    .map((o) => {
      const cible = o.montant ?? 0
      const reuni = montantReuni(o.sources, soldes)
      const reste = Math.max(0, cible - reuni)
      const mois = o.date ? moisRestants(o.date, aujourdhui) : 0
      if (reste <= 0) return { objectif: o, reuni, reste, progression: cible ? Math.min(1, reuni / cible) : 1, mois, effort: 0, couvert: 0, etat: 'atteint' as Etat }
      if (o.date && mois < 0) return { objectif: o, reuni, reste, progression: reuni / cible, mois, effort: reste, couvert: 0, etat: 'depasse' as Etat }
      const effort = reste / Math.max(1, mois)
      const couvert = Math.min(effort, dispo)
      dispo -= couvert
      const etat: Etat = couvert >= effort - 0.5 ? 'ok' : couvert > 0 ? 'juste' : 'retard'
      return { objectif: o, reuni, reste, progression: reuni / cible, mois, effort, couvert, etat }
    })
}

/** Parts réservées sur une même source au-delà de son solde (pour avertir). */
export function partsEnTrop(objectifs: Objectif[], soldes: Soldes): { ref: string; nom: string; reserve: number; solde: number }[] {
  const reserve = new Map<string, number>()
  for (const o of objectifs) for (const s of o.sources ?? []) if (s.montant != null) reserve.set(s.ref, (reserve.get(s.ref) ?? 0) + s.montant)
  return [...reserve]
    .map(([ref, r]) => ({ ref, nom: soldes.get(ref)?.nom ?? '?', reserve: r, solde: soldes.get(ref)?.valeur ?? 0 }))
    .filter((x) => x.reserve > x.solde + 0.5)
}
