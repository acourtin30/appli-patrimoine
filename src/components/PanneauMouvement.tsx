import { useState, type FormEvent } from 'react'
import { ajouterMouvement, aujourdhui, type Compte } from '../db'
import { eurosCentimes, lireMontant } from '../format'
import { Bouton, Champ, classeSaisie, Panneau } from './ui'

export type SensMouvement = 'versement' | 'retrait' | 'interets' | 'correction'

const RAPIDES = [10, 50, 100, 500]

/** Versement (+), retrait (−) ou correction du solde d'un livret. */
export function PanneauMouvement({ compte, sens, onFermer }: { compte: Compte; sens: SensMouvement; onFermer: () => void }) {
  const [montant, setMontant] = useState(sens === 'correction' ? String(compte.solde).replace('.', ',') : '')
  const [date, setDate] = useState(aujourdhui())
  const valeur = lireMontant(montant)
  const valide = sens === 'correction' ? montant.trim() !== '' && valeur >= 0 : valeur > 0
  const apres = sens === 'versement' || sens === 'interets' ? compte.solde + valeur : sens === 'retrait' ? compte.solde - valeur : valeur

  const titre = { interets: `Intérêts · ${compte.nom}`, versement: `Versement · ${compte.nom}`, retrait: `Retrait · ${compte.nom}`, correction: `Corriger le solde · ${compte.nom}` }[sens]

  const valider = async (e: FormEvent) => {
    e.preventDefault()
    if (!valide) return
    if (sens === 'correction') await ajouterMouvement(compte.id, { type: 'releve', montant: valeur, date, libelle: 'Solde corrigé' })
    else await ajouterMouvement(compte.id, { type: sens, montant: sens === 'retrait' ? -valeur : valeur, date })
    onFermer()
  }

  return (
    <Panneau titre={titre} ouvert onFermer={onFermer}>
      <form onSubmit={valider} className="flex flex-col gap-4">
        <Champ libelle={sens === 'correction' ? 'Nouveau solde (€)' : 'Montant (€)'}>
          <input className={`${classeSaisie} text-xl font-titre`} inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value)} placeholder="0,00" autoFocus required />
        </Champ>
        {(sens === 'versement' || sens === 'retrait') && (
          <div className="grid grid-cols-4 gap-2">
            {RAPIDES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setMontant(String(Math.round((valeur + r) * 100) / 100).replace('.', ','))}
                className={`h-11 rounded-2xl text-sm font-semibold ${sens === 'versement' ? 'bg-menthe/12 text-menthe' : 'bg-rouge/12 text-rouge'}`}
              >
                {sens === 'versement' ? '+' : '−'}
                {r}
              </button>
            ))}
          </div>
        )}
        <Champ libelle="Date">
          <input className={classeSaisie} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Champ>
        <p className="m-0 text-sm text-doux">
          Solde après : <strong className="text-texte font-titre font-semibold">{eurosCentimes(apres)}</strong>
          {compte.plafond && apres > compte.plafond ? <span className="text-ambre"> · au-dessus du plafond</span> : null}
          {apres < 0 ? <span className="text-rouge"> · solde négatif</span> : null}
        </p>
        <Bouton type="submit" disabled={!valide}>
          Valider
        </Bouton>
      </form>
    </Panneau>
  )
}
