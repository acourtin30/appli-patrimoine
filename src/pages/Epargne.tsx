import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { db, enregistrerCompte, nouvelId, supprimerCompte, type Compte, type TypeCompte } from '../db'
import { lireMontant } from '../format'
import { Montant } from '../components/Montant'
import { Bouton, BoutonRond, Carte, Champ, classeSaisie, Jauge, Page, Panneau } from '../components/ui'
import { IcBanque, IcEpargne, IcPlus } from '../components/Icones'

/** Plafonds réglementaires (stables). Les taux changent : ils restent à saisir. */
const MODELES_LIVRET = [
  { nom: 'Livret A', plafond: 22950 },
  { nom: 'LDDS', plafond: 12000 },
  { nom: 'LEP', plafond: 10000 },
  { nom: 'Autre livret', plafond: undefined },
]

type Brouillon = {
  id?: string
  type: TypeCompte
  nom: string
  etablissement: string
  solde: string
  taux: string
  plafond: string
}

const vide = (type: TypeCompte): Brouillon => ({ type, nom: '', etablissement: '', solde: '', taux: '', plafond: '' })

const versBrouillon = (c: Compte): Brouillon => ({
  id: c.id,
  type: c.type,
  nom: c.nom,
  etablissement: c.etablissement ?? '',
  solde: String(c.solde).replace('.', ','),
  taux: c.taux != null ? String(c.taux).replace('.', ',') : '',
  plafond: c.plafond != null ? String(c.plafond) : '',
})

export default function Epargne() {
  const comptes = useLiveQuery(() => db.comptes.filter((c) => !c.deleted).toArray(), [])
  const [brouillon, setBrouillon] = useState<Brouillon | null>(null)

  if (!comptes) return null
  const courants = comptes.filter((c) => c.type === 'courant').sort((a, b) => b.solde - a.solde)
  const livrets = comptes.filter((c) => c.type === 'livret').sort((a, b) => b.solde - a.solde)
  const totalLivrets = livrets.reduce((a, c) => a + c.solde, 0)
  const interetsAnnuels = livrets.reduce((a, c) => a + (c.solde * (c.taux ?? 0)) / 100, 0)

  return (
    <Page
      titre="Épargne"
      retour
      action={
        <BoutonRond libelle="Ajouter un compte" onClick={() => setBrouillon(vide('livret'))}>
          <IcPlus taille={20} />
        </BoutonRond>
      }
    >
      <section className="rounded-[28px] p-5 flex flex-col gap-1" style={{ background: '#10262B' }}>
        <span className="text-xs tracking-[0.06em] uppercase text-[#A7C9C4]">Total des livrets</span>
        <span className="font-titre font-bold text-[34px] leading-tight">
          <Montant valeur={totalLivrets} />
        </span>
        <span className="text-[13px] text-[#A7C9C4]">
          Intérêts estimés sur un an : <Montant valeur={interetsAnnuels} />
        </span>
      </section>

      <Liste titre="Livrets" vide="Aucun livret. Ajoute ton Livret A, LDDS ou LEP." comptes={livrets} onOuvrir={(c) => setBrouillon(versBrouillon(c))} onAjouter={() => setBrouillon(vide('livret'))} />
      <Liste titre="Comptes courants" vide="Aucun compte courant. Ajoute Banque Postale, Trade Republic…" comptes={courants} onOuvrir={(c) => setBrouillon(versBrouillon(c))} onAjouter={() => setBrouillon(vide('courant'))} />

      <p className="m-0 text-xs text-doux px-1">
        Pour l’instant, les soldes se mettent à jour à la main : touche un compte pour le modifier. L’import des relevés arrive à l’étape suivante.
      </p>

      {brouillon && <Formulaire brouillon={brouillon} setBrouillon={setBrouillon} />}
    </Page>
  )
}

function Liste({ titre, vide, comptes, onOuvrir, onAjouter }: { titre: string; vide: string; comptes: Compte[]; onOuvrir: (c: Compte) => void; onAjouter: () => void }) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="m-0 text-sm font-semibold text-doux px-1">{titre}</h2>
      <Carte className="!py-1.5">
        {comptes.length === 0 ? (
          <button type="button" onClick={onAjouter} className="w-full text-left py-3 text-sm text-doux">
            {vide}
          </button>
        ) : (
          comptes.map((c, i) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onOuvrir(c)}
              className={`w-full flex flex-col gap-2 py-3 text-left ${i < comptes.length - 1 ? 'border-b border-ligne' : ''}`}
            >
              <span className="flex items-center gap-3 w-full">
                <span
                  className="w-9 h-9 rounded-[10px] flex items-center justify-center shrink-0"
                  style={c.type === 'livret' ? { background: 'rgba(94,234,212,0.14)', color: '#5EEAD4' } : { background: '#1E293B', color: '#CBD5E1' }}
                >
                  {c.type === 'livret' ? <IcEpargne taille={18} /> : <IcBanque taille={18} />}
                </span>
                <span className="flex-1 min-w-0 flex flex-col">
                  <span className="text-[15px] truncate">{c.nom}</span>
                  <span className="text-xs text-doux truncate">
                    {[c.etablissement, c.taux != null && c.type === 'livret' ? `${String(c.taux).replace('.', ',')} %` : null].filter(Boolean).join(' · ') || ' '}
                  </span>
                </span>
                <span className="font-titre font-semibold text-[15px]">
                  <Montant valeur={c.solde} centimes />
                </span>
              </span>
              {c.type === 'livret' && c.plafond ? (
                <span className="flex flex-col gap-1 w-full pl-12">
                  <Jauge valeur={c.solde / c.plafond} couleur="#5EEAD4" />
                  <span className="text-[11px] text-doux">
                    {Math.round((c.solde / c.plafond) * 100)} % du plafond (<Montant valeur={c.plafond} />)
                  </span>
                </span>
              ) : null}
            </button>
          ))
        )}
      </Carte>
    </div>
  )
}

