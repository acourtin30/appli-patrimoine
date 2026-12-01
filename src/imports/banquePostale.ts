import {
  enLignes,
  iso,
  lireNombreFr,
  MOIS_FR,
  texteLigne,
  type ElementTexte,
  type MouvementLivretLu,
  type OperationLue,
  type ReleveLu,
  type SoldeLivretLu,
} from './types'

export const estBanquePostale = (el: ElementTexte[]) =>
  el.some((e) => /Banque Postale/i.test(e.str)) && el.some((e) => /Compte Courant Postal/i.test(e.str))

/** Nom court d'un livret à partir de l'intitulé de la banque. */
export function nomLivret(intitule: string): string {
  const t = intitule.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  if (/epargne populaire/.test(t)) return 'LEP'
  if (/developpement durable/.test(t)) return 'LDDS'
  if (/livret a\b/.test(t)) return 'Livret A'
  if (/livret jeune/.test(t)) return 'Livret Jeune'
  return intitule.replace(/\s*n°.*$/i, '').trim()
}

const MONTANT = /^[+-]?\s?\d{1,3}( \d{3})*,\d{2}$/
const LIGNES_A_IGNORER = /^(CARTE NUMERO|CARTE NO|EUR [\d,]+ CARTE|REF ?:|IDENT ?:|MANDAT ?:|DEFAULT|REFERENCE ?:|DATE DE VALEUR)/i

