// Calculs des simulateurs (page Simulations). Tout est calculé sur l'appareil.

/** Taux réglementaires (vérifiés en décembre 2026). À mettre à jour quand ils changent. */
export const PS_DROIT_COMMUN = 18.6 // prélèvements sociaux PEA, compte-titres, PER (LFSS 2026)
export const PS_ASSURANCE_VIE = 17.2 // l'assurance-vie reste à 17,2 %
export const FLAT_TAX = 31.4 // 12,8 % d'impôt + 18,6 % de prélèvements sociaux
/** Livret A : 1,7 % depuis le 1er août 2026, révisé le 1er février 2027. */
export const LIVRET_A_TAUX = 1.7
/** Plafond du Livret A (22 950 €, relevé à 25 000 ou 30 000 € au 1er février 2027). */
export const LIVRET_A_PLAFOND = 22950
export const PLAFOND_VERSEMENTS_PEA = 150000
/** Assurance-vie de plus de 8 ans : abattement annuel sur les gains, taux d'impôt jusqu'à 150 000 € versés puis au-delà. */
export const AV_ABATTEMENT = { seul: 4600, couple: 9200 }
export const AV_TAUX_IR = 7.5
export const AV_TAUX_IR_AU_DELA = 12.8
export const AV_SEUIL_VERSEMENTS = 150000

const tauxMensuel = (annuel: number) => Math.pow(1 + annuel / 100, 1 / 12) - 1

// ————— Simulateur PEA (même calcul que le premier simulateur d'Alexandre) —————

export interface ParamsPea {
  versement: number
  depart: number
  rendement: number
  duree: number
}

export const PEA_DEFAUT: ParamsPea = { versement: 150, depart: 0, rendement: 8, duree: 20 }

export interface PointPea {
  annee: number
  /** Capital net de prélèvements sociaux */
  capital: number
  verse: number
  livret: number
}

export interface ResultatPea {
  points: PointPea[]
  brut: number
  net: number
  verse: number
  prelevements: number
  /** Ce que coûterait la flat tax hors PEA */
  flatTax: number
  livret: number
  /** Les versements dépassent le plafond du PEA */
  plafondDepasse: boolean
}

export function simulerPea(p: ParamsPea): ResultatPea {
  const ps = PS_DROIT_COMMUN / 100
  const rm = tauxMensuel(p.rendement)
  const rl = tauxMensuel(LIVRET_A_TAUX)
  let cap = p.depart
  let verse = p.depart
  let liv = p.depart
  const net = (c: number, v: number) => c - Math.max(0, c - v) * ps
  const points: PointPea[] = [{ annee: 0, capital: cap, verse, livret: liv }]
  for (let a = 1; a <= p.duree; a++) {
    for (let k = 0; k < 12; k++) {
      cap = (cap + p.versement) * (1 + rm)
      liv = (liv + p.versement) * (1 + rl)
      verse += p.versement
    }
    points.push({ annee: a, capital: net(cap, verse), verse, livret: liv })
  }
  const n = net(cap, verse)
  return { points, brut: cap, net: n, verse, prelevements: cap - n, flatTax: Math.max(0, cap - verse) * (FLAT_TAX / 100), livret: liv, plafondDepasse: verse > PLAFOND_VERSEMENTS_PEA }
}

// ————— Simulateur avancé —————

export type Fiscalite = 'aucune' | 'pea' | 'cto' | 'av' | 'livret'
export type ModeMarche = 'fixe' | 'fourchette'

export interface ParamsAvance {
  depart: number
  versement: number
  rendement: number
  duree: number
  inflation: number
  frais: number
  /** Hausse des versements chaque année, en % */
  hausse: number
  fiscalite: Fiscalite
  /** Assurance-vie : abattement d'un couple */
  couple: boolean
  mode: ModeMarche
  volatilite: number
  tauxLivret: number
}

export const AVANCE_DEFAUT: ParamsAvance = {
  depart: 0,
  versement: 150,
  rendement: 7,
  duree: 20,
  inflation: 2,
  frais: 0.3,
  hausse: 0,
  fiscalite: 'pea',
  couple: false,
  mode: 'fixe',
  volatilite: 15,
  tauxLivret: LIVRET_A_TAUX,
}