function Formulaire({ brouillon, setBrouillon }: { brouillon: Brouillon; setBrouillon: (b: Brouillon | null) => void }) {
  const [confirmerSuppression, setConfirmerSuppression] = useState(false)
  const maj = (champ: Partial<Brouillon>) => setBrouillon({ ...brouillon, ...champ })
  const fermer = () => setBrouillon(null)
  const valide = brouillon.nom.trim() !== '' && brouillon.solde.trim() !== ''

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    if (!valide) return
    await enregistrerCompte({
      id: brouillon.id ?? nouvelId(),
      type: brouillon.type,
      nom: brouillon.nom.trim(),
      etablissement: brouillon.etablissement.trim() || undefined,
      solde: lireMontant(brouillon.solde),
      taux: brouillon.type === 'livret' && brouillon.taux.trim() ? lireMontant(brouillon.taux) : undefined,
      plafond: brouillon.type === 'livret' && brouillon.plafond.trim() ? lireMontant(brouillon.plafond) : undefined,
    })
    fermer()
  }

  return (
    <Panneau titre={brouillon.id ? 'Modifier le compte' : 'Nouveau compte'} ouvert onFermer={fermer}>
      <form onSubmit={enregistrer} className="flex flex-col gap-4">
        {!brouillon.id && (
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-fond" role="group" aria-label="Type de compte">
            {(['livret', 'courant'] as const).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={brouillon.type === t}
                onClick={() => maj({ type: t })}
                className={`h-11 rounded-xl text-sm font-semibold ${brouillon.type === t ? 'bg-carte text-texte' : 'text-doux'}`}
              >
                {t === 'livret' ? 'Livret' : 'Compte courant'}
              </button>
            ))}
          </div>
        )}

        {brouillon.type === 'livret' && !brouillon.id && (
          <div className="flex flex-wrap gap-2">
            {MODELES_LIVRET.map((m) => (
              <button
                key={m.nom}
                type="button"
                onClick={() => maj({ nom: m.nom === 'Autre livret' ? '' : m.nom, plafond: m.plafond ? String(m.plafond) : '' })}
                className="h-9 px-3.5 rounded-full bg-menthe/10 text-menthe text-[13px] font-medium"
              >
                {m.nom}
              </button>
            ))}
          </div>
        )}

        <Champ libelle="Nom">
          <input className={classeSaisie} value={brouillon.nom} onChange={(e) => maj({ nom: e.target.value })} placeholder={brouillon.type === 'livret' ? 'Livret A' : 'Compte courant'} required />
        </Champ>
        <Champ libelle="Établissement">
          <input className={classeSaisie} value={brouillon.etablissement} onChange={(e) => maj({ etablissement: e.target.value })} placeholder="Banque Postale, Trade Republic…" />
        </Champ>
        <Champ libelle="Solde actuel (€)">
          <input className={classeSaisie} inputMode="decimal" value={brouillon.solde} onChange={(e) => maj({ solde: e.target.value })} placeholder="0,00" required />
        </Champ>
        {brouillon.type === 'livret' && (
          <div className="grid grid-cols-2 gap-3">
            <Champ libelle="Taux (%)">
              <input className={classeSaisie} inputMode="decimal" value={brouillon.taux} onChange={(e) => maj({ taux: e.target.value })} placeholder="ex. 2,4" />
            </Champ>
            <Champ libelle="Plafond (€)">
              <input className={classeSaisie} inputMode="decimal" value={brouillon.plafond} onChange={(e) => maj({ plafond: e.target.value })} placeholder="22950" />
            </Champ>
          </div>
        )}

        <Bouton type="submit" disabled={!valide}>
          Enregistrer
        </Bouton>
        {brouillon.id &&
          (confirmerSuppression ? (
            <div className="grid grid-cols-2 gap-2">
              <Bouton variante="secondaire" onClick={() => setConfirmerSuppression(false)}>
                Annuler
              </Bouton>
              <Bouton
                variante="danger"
                onClick={async () => {
                  await supprimerCompte(brouillon.id!)
                  fermer()
                }}
              >
                Confirmer
              </Bouton>
            </div>
          ) : (
            <Bouton variante="danger" onClick={() => setConfirmerSuppression(true)}>
              Supprimer ce compte
            </Bouton>
          ))}
      </form>
    </Panneau>
  )
}
