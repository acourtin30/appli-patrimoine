import { estBanquePostale, lireBanquePostale } from './banquePostale'
import { estDime, lireDime } from './dime'
import { estKraken, lireKraken } from './kraken'
import { estTradeRepublic, lireTradeRepublic } from './tradeRepublic'
import { estTradeRepublicCsv, lireTradeRepublicCsv } from './tradeRepublicCsv'
import type { ElementTexte, ReleveLu } from './types'

/** Extrait les morceaux de texte positionnés d'un PDF (pdf.js chargé à la demande). */
async function textePdf(donnees: ArrayBuffer): Promise<ElementTexte[]> {
  const pdfjs = await import('pdfjs-dist')
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const doc = await pdfjs.getDocument({ data: new Uint8Array(donnees) }).promise
  const elements: ElementTexte[] = []
  for (let p = 1; p <= doc.numPages; p++) {
    const contenu = await (await doc.getPage(p)).getTextContent()
    for (const it of contenu.items) {
      if (!('str' in it) || !it.str.trim()) continue
      elements.push({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, page: p })
    }
  }
  return elements
}

/** Reconnaît le fichier (relevé Banque Postale, Trade Republic, export Dime) et le lit. */
export async function lireFichier(fichier: File): Promise<ReleveLu> {
  const estPdf = fichier.type === 'application/pdf' || /\.pdf$/i.test(fichier.name)
  if (estPdf) {
    const el = await textePdf(await fichier.arrayBuffer())
    if (estBanquePostale(el)) return lireBanquePostale(el)
    if (estTradeRepublic(el)) return lireTradeRepublic(el)
    throw new Error('Ce PDF n’est pas reconnu. Pour l’instant, l’appli lit les relevés Banque Postale et Trade Republic.')
  }
  const texte = await fichier.text()
  if (estTradeRepublicCsv(texte)) return lireTradeRepublicCsv(texte)
  if (estKraken(texte)) return lireKraken(texte)
  if (estDime(texte)) return lireDime(texte)
  throw new Error('Ce fichier n’est pas reconnu. Formats acceptés : relevé PDF Banque Postale ou Trade Republic, export CSV Trade Republic, Dime ou Kraken (trades).')
}
