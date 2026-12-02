import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { db, enregistrerLivret, nouvelId, rejouer, type Compte } from '../db'
import { lireMontant } from '../format'
import { Montant } from '../components/Montant'
import { Courbe } from '../components/Courbe'
import { PanneauMouvement, type SensMouvement } from '../components/PanneauMouvement'
import { Bouton, BoutonRond, Carte, Champ, classeSaisie, Jauge, Page, Panneau } from '../components/ui'
import { IcPlus } from '../components/Icones'
import { emojiLivret } from '../epargne'

/** Plafonds réglementaires (stables). Les taux changent : ils restent à saisir. */
export const MODELES_LIVRET = [
  { nom: 'Livret A', plafond: 22950 },
  { nom: 'LDDS', plafond: 12000 },
  { nom: 'LEP', plafond: 10000 },
  { nom: 'Autre livret', plafond: undefined },
]

export default function Epargne() {
  const livrets = useLiveQuery(() => db.comptes.filter((c) => !c.deleted && c.type === 'livret').toArray(), [])
  const mouvements = useLiveQuery(() => db.mouvements.filter((m) => !m.deleted).toArray(), [])
  const [creation, setCreation] = useState(false)
  const [mouvement, setMouvement] = useState<{ compte: Compte; sens: SensMouvement } | null>(null)

  // Courbe de l'épargne totale : chaque livret rejoué, sommé aux dates où quelque chose a bougé.
  const courbe = useMemo(() => {
    if (!livrets || !mouvements) return []
    const parLivret = livrets.map((l) => rejouer(mouvements.filter((m) => m.compteId === l.id)))
    const dates = [...new Set(parLivret.flat().map((p) => p.date))].sort()
    return dates.map((date) => ({
      date,
      valeur: parLivret.reduce((tot, pts) => {
        const avant = pts.filter((p) => p.date <= date)
        return tot + (avant.length ? avant[avant.length - 1].solde : 0)
      }, 0),
    }))
  }, [livrets, mouvements])

  if (!livrets) return null
  const tries = [...livrets].sort((a, b) => b.solde - a.solde)
  const total = livrets.reduce((a, c) => a + c.solde, 0)
  const interets = livrets.reduce((a, c) => a + (c.solde * (c.taux ?? 0)) / 100, 0)

  return (
    <Page
      titre="Épargne"
      retour
      action={
        <BoutonRond libelle="Ajouter un livret" onClick={() => setCreation(true)}>
          <IcPlus taille={20} />
        </BoutonRond>
      }
    >
      <section className="rounded-[28px] p-5 flex flex-col gap-1" style={{ background: '#10262B' }}>
        <span className="text-xs tracking-[0.06em] uppercase text-[#A7C9C4]">Total des livrets</span>
        <span className="font-titre font-bold text-[34px] leading-tight">
          <Montant valeur={total} />
        </span>
        <span className="text-[13px] text-[#A7C9C4]">
          Intérêts estimés sur un an : <Montant valeur={interets} />
        </span>
        <div className="mt-2">
          <Courbe points={courbe} libelle="Épargne" />
        </div>
      </section>

      {tries.length === 0 ? (
        <Carte className="flex flex-col gap-3 p-5">
          <p className="m-0 text-[14px] text-doux leading-relaxed">
            Ajoute tes livrets à la main, ou importe ton relevé Banque Postale depuis la page Dépenses (ou depuis la page d’un livret) : le Livret A et le LEP seront créés et mis à jour automatiquement.
          </p>
          <Bouton onClick={() => setCreation(true)}>
            <IcPlus taille={18} /> Ajouter un livret
          </Bouton>
        </Carte>
      ) : (
        tries.map((c) => (
          <Carte key={c.id} className="flex flex-col gap-3">
            <Link to={`/epargne/${c.id}`} className="flex items-center gap-3 no-underline text-texte">
              <span className="w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 text-[20px]" style={{ background: 'rgba(94,234,212,0.14)' }} aria-hidden="true">
                {emojiLivret(c.nom)}
              </span>
              <span className="flex-1 min-w-0 flex flex-col">
                <span className="text-[16px] font-semibold truncate">{c.nom}</span>
                <span className="text-xs text-doux truncate">{[c.etablissement, c.taux != null ? `${String(c.taux).replace('.', ',')} %` : null].filter(Boolean).join(' · ') || 'Voir le détail'}</span>
              </span>
              <span className="font-titre font-bold text-[18px]">
                <Montant valeur={c.solde} centimes />
              </span>
            </Link>
            {c.plafond ? (
              <div className="flex flex-col gap-1">
                <Jauge valeur={c.solde / c.plafond} couleur="#5EEAD4" />
                <span className="text-[11px] text-doux">
                  {Math.round((c.solde / c.plafond) * 100)} % du plafond (<Montant valeur={c.plafond} />)
                </span>
              </div>
            ) : null}
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setMouvement({ compte: c, sens: 'retrait' })} className="h-11 rounded-2xl bg-rouge/10 text-rouge font-semibold text-[15px]" aria-label={`Retrait sur ${c.nom}`}>
                − Retrait
              </button>
              <button type="button" onClick={() => setMouvement({ compte: c, sens: 'versement' })} className="h-11 rounded-2xl bg-menthe/12 text-menthe font-semibold text-[15px]" aria-label={`Versement sur ${c.nom}`}>
                + Versement
              </button>
            </div>
          </Carte>
        ))
      )}

      {creation && <PanneauLivret onFermer={() => setCreation(false)} />}
      {mouvement && <PanneauMouvement compte={mouvement.compte} sens={mouvement.sens} onFermer={() => setMouvement(null)} />}
    </Page>
  )
}

