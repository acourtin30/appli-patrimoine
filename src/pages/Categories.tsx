import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type FormEvent } from 'react'
import { CAT_NON_CLASSE, COULEURS, EMOJIS, emojiDe, normaliser, reclasserTout } from '../categories'
import { db, nouvelId, type Categorie, type TypeCategorie } from '../db'
import { Bouton, BoutonRond, Carte, Champ, classeSaisie, Page, Panneau } from '../components/ui'
import { IcChevron, IcFermer, IcPlus } from '../components/Icones'

const TYPES: { type: TypeCategorie; titre: string; aide: string }[] = [
  { type: 'depense', titre: 'Dépenses du quotidien', aide: 'Elles apparaissent dans Dépenses, à ranger dans des enveloppes.' },
  { type: 'fixe', titre: 'Charges fixes', aide: 'Loyer, abonnements, assurances : suivies dans Budget, pas dans Dépenses.' },
  { type: 'revenu', titre: 'Entrées d’argent', aide: '' },
  { type: 'transfert', titre: 'Mis à part', aide: 'Virements entre tes comptes, épargne, investissements : ils ne comptent ni en dépense ni en entrée.' },
]

export default function Categories() {
  const categories = useLiveQuery(() => db.categories.filter((c) => !c.deleted).toArray(), [])
  const comptes = useLiveQuery(async () => {
    const m = new Map<string, number>()
    await db.operations.filter((o) => !o.deleted && !o.fusionneDans).each((o) => m.set(o.categorieId, (m.get(o.categorieId) ?? 0) + 1))
    return m
  }, [])
  const [edition, setEdition] = useState<Categorie | 'nouvelle' | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  if (!categories) return null

  return (
    <Page
      titre="Catégories"
      retour
      action={
        <BoutonRond libelle="Nouvelle catégorie" onClick={() => setEdition('nouvelle')}>
          <IcPlus taille={20} />
        </BoutonRond>
      }
    >
      <p className="m-0 text-[13px] text-doux leading-relaxed px-1">
        Chaque opération importée est classée grâce aux mots-clés de ses catégories. Ajoute un mot-clé (ex. le nom d’un magasin) pour que les prochaines soient triées automatiquement.
      </p>
      {message && <p className="m-0 text-sm text-menthe px-1" role="status">{message}</p>}
      {TYPES.map(({ type, titre, aide }) => {
        const liste = categories.filter((c) => c.type === type).sort((a, b) => a.ordre - b.ordre)
        if (!liste.length) return null
        return (
          <div key={type} className="flex flex-col gap-2">
            <h2 className="m-0 text-sm font-semibold text-doux px-1">{titre}</h2>
            {aide && <p className="m-0 -mt-1 text-xs text-doux px-1">{aide}</p>}
            <Carte className="!py-1">
              {liste.map((c, i) => (
                <button key={c.id} type="button" onClick={() => setEdition(c)} className={`w-full flex items-center gap-3 py-3 text-left ${i < liste.length - 1 ? 'border-b border-ligne' : ''}`}>
                  <span className="w-10 h-10 rounded-[14px] shrink-0 flex items-center justify-center text-[19px]" style={{ background: `${c.couleur}29` }} aria-hidden="true">
                    {emojiDe(c)}
                  </span>
                  <span className="flex-1 min-w-0 flex flex-col">
                    <span className="text-[15px] truncate">{c.nom}</span>
                    <span className="text-xs text-doux truncate">
                      {comptes?.get(c.id) ?? 0} opération{(comptes?.get(c.id) ?? 0) > 1 ? 's' : ''} · {c.motsCles.length} mot{c.motsCles.length > 1 ? 's' : ''}-clé{c.motsCles.length > 1 ? 's' : ''}
                    </span>
                  </span>
                  <IcChevron taille={18} className="text-doux" />
                </button>
              ))}
            </Carte>
          </div>
        )
      })}
      {edition && (
        <PanneauCategorie
          cat={edition === 'nouvelle' ? null : edition}
          nb={categories.length}
          onFermer={(m) => {
            setEdition(null)
            if (m) setMessage(m)
          }}
        />
      )}
    </Page>
  )
}

