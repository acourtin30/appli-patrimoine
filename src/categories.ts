import { db, type Categorie, type Operation, type TypeCategorie } from './db'

/** Identifiants fixes : les catégories par défaut sont les mêmes sur tous les appareils (la fusion ne les double pas). */
export const CAT_NON_CLASSE = 'cat-non-classe'
export const CAT_AUTRES_REVENUS = 'cat-autres-revenus'
export const CAT_VIREMENTS_INTERNES = 'cat-virements-internes'

type Defaut = [id: string, nom: string, type: TypeCategorie, couleur: string, motsCles: string[], emoji: string]

const DEFAUTS: Defaut[] = [
  ['cat-courses', 'Courses', 'depense', '#34D399', ['CARREFOUR', 'LECLERC', 'INTERMARCHE', 'ITM ', 'AUCHAN', 'LIDL', 'ALDI', 'SUPER U', 'HYPER U', 'CASINO', 'MONOPRIX', 'FRANPRIX', 'NETTO', 'BIOCOOP', 'GRAND FRAIS', 'COURSES'], '🛒'],
  ['cat-essence', 'Essence', 'depense', '#FBBF24', ['STATION INTER', 'STATION U', 'STATION ESSO', 'TOTALENERGIES', 'TOTAL ', 'ESSO', 'AVIA', 'AUTOROUTE', 'ASF', 'VINCI', 'SANEF', 'PEAGE', 'PARKING', 'SNCF', 'TISSEO', 'ESSENCE', 'CARBURANT'], '⛽'],
  ['cat-food', 'Food', 'depense', '#F97316', ['MCDONALD', 'MC DO', 'BURGER KING', 'B.KING', 'KFC', 'UBER EATS', 'DELIVEROO', 'O SPECIAL', 'MARIE BLACHERE', 'BOULANGERIE', 'MAXICOFFEE', 'IVS FRANCE', 'SELECTA', 'RESTAURANT', 'PIZZ', 'SUSHI', 'KEBAB'], '🍔'],
  ['cat-sorties', 'Sorties', 'depense', '#F472B6', ['BOWLING', 'CINEMA', 'PATHE', 'CGR', 'LE STAR', 'BAR ', 'CONCERT', 'FNAC SPECTACLE'], '🎉'],
  ['cat-boutique', 'Boutique', 'depense', '#A78BFA', ['MANGO', 'ZARA', 'PUMA', 'NIKE', 'ADIDAS', 'AMAZON', 'FNAC', 'ACTION', 'H&M', 'KIABI', 'CELIO', 'JULES', 'SEPHORA'], '👕'],
  ['cat-utilitaire', 'Utilitaire', 'depense', '#94A3B8', ['NORAUTO', 'FEU VERT', 'LEROY MERLIN', 'CASTORAMA', 'BRICO', 'CONTROLE TECHNIQUE'], '💡'],
  ['cat-soins', 'Soins', 'depense', '#F87171', ['PHARMACIE', 'DOCTOLIB', 'MEDECIN', 'DENTISTE', 'OPTIC', 'COIFF'], '🏥'],
  ['cat-sport', 'Sport', 'depense', '#38BDF8', ['BASIC FIT', 'BASIC-FIT', 'FITNESS', 'ESCALADE', 'DECATHLON', 'INTERSPORT', 'GO SPORT'], '🏃'],
  ['cat-logement', 'Logement', 'fixe', '#818CF8', ['ROUCAYROL', 'LOYER', 'EDF', 'ENGIE', 'VEOLIA', 'TOTALENERGIES ELEC'], '🏠'],
  ['cat-abonnements', 'Abonnements', 'fixe', '#2DD4BF', ['BOUYGUES', 'FREE MOBILE', 'FREE TELECOM', 'ORANGE', 'SFR', 'SOSH', 'NETFLIX', 'SPOTIFY', 'DEEZER', 'APPLE.COM', 'DISNEY', 'CANAL'], '📱'],
  ['cat-assurances', 'Assurances', 'fixe', '#A78BFA', ['MATMUT', 'MAIF', 'MACIF', 'AXA', 'ALLIANZ', 'GMF', 'MUTUELLE', 'MGEN', 'ASSURANCE'], '🛡️'],
  ['cat-credits', 'Crédits & prêts', 'fixe', '#F87171', ['ECHEANCE PRET', 'REMBOURSEMENT PRET', 'CREDIT AUTO'], '🏦'],
  [CAT_NON_CLASSE, 'Non classé', 'depense', '#64748B', [], '❔'],
  ['cat-salaire', 'Salaire', 'revenu', '#5EEAD4', ['SALAIRE', 'PAYCHECK'], '💼'],
  ['cat-aides', 'Aides (CAF, APL…)', 'revenu', '#22D3EE', ['CAF DE', 'ACTION LOGEMENT', 'CPAM', 'FRANCE TRAVAIL', 'PRIME ACTIVITE'], '🏛️'],
  [CAT_AUTRES_REVENUS, 'Autres revenus', 'revenu', '#A3E635', ['SAVEBACK', 'INTEREST', 'CASHBACK', 'DIVIDEND', 'REMBOURSEMENT', 'PAYPAL'], '💶'],
  [CAT_VIREMENTS_INTERNES, 'Virements entre mes comptes', 'transfert', '#475569', ['VERSEMENT CARTE', 'VERSEMENT DAB'], '🔁'],
  ['cat-investissements', 'Investissements & épargne', 'transfert', '#0EA5E9', ['SAVINGS PLAN', 'VERSEMENT PEA', 'BITSTACK', 'LIVRET', 'EPARGNE'], '📈'],
]