/** Création ou modification des infos d'un livret (le solde, lui, bouge avec + / −). */
export function PanneauLivret({ compte, onFermer }: { compte?: Compte; onFermer: () => void }) {
  const [nom, setNom] = useState(compte?.nom ?? '')
  const [etablissement, setEtablissement] = useState(compte?.etablissement ?? '')
  const [solde, setSolde] = useState('')
  const [taux, setTaux] = useState(compte?.taux != null ? String(compte.taux).replace('.', ',') : '')
  const [plafond, setPlafond] = useState(compte?.plafond != null ? String(compte.plafond) : '')
  const valide = nom.trim() !== '' && (compte || solde.trim() !== '')

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    if (!valide) return
    await enregistrerLivret(
      {
        id: compte?.id ?? nouvelId(),
        type: 'livret',
        nom: nom.trim(),
        etablissement: etablissement.trim() || undefined,
        taux: taux.trim() ? lireMontant(taux) : undefined,
        plafond: plafond.trim() ? lireMontant(plafond) : undefined,
      },
      compte ? undefined : lireMontant(solde),
    )
    onFermer()
  }

  return (
    <Panneau titre={compte ? 'Modifier le livret' : 'Nouveau livret'} ouvert onFermer={onFermer}>
      <form onSubmit={enregistrer} className="flex flex-col gap-4">
        {!compte && (
          <div className="flex flex-wrap gap-2">
            {MODELES_LIVRET.map((m) => (
              <button
                key={m.nom}
                type="button"
                onClick={() => {
                  setNom(m.nom === 'Autre livret' ? '' : m.nom)
                  setPlafond(m.plafond ? String(m.plafond) : '')
                }}
                className="h-9 px-3.5 rounded-full bg-menthe/10 text-menthe text-[13px] font-medium"
              >
                {m.nom}
              </button>
            ))}
          </div>
        )}
        <Champ libelle="Nom">
          <input className={classeSaisie} value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Livret A" required />
        </Champ>
        <Champ libelle="Établissement">
          <input className={classeSaisie} value={etablissement} onChange={(e) => setEtablissement(e.target.value)} placeholder="Banque Postale…" />
        </Champ>
        {!compte && (
          <Champ libelle="Solde actuel (€)">
            <input className={classeSaisie} inputMode="decimal" value={solde} onChange={(e) => setSolde(e.target.value)} placeholder="0,00" required />
          </Champ>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Champ libelle="Taux (%)">
            <input className={classeSaisie} inputMode="decimal" value={taux} onChange={(e) => setTaux(e.target.value)} placeholder="ex. 2,4" />
          </Champ>
          <Champ libelle="Plafond (€)">
            <input className={classeSaisie} inputMode="decimal" value={plafond} onChange={(e) => setPlafond(e.target.value)} placeholder="22950" />
          </Champ>
        </div>
        <Bouton type="submit" disabled={!valide}>
          Enregistrer
        </Bouton>
      </form>
    </Panneau>
  )
}