function PanneauCategorie({ cat, nb, onFermer }: { cat: Categorie | null; nb: number; onFermer: (message?: string) => void }) {
  const [nom, setNom] = useState(cat?.nom ?? '')
  const [type, setType] = useState<TypeCategorie>(cat?.type ?? 'depense')
  const [couleur, setCouleur] = useState(cat?.couleur ?? COULEURS[nb % COULEURS.length])
  const [emoji, setEmoji] = useState(cat?.emoji ?? '🏷️')
  const [motsCles, setMotsCles] = useState<string[]>(cat?.motsCles ?? [])
  const [nouveau, setNouveau] = useState('')
  const [confirmer, setConfirmer] = useState(false)

  const ajouterMot = () => {
    const m = nouveau.trim().toUpperCase()
    if (m && !motsCles.some((x) => normaliser(x) === normaliser(m))) setMotsCles([...motsCles, m])
    setNouveau('')
  }

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    if (!nom.trim()) return
    const motsFinaux = nouveau.trim() ? [...motsCles, nouveau.trim().toUpperCase()] : motsCles
    await db.categories.put({
      id: cat?.id ?? `cat-${nouvelId()}`,
      nom: nom.trim(),
      emoji,
      type,
      couleur,
      motsCles: motsFinaux,
      ordre: cat?.ordre ?? nb,
      updatedAt: Date.now(),
    })
    const n = await reclasserTout()
    onFermer(n ? `${n} opération${n > 1 ? 's' : ''} reclassée${n > 1 ? 's' : ''}.` : undefined)
  }

  const supprimer = async () => {
    if (!cat) return
    const ops = await db.operations.where('categorieId').equals(cat.id).toArray()
    await db.operations.bulkPut(ops.map((o) => ({ ...o, categorieId: CAT_NON_CLASSE, categorieManuelle: false, updatedAt: Date.now() })))
    await db.categories.put({ ...cat, deleted: true, updatedAt: Date.now() })
    await reclasserTout()
    onFermer(`Catégorie « ${cat.nom} » supprimée.`)
  }

  return (
    <Panneau titre={cat ? 'Modifier la catégorie' : 'Nouvelle catégorie'} ouvert onFermer={() => onFermer()}>
      <form onSubmit={enregistrer} className="flex flex-col gap-4">
        <Champ libelle="Nom">
          <input className={classeSaisie} value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Restaurants, Vacances…" required autoFocus={!cat} />
        </Champ>
        <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-fond" role="group" aria-label="Type">
          {(['depense', 'fixe', 'revenu', 'transfert'] as const).map((t) => (
            <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)} className={`h-11 rounded-xl text-[13px] font-semibold ${type === t ? 'bg-carte text-texte' : 'text-doux'}`}>
              {{ depense: 'Quotidien', fixe: 'Fixe', revenu: 'Entrée', transfert: 'À part' }[t]}
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] text-doux">Icône</span>
          <div className="flex flex-wrap gap-1.5">
            {EMOJIS.map((e) => (
              <button key={e} type="button" aria-label={`Icône ${e}`} aria-pressed={emoji === e} onClick={() => setEmoji(e)} className={`w-11 h-11 rounded-xl text-[22px] ${emoji === e ? 'bg-ligne outline outline-2 outline-menthe' : ''}`}>
                {e}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] text-doux">Couleur</span>
          <div className="flex flex-wrap gap-2">
            {COULEURS.map((c) => (
              <button key={c} type="button" aria-label={`Couleur ${c}`} aria-pressed={couleur === c} onClick={() => setCouleur(c)} className="w-11 h-11 rounded-full flex items-center justify-center" style={{ background: couleur === c ? `${c}33` : 'transparent' }}>
                <span className="w-7 h-7 rounded-full" style={{ background: c }} />
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-[13px] text-doux">Mots-clés (dans le libellé de l’opération)</span>
          {motsCles.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {motsCles.map((m) => (
                <span key={m} className="h-9 pl-3 pr-1 rounded-full bg-fond border border-ligne text-[13px] flex items-center gap-1">
                  {m}
                  <button type="button" aria-label={`Retirer ${m}`} onClick={() => setMotsCles(motsCles.filter((x) => x !== m))} className="w-8 h-8 rounded-full flex items-center justify-center text-doux">
                    <IcFermer taille={14} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="flex gap-2">
            <input
              className={classeSaisie}
              value={nouveau}
              onChange={(e) => setNouveau(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  ajouterMot()
                }
              }}
              placeholder="ex. CARREFOUR"
              aria-label="Nouveau mot-clé"
            />
            <Bouton variante="secondaire" onClick={ajouterMot}>
              Ajouter
            </Bouton>
          </div>
        </div>
        <Bouton type="submit" disabled={!nom.trim()}>
          Enregistrer
        </Bouton>
        {cat && cat.id !== CAT_NON_CLASSE &&
          (confirmer ? (
            <div className="flex flex-col gap-2 p-3 rounded-2xl bg-rouge/10">
              <p className="m-0 text-[13px] text-rouge">Ses opérations passeront en « Non classé » puis seront reclassées automatiquement si possible.</p>
              <div className="grid grid-cols-2 gap-2">
                <Bouton variante="secondaire" onClick={() => setConfirmer(false)}>
                  Annuler
                </Bouton>
                <Bouton variante="danger" onClick={supprimer}>
                  Supprimer
                </Bouton>
              </div>
            </div>
          ) : (
            <Bouton variante="danger" onClick={() => setConfirmer(true)}>
              Supprimer la catégorie
            </Bouton>
          ))}
      </form>
    </Panneau>
  )
}
