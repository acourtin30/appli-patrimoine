import { MOIS_FR, iso } from './types'

/**
 * Lecture d'une capture d'écran d'ordre (Kraken, Trade Republic…) sur l'appareil, avec tesseract.js.
 * Le moteur et le modèle français sont servis par l'appli (public/tesseract) : rien n'est envoyé.
 */

export interface OrdreLu {
  type?: 'achat' | 'vente'
  /** Symbole ou nom de l'actif lu (ex. BTC) */
  actif?: string
  quantite?: number
  cours?: number
  frais?: number
  total?: number
  date?: string
}

/** Image → niveaux de gris, en clair sur foncé inversé (Kraken est blanc sur noir), agrandie si petite. */
async function preparer(fichier: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(fichier)
  const echelle = bmp.width < 900 ? 2 : 1
  const c = document.createElement('canvas')
  c.width = bmp.width * echelle
  c.height = bmp.height * echelle
  const ctx = c.getContext('2d')!
  ctx.drawImage(bmp, 0, 0, c.width, c.height)
  const img = ctx.getImageData(0, 0, c.width, c.height)
  const d = img.data
  let somme = 0
  for (let i = 0; i < d.length; i += 4) {
    const g = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    d[i] = d[i + 1] = d[i + 2] = g
    somme += g
  }
  if (somme / (d.length / 4) < 128) for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 255 - d[i]
  ctx.putImageData(img, 0, 0)
  return c
}

export async function lireTexteCapture(fichier: Blob, progres?: (p: number) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js')
  const base = `${import.meta.env.BASE_URL}tesseract/`
  const worker = await createWorker('fra', 1, {
    workerPath: `${base}worker.min.js`,
    corePath: base,
    langPath: `${base}lang`,
    gzip: true,
    workerBlobURL: false,
    logger: (m) => m.status === 'recognizing text' && progres?.(m.progress),
  })
  try {
    const { data } = await worker.recognize(await preparer(fichier))
    return data.text
  } finally {
    await worker.terminate()
  }
}

// ————— Extraction des champs —————

/** « 54 850,0429 » → 54850.0429 ; « 0,0018051 » → 0.0018051 ; « 1.234,5 » → 1234.5 */
export function lireNombre(s: string): number | undefined {
  let t = s.replace(/[\s  ']/g, '').replace(/[Oo](?=[\d,.])/g, '0')
  if (/,\d+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.')
  else if (/\.\d{3}(\.|$)/.test(t) && !/\.\d{1,2}$/.test(t)) t = t.replace(/\./g, '')
  const n = Number(t)
  return Number.isFinite(n) ? n : undefined
}

const NOMBRE = String.raw`(\d[\d\s  .,']*\d|\d)`

/** Premier nombre après un libellé, sur la même ligne. */
function apres(lignes: string[], libelle: RegExp, devise?: 'eur' | 'pas-eur'): { n: number; suite: string } | undefined {
  for (const l of lignes) {
    const m = l.match(libelle)
    if (!m) continue
    const reste = l.slice((m.index ?? 0) + m[0].length)
    const r = reste.match(new RegExp(`${NOMBRE}\\s*(€|EUR|E\\b)?\\s*([A-Za-z]{2,6})?`))
    if (!r) continue
    const estEur = !!r[2] || /€/.test(reste)
    if (devise === 'eur' && !estEur && /[A-Z]{2,6}/.test(r[3] ?? '')) continue
    if (devise === 'pas-eur' && estEur) continue
    const n = lireNombre(r[1])
    if (n !== undefined) return { n, suite: r[3] ?? '' }
  }
}

function lireDate(texte: string): string | undefined {
  const t = texte.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const m = t.match(/(\d{1,2})\s*(?:er)?\s+(janv|fevr|mars|avr|mai|juin|juil|aout|sept|oct|nov|dec)[a-z]*\.?\s+(\d{4})/)
  if (m) return iso(Number(m[3]), MOIS_FR[m[2]] ?? MOIS_FR[m[2].slice(0, 3)], Number(m[1]))
  const n = t.match(/(\d{2})[/.-](\d{2})[/.-](\d{4})/)
  if (n) return iso(Number(n[3]), Number(n[2]), Number(n[1]))
  const i = t.match(/(\d{4})-(\d{2})-(\d{2})/)
  if (i) return `${i[1]}-${i[2]}-${i[3]}`
}

export function analyserCapture(texte: string): OrdreLu {
  const lignes = texte
    .split(/\r?\n/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const tout = lignes.join(' ')
  const r: OrdreLu = {}

  if (/vendu|vente|ordre de vente|\bsell\b|\bsold\b/i.test(tout)) r.type = 'vente'
  else if (/achet|achat|ordre d.achat|\bbuy\b|\bbought\b|investi/i.test(tout)) r.type = 'achat'

  // Actif : « en actifs BTC », « de BTC », ou le symbole après la quantité
  const actif = tout.match(/(?:en actifs?|actifs?|de)\s+([A-Z]{2,6})\b/)
  if (actif) r.actif = actif[1]

  const quantite = apres(lignes, /\b(montant|quantit[ée]|titres?|parts?|actions?|volume)\b\s*:?/i, 'pas-eur')
  if (quantite) {
    r.quantite = quantite.n
    if (!r.actif && /^[A-Z]{2,6}$/.test(quantite.suite)) r.actif = quantite.suite
  }
  r.cours = apres(lignes, /\b(prix(?: moyen| par (?:titre|part|action|unit[ée]))?|cours)\b\s*:?/i, 'eur')?.n
  r.frais = apres(lignes, /\bfrais\b\s*:?/i, 'eur')?.n
  r.total = apres(lignes, /\btotal\b\s*:?/i, 'eur')?.n
  r.date = lireDate(tout)

  // Quantité manquante : on la déduit du total, des frais et du prix
  if (!r.quantite && r.total && r.cours) {
    const net = r.type === 'vente' ? r.total + (r.frais ?? 0) : r.total - (r.frais ?? 0)
    if (net > 0) r.quantite = Math.round((net / r.cours) * 1e8) / 1e8
  }
  return r
}