export function lireBanquePostale(elements: ElementTexte[]): ReleveLu {
  const lignes = enLignes(elements)

  // Date d'édition, pour retrouver l'année des opérations (le relevé n'affiche que jour/mois).
  let anneeEdition = new Date().getFullYear()
  let moisEdition = 12
  const edition = lignes.map(texteLigne).find((t) => /Relevé édité le/i.test(t))
  const mEd = edition?.match(/(\d{1,2}) (\p{L}+) (\d{4})/u)
  if (mEd) {
    anneeEdition = Number(mEd[3])
    moisEdition = MOIS_FR[mEd[2].toLowerCase()] ?? 12
  }
  const dateJM = (j: number, m: number) => iso(m > moisEdition ? anneeEdition - 1 : anneeEdition, m, j)

  // Titulaire : « MR NOM PRENOM »
  const titulaire: string[] = []
  for (const l of lignes) {
    const m = texteLigne(l).match(/^(?:MR|MME|MLLE|M\.?)\s+([A-ZÀ-Ý'-]{3,})\s+[A-ZÀ-Ý'-]+/)
    if (m && l[0].x > 250) {
      titulaire.push(m[1])
      break
    }
  }

  const soldes = new Map<string, SoldeLivretLu>()
  const operations: OperationLue[] = []
  const mouvements: MouvementLivretLu[] = []

  // Synthèse en haut du relevé : « Livret A n° … + 0,00 ¤ »
  let dateSynthese = ''
  for (const l of lignes) {
    const t = texteLigne(l)
    const mS = t.match(/Situation de vos comptes au (\d{1,2}) (\p{L}+) (\d{4})/u)
    if (mS) dateSynthese = iso(Number(mS[3]), MOIS_FR[mS[2].toLowerCase()] ?? 1, Number(mS[1]))
    if (dateSynthese && /^Livret/i.test(t) && t.includes('¤')) {
      const montant = t.match(/([+-])\s?([\d ]+,\d{2})\s*¤/)
      if (montant) {
        const solde = lireNombreFr(montant[2]) * (montant[1] === '-' ? -1 : 1)
        const livret = nomLivret(t)
        soldes.set(`${livret}|${dateSynthese}`, { livret, date: dateSynthese, solde })
      }
    }
  }

  // Opérations, section par section.
  type Section = { type: 'ccp' } | { type: 'livret'; nom: string } | null
  let section: Section = null
  let colDebit = 464
  let colCredit = 540
  let enCours: { date: string; lignes: string[]; montant: number; section: Exclude<Section, null> } | null = null

  const cloturer = () => {
    if (!enCours) return
    const [premiere, ...suite] = enCours.lignes
    const utiles = suite.filter((s) => !LIGNES_A_IGNORER.test(s))
    const brut = enCours.lignes.join(' ')
    const libelle = [premiere, ...utiles].join(' ').replace(/\s+/g, ' ').trim().slice(0, 90)
    if (enCours.section.type === 'ccp') {
      const achat = premiere.match(/(\d{2})\.(\d{2})\.(\d{2})\s*$/)
      const date = achat ? iso(2000 + Number(achat[3]), Number(achat[2]), Number(achat[1])) : enCours.date
      operations.push({ date, libelle, brut, montant: enCours.montant, compte: 'Banque Postale' })
    } else {
      mouvements.push({ livret: enCours.section.nom, date: enCours.date, montant: enCours.montant, libelle })
    }
    enCours = null
  }

  for (const l of lignes) {
    const t = texteLigne(l)
    if (t.includes('¤') && !/Débit|Crédit/.test(t)) continue // synthèse et mentions légales

    if (/^(Vos opérations )?Compte Courant Postal/i.test(t)) {
      cloturer()
      section = { type: 'ccp' }
      continue
    }
    if (/^Livret/i.test(t) && l[0].x < 120 && /n°/.test(t)) {
      cloturer()
      section = { type: 'livret', nom: nomLivret(t) }
      continue
    }
    if (/Débit/.test(t) && /Crédit/.test(t)) {
      const d = l.find((e) => /Débit/.test(e.str))!
      const c = l.find((e) => /Crédit/.test(e.str))!
      colDebit = d.x + d.w
      colCredit = c.x + c.w
      continue
    }
    if (!section) continue

    const mAncien = t.match(/^Ancien solde au (\d{2})\/(\d{2})\/(\d{4}) ([\d ]+,\d{2})/)
    if (mAncien && section.type === 'livret') {
      cloturer()
      const date = iso(Number(mAncien[3]), Number(mAncien[2]), Number(mAncien[1]))
      soldes.set(`${section.nom}|${date}`, { livret: section.nom, date, solde: lireNombreFr(mAncien[4]) })
      continue
    }
    if (/^(Total des opérations|Ancien solde)/i.test(t)) {
      cloturer()
      continue
    }
    const mNouveau = t.match(/^Nouveau solde au (\d{2})\/(\d{2})\/(\d{4}) ([\d ]+,\d{2})/)
    if (mNouveau) {
      cloturer()
      if (section.type === 'livret') {
        const livret = section.nom
        const date = iso(Number(mNouveau[3]), Number(mNouveau[2]), Number(mNouveau[1]))
        soldes.set(`${livret}|${date}`, { livret, date, solde: lireNombreFr(mNouveau[4]) })
      }
      section = null
      continue
    }

    const premier = l[0]
    const mDate = premier.str.match(/^(\d{2})\/(\d{2})$/)
    if (mDate && premier.x < 80) {
      cloturer()
      const montantEl = [...l].reverse().find((e) => e.x > 380 && MONTANT.test(e.str.trim()))
      if (!montantEl) continue
      const finMontant = montantEl.x + montantEl.w
      const estCredit = Math.abs(finMontant - colCredit) < Math.abs(finMontant - colDebit)
      const valeur = lireNombreFr(montantEl.str)
      const texte = l.filter((e) => e !== premier && e !== montantEl && e.x < 420).map((e) => e.str).join(' ').trim()
      enCours = {
        date: dateJM(Number(mDate[1]), Number(mDate[2])),
        lignes: [texte],
        montant: estCredit ? valeur : -valeur,
        section,
      }
    } else if (enCours && premier.x < 120 && premier.x > 70) {
      enCours.lignes.push(t)
    }
  }
  cloturer()

  return {
    source: 'banque-postale',
    titulaire,
    periode: dateSynthese || undefined,
    operations,
    soldesLivrets: [...soldes.values()],
    mouvementsLivrets: mouvements,
  }
}