/** Correspondance des catégories Dime vers celles de l'appli. */
const DIME: Record<string, string> = {
  courses: 'cat-courses',
  essence: 'cat-essence',
  food: 'cat-food',
  sorties: 'cat-sorties',
  boutique: 'cat-boutique',
  utilitaire: 'cat-utilitaire',
  soins: 'cat-soins',
  sport: 'cat-sport',
  paycheck: 'cat-salaire',
  salaire: 'cat-salaire',
}

export const COULEURS = ['#5EEAD4', '#34D399', '#A3E635', '#FBBF24', '#F97316', '#F87171', '#F472B6', '#A78BFA', '#818CF8', '#38BDF8', '#22D3EE', '#94A3B8']

export const normaliser = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()

/** Crée les catégories par défaut au premier lancement (sans écraser celles modifiées). */
export async function initialiserCategories() {
  const existantes = new Map((await db.categories.toArray()).map((c) => [c.id, c]))
  const manquantes = DEFAUTS.filter(([id]) => !existantes.has(id)).map(
    ([id, nom, type, couleur, motsCles, emoji]): Categorie => ({ id, nom, emoji, type, couleur, motsCles, ordre: DEFAUTS.findIndex((d) => d[0] === id), updatedAt: 0 }),
  )
  // updatedAt = 0 : une version modifiée sur un autre appareil gagnera toujours à la fusion.
  if (manquantes.length) await db.categories.bulkPut(manquantes)
  // Ajoute l'emoji par défaut aux catégories créées avant qu'il existe (sans toucher à la date de modification).
  const sansEmoji = DEFAUTS.flatMap(([id, , , , , emoji]) => {
    const c = existantes.get(id)
    return c && !c.emoji ? [{ ...c, emoji }] : []
  })
  if (sansEmoji.length) await db.categories.bulkPut(sansEmoji)
  await migrerChargesFixes(existantes)
}

/** Version 4 : les charges fixes (logement, abonnements, assurances) sortent des dépenses du quotidien. */
async function migrerChargesFixes(existantes: Map<string, Categorie>) {
  if (await db.reglages.get('migration-charges-fixes')) return
  const assurances = ['MATMUT', 'MAIF', 'MACIF', 'AXA', 'ALLIANZ', 'GMF']
  const maj: Categorie[] = []
  const log = existantes.get('cat-logement')
  if (log && log.type === 'depense') maj.push({ ...log, type: 'fixe', updatedAt: Date.now() })
  const abo = existantes.get('cat-abonnements')
  if (abo && abo.type === 'depense')
    maj.push({ ...abo, type: 'fixe', nom: abo.nom === 'Abonnements & assurances' ? 'Abonnements' : abo.nom, motsCles: abo.motsCles.filter((m) => !assurances.includes(normaliser(m))), updatedAt: Date.now() })
  if (maj.length) await db.categories.bulkPut(maj)
  await db.reglages.put({ cle: 'migration-charges-fixes', valeur: Date.now() })
  if (existantes.size) await reclasserTout()
}

/**
 * Trouve la catégorie d'un libellé : le mot-clé trouvé le plus tôt dans le texte gagne
 * (« VIREMENT DE CAF … TCOURTIN » → CAF, pas le nom du titulaire), à égalité le plus long.
 */
export function categoriser(brut: string, montant: number, categories: Categorie[]): string {
  const texte = ' ' + normaliser(brut) + ' '
  let meilleur: { id: string; pos: number; long: number } | null = null
  for (const c of categories) {
    if (c.deleted) continue
    for (const mot of c.motsCles) {
      const m = normaliser(mot)
      if (!m) continue
      // Le mot-clé doit commencer un mot (« ACTION » ne doit pas matcher « TRANSACTION ») ; 3 lettres ou moins : mot entier
      const echappe = m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const trouve = new RegExp(m.length <= 3 ? `(^|[^A-Z0-9])${echappe}(?![A-Z0-9])` : `(^|[^A-Z0-9])${echappe}`).exec(texte)
      if (!trouve) continue
      const pos = trouve.index
      if (!meilleur || pos < meilleur.pos || (pos === meilleur.pos && m.length > meilleur.long)) meilleur = { id: c.id, pos, long: m.length }
    }
  }
  if (meilleur) return meilleur.id
  return montant > 0 ? CAT_AUTRES_REVENUS : CAT_NON_CLASSE
}