export const FISCALITES: { cle: Fiscalite; emoji: string; nom: string; couleur: string; detail: string }[] = [
  { cle: 'pea', emoji: '🇫🇷', nom: 'PEA > 5 ans', couleur: '#38BDF8', detail: `${fr(PS_DROIT_COMMUN)} % de prélèvements sociaux sur les gains, pas d'impôt sur le revenu.` },
  { cle: 'cto', emoji: '🌍', nom: 'Compte-titres', couleur: '#818CF8', detail: `Flat tax de ${fr(FLAT_TAX)} % sur les gains (12,8 % d'impôt + ${fr(PS_DROIT_COMMUN)} %).` },
  {
    cle: 'av',
    emoji: '🛡️',
    nom: 'Assurance-vie > 8 ans',
    couleur: '#A78BFA',
    detail: `${fr(PS_ASSURANCE_VIE)} % de prélèvements sociaux, et ${fr(AV_TAUX_IR)} % d'impôt sur les gains après l'abattement (${fr(AV_TAUX_IR_AU_DELA)} % pour la part au-delà de 150 000 € versés).`,
  },
  { cle: 'livret', emoji: '🐷', nom: 'Livret réglementé', couleur: '#5EEAD4', detail: "Livret A, LDDS, LEP : aucun impôt. Pense à mettre le taux du livret comme rendement." },
  { cle: 'aucune', emoji: '🧮', nom: 'Sans impôt', couleur: '#94A3B8', detail: 'Calcul brut, sans aucun impôt sur les gains.' },
]

function fr(n: number) {
  return n.toLocaleString('fr-FR')
}

/** Impôts et prélèvements dus si l'on retire tout. */
export function impotSortie(capital: number, verse: number, p: Pick<ParamsAvance, 'fiscalite' | 'couple'>): number {
  const gains = Math.max(0, capital - verse)
  switch (p.fiscalite) {
    case 'pea':
      return gains * (PS_DROIT_COMMUN / 100)
    case 'cto':
      return gains * (FLAT_TAX / 100)
    case 'av': {
      const abattement = p.couple ? AV_ABATTEMENT.couple : AV_ABATTEMENT.seul
      const partAuDela = verse > 0 ? Math.max(0, verse - AV_SEUIL_VERSEMENTS) / verse : 0
      const taux = (partAuDela * AV_TAUX_IR_AU_DELA + (1 - partAuDela) * AV_TAUX_IR) / 100
      return gains * (PS_ASSURANCE_VIE / 100) + Math.max(0, gains - abattement) * taux
    }
    default:
      return 0
  }
}

/** Rendement annuel après frais, en %. */
export const rendementNet = (p: Pick<ParamsAvance, 'rendement' | 'frais'>) => ((1 + p.rendement / 100) * (1 - p.frais / 100) - 1) * 100

export interface PointAvance {
  annee: number
  verse: number
  /** Capital net d'impôts (calcul fixe, ou médiane en mode fourchette) */
  net: number
  /** Mode fourchette : 10 % des cas font moins bien / mieux */
  bas?: number
  haut?: number
  plage?: [number, number]
}

export interface ResultatAvance {
  points: PointAvance[]
  verse: number
  brut: number
  net: number
  impots: number
  /** Valeur nette en euros d'aujourd'hui */
  reel: number
  /** Capital brut perdu à cause des frais */
  coutFrais: number
  livret: number
  rendementNet: number
  /** Mode fourchette */
  pessimiste?: number
  optimiste?: number
  /** Part des cas qui finissent sous la somme versée */
  risquePerte?: number
  plafondPeaDepasse: boolean
}

/** Versements mensuels, mois par mois (la hausse s'applique chaque année). */
function versements(p: ParamsAvance): number[] {
  const v: number[] = []
  let m = p.versement
  for (let a = 0; a < p.duree; a++) {
    for (let k = 0; k < 12; k++) v.push(m)
    m *= 1 + p.hausse / 100
  }
  return v
}

