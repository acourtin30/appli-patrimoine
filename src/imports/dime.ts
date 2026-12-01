import type { OperationLue, ReleveLu } from './types'

/** Découpe une ligne CSV en tenant compte des guillemets. */
export function decouperCsv(ligne: string, sep = ','): string[] {
  const res: string[] = []
  let cur = ''
  let guillemets = false
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i]
    if (c === '"') {
      if (guillemets && ligne[i + 1] === '"') {
        cur += '"'
        i++
      } else guillemets = !guillemets
    } else if (c === sep && !guillemets) {
      res.push(cur)
      cur = ''
    } else cur += c
  }
  res.push(cur)
  return res.map((s) => s.trim())
}

export const estDime = (texte: string) => {
  const entete = texte.split(/\r?\n/)[0].toLowerCase().replace(/^﻿/, '')
  return ['date', 'note', 'amount', 'category', 'type'].every((c) => entete.includes(c))
}

const dateLocale = (s: string) => {
  // « 2026-11-30 10:53:51 +0000 »
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})\s*([+-]\d{2})(\d{2})?/)
  const d = m ? new Date(`${m[1]}T${m[2]}${m[3]}:${m[4] ?? '00'}`) : new Date(s)
  if (Number.isNaN(d.getTime())) return s.slice(0, 10)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function lireDime(texte: string): ReleveLu {
  const lignes = texte.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim())
  const entete = decouperCsv(lignes[0]).map((c) => c.toLowerCase())
  const idx = (n: string) => entete.indexOf(n)
  const [iDate, iNote, iMontant, iCat, iType] = ['date', 'note', 'amount', 'category', 'type'].map(idx)

  const operations: OperationLue[] = []
  for (const l of lignes.slice(1)) {
    const c = decouperCsv(l)
    const valeur = Math.abs(Number((c[iMontant] ?? '').replace(',', '.')))
    if (!Number.isFinite(valeur) || valeur === 0) continue
    const revenu = /income|revenu/i.test(c[iType] ?? '')
    const note = c[iNote] || c[iCat] || 'Dépense'
    operations.push({
      date: dateLocale(c[iDate] ?? ''),
      libelle: note,
      brut: note,
      montant: revenu ? valeur : -valeur,
      compte: 'Dime',
      categorieSource: c[iCat] || undefined,
    })
  }
  return { source: 'dime', titulaire: [], operations, soldesLivrets: [], mouvementsLivrets: [] }
}