/** Catégorie de l'appli pour une catégorie Dime (créée si elle n'existe pas encore). */
export async function categorieDepuisDime(nomDime: string, montant: number, categories: Categorie[]): Promise<string> {
  const cle = normaliser(nomDime).toLowerCase()
  const mappee = DIME[cle]
  if (mappee && categories.some((c) => c.id === mappee && !c.deleted)) return mappee
  const meme = categories.find((c) => !c.deleted && normaliser(c.nom) === normaliser(nomDime))
  if (meme) return meme.id
  const id = `cat-${cle.replace(/[^a-z0-9]+/g, '-')}`
  const nouvelle: Categorie = {
    id,
    nom: nomDime,
    emoji: '🏷️',
    type: montant > 0 ? 'revenu' : 'depense',
    couleur: COULEURS[categories.length % COULEURS.length],
    motsCles: [],
    ordre: categories.length,
    updatedAt: Date.now(),
  }
  await db.categories.put(nouvelle)
  categories.push(nouvelle)
  return id
}

/** Reclasse toutes les opérations dont la catégorie n'a pas été choisie à la main. */
export async function reclasserTout() {
  const categories = await db.categories.toArray()
  const ops = await db.operations.filter((o) => !o.deleted && !o.categorieManuelle && o.source !== 'dime' && o.source !== 'manuel').toArray()
  const maj: Operation[] = []
  for (const o of ops) {
    let id = categoriser(o.brut, o.montant, categories)
    const parMcc = id === CAT_NON_CLASSE ? categorieParMcc(o.mcc) : undefined
    if (parMcc && categories.some((c) => c.id === parMcc && !c.deleted)) id = parMcc
    if (id !== o.categorieId) maj.push({ ...o, categorieId: id, updatedAt: Date.now() })
  }
  if (maj.length) await db.operations.bulkPut(maj)
  return maj.length
}

/** Libellé lisible : sans « ACHAT CB », dates, références, et en minuscules si tout est en majuscules. */
export function libelleLisible(libelle: string): string {
  let s = libelle
    .replace(/^ACHAT CB\s+/i, '')
    .replace(/\s+\d{2}\.\d{2}\.\d{2}\b.*$/, '')
    .replace(/^PRELEVEMENT DE\s+/i, '')
    .replace(/^VIREMENT INSTANTANE (WERO )?(A|DE)\s+/i, (_m, _w, sens) => (sens.toUpperCase() === 'A' ? 'Virement à ' : 'Virement de '))
    .replace(/^VIREMENT (DE|POUR)\s+/i, (_, sens) => (sens.toUpperCase() === 'DE' ? 'Virement de ' : 'Virement pour '))
    .replace(/^Outgoing transfer for\s+/i, 'Virement à ')
    .replace(/^Incoming transfer from\s+/i, 'Virement de ')
    .replace(/\b[0-9a-f]{32}\b/gi, '')
    .replace(/\s+(REFERENCE|COMPTE|DEFAULT)\b.*$/i, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (s === s.toUpperCase() && /[A-Z]/.test(s)) s = s.toLowerCase().replace(/(^|[\s(/*'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
  return s.replace(/^(Virement (à|de|pour)) (\p{L})/u, (_, v, _s, l) => `${v} ${l.toUpperCase()}`) || libelle
}

/** Mot-clé proposé quand on reclasse une opération à la main. */
export function motCleSuggere(libelle: string): string {
  const mots = normaliser(libelleLisible(libelle))
    .replace(/^VIREMENT (A|DE|POUR) /, '')
    .split(' ')
    .filter((m) => m.length > 1 && !/\d/.test(m))
  return mots.slice(0, 2).join(' ')
}

export const EMOJIS = ['🛒', '⛽', '🍔', '🍕', '☕', '🎉', '🍻', '👕', '💡', '🏥', '💊', '🏃', '🏠', '📱', '🚗', '🚆', '✈️', '🎁', '🐶', '🎮', '📚', '💇', '💼', '🏛️', '💶', '🔁', '📈', '🏷️', '❔']

export const emojiDe = (c?: Pick<Categorie, 'emoji' | 'nom'>) => c?.emoji || (c?.nom ?? '?').charAt(0)

/** Codes commerçant des paiements par carte (MCC) → catégorie, utilisés quand aucun mot-clé ne correspond. */
const MCC: [RegExp, string][] = [
  [/^(5411|5422|5441|5451|5462|5499|5331|5310|5300)$/, 'cat-courses'],
  [/^(5541|5542|5172|5983|4784|7523|9405|4111|4112|4121|4131|7512)$/, 'cat-essence'],
  [/^(5811|5812|5813|5814)$/, 'cat-food'],
  [/^(7832|7922|7929|7991|7996|7999|7011|4722|7911)$/, 'cat-sorties'],
  [/^(7997|7941|5941)$/, 'cat-sport'],
  [/^(5611|5621|5631|5641|5651|5655|5661|5691|5699|5311|5945|5200|5732|5734|5977|5994)$/, 'cat-boutique'],
  [/^(5912|8011|8021|8031|8041|8042|8043|8049|8062|8099|7230|7298)$/, 'cat-soins'],
  [/^(5251|5533|5531|7538|7542|5712|5719)$/, 'cat-utilitaire'],
]
export const categorieParMcc = (mcc?: string) => (mcc ? MCC.find(([r]) => r.test(mcc))?.[1] : undefined)