/** Capital à la fin de chaque année, versements en début de mois, rendement constant. */
function trajectoireFixe(depart: number, v: number[], tauxAnnuel: number): number[] {
  const i = tauxMensuel(tauxAnnuel)
  let cap = depart
  const fins = [cap]
  v.forEach((m, k) => {
    cap = (cap + m) * (1 + i)
    if ((k + 1) % 12 === 0) fins.push(cap)
  })
  return fins
}

/** Générateur pseudo-aléatoire à graine (le résultat ne change pas d'un affichage à l'autre). */
function aleatoire(graine: number) {
  let a = graine >>> 0
  const uniforme = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return () => {
    const u = Math.max(uniforme(), 1e-12)
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * uniforme())
  }
}

export const NB_TIRAGES = 1000

/** Mode fourchette : 1 000 trajectoires où le rendement de chaque mois est tiré au hasard autour du rendement moyen. */
function trajectoiresAleatoires(depart: number, v: number[], tauxAnnuel: number, volatilite: number, duree: number) {
  const sigma = volatilite / 100
  // Rendement moyen conservé : la moyenne des trajectoires suit le calcul fixe, la médiane est un peu en dessous.
  const muM = (Math.log(1 + tauxAnnuel / 100) - (sigma * sigma) / 2) / 12
  const sigmaM = sigma / Math.sqrt(12)
  const gauss = aleatoire(20261206)
  const parAnnee: Float64Array[] = Array.from({ length: duree + 1 }, () => new Float64Array(NB_TIRAGES))
  for (let s = 0; s < NB_TIRAGES; s++) {
    let cap = depart
    parAnnee[0][s] = cap
    for (let k = 0; k < v.length; k++) {
      cap = (cap + v[k]) * Math.exp(muM + sigmaM * gauss())
      if ((k + 1) % 12 === 0) parAnnee[(k + 1) / 12][s] = cap
    }
  }
  return parAnnee.map((x) => x.sort())
}

const centile = (tries: Float64Array, q: number) => tries[Math.min(tries.length - 1, Math.max(0, Math.round(q * (tries.length - 1))))]

export function simulerAvance(p: ParamsAvance): ResultatAvance {
  const v = versements(p)
  const verseFin: number[] = [p.depart]
  for (let k = 11; k < v.length; k += 12) verseFin.push(verseFin[verseFin.length - 1] + v.slice(k - 11, k + 1).reduce((a, b) => a + b, 0))
  const rNet = rendementNet(p)
  const net = (cap: number, a: number) => cap - impotSortie(cap, verseFin[a], p)
  const fixe = trajectoireFixe(p.depart, v, rNet)
  const sansFrais = trajectoireFixe(p.depart, v, p.rendement)
  const livret = trajectoireFixe(p.depart, v, p.tauxLivret)
  const verse = verseFin[p.duree]
  const base = {
    verse,
    coutFrais: Math.max(0, sansFrais[p.duree] - fixe[p.duree]),
    livret: livret[p.duree],
    rendementNet: rNet,
    plafondPeaDepasse: p.fiscalite === 'pea' && verse > PLAFOND_VERSEMENTS_PEA,
  }
  const actualise = (x: number) => x / Math.pow(1 + p.inflation / 100, p.duree)

  if (p.mode === 'fixe') {
    const brut = fixe[p.duree]
    const n = net(brut, p.duree)
    return { ...base, points: fixe.map((c, a) => ({ annee: a, verse: verseFin[a], net: net(c, a) })), brut, net: n, impots: brut - n, reel: actualise(n) }
  }

  const tries = trajectoiresAleatoires(p.depart, v, rNet, p.volatilite, p.duree)
  const points = tries.map((t, a) => {
    const bas = net(centile(t, 0.1), a)
    const haut = net(centile(t, 0.9), a)
    return { annee: a, verse: verseFin[a], net: net(centile(t, 0.5), a), bas, haut, plage: [bas, haut] as [number, number] }
  })
  const fin = tries[p.duree]
  const brut = centile(fin, 0.5)
  const n = net(brut, p.duree)
  let pertes = 0
  for (const c of fin) if (c < verse) pertes++
  return {
    ...base,
    points,
    brut,
    net: n,
    impots: brut - n,
    reel: actualise(n),
    pessimiste: points[p.duree].bas,
    optimiste: points[p.duree].haut,
    risquePerte: pertes / fin.length,
  }
}
