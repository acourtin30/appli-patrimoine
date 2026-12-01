import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CAT_NON_CLASSE, emojiDe, libelleLisible, motCleSuggere, reclasserTout } from '../categories'
import { useAjoutRapide } from '../components/AjoutRapide'
import { aujourdhui, db, nouvelId, type Categorie, type Operation } from '../db'
import { apprendreMotCle, enregistrerOperation, NOMS_SOURCES, supprimerOperation } from '../imports/importer'
import { eurosCentimes, lireMontant } from '../format'
import { Montant, useMasque } from '../components/Montant'
import { PanneauImport } from '../components/PanneauImport'
import { Bouton, BoutonRond, Carte, Champ, classeSaisie, Jauge, Page, Panneau } from '../components/ui'
import { IcChevron, IcFermer, IcImporter, IcPlus, IcRetour } from '../components/Icones'

const moisDe = (date: string) => date.slice(0, 7)
const libelleMois = (m: string) => {
  const s = new Date(`${m}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}
const decalerMois = (m: string, n: number) => {
  const d = new Date(`${m}-01T12:00:00`)
  d.setMonth(d.getMonth() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const libelleJour = (date: string) => {
  const s = new Date(`${date}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export default function Depenses() {
  const [params, setParams] = useSearchParams()
  const [mois, setMois] = useState(() => moisDe(aujourdhui()))
  const [filtre, setFiltre] = useState<string | null>(null)
  const [edition, setEdition] = useState<Operation | null>(null)
  const { ouvrir: ouvrirAjout } = useAjoutRapide()
  const importOuvert = params.get('importer') === '1'
  const ouvrirImport = (o: boolean) => setParams(o ? { importer: '1' } : {}, { replace: true })

  const categories = useLiveQuery(() => db.categories.filter((c) => !c.deleted).toArray(), [])
  const operations = useLiveQuery(() => db.operations.filter((o) => !o.deleted && !o.fusionneDans).toArray(), [])

  // Tant que l'utilisateur n'a pas changé de mois lui-même, on se place sur le dernier mois qui contient des opérations.
  const moisChoisi = useRef(false)
  useEffect(() => {
    if (moisChoisi.current || !operations) return
    if (operations.length && !operations.some((o) => moisDe(o.date) === mois)) {
      setMois(operations.reduce((m, o) => (moisDe(o.date) > m ? moisDe(o.date) : m), '0000-00'))
    }
  }, [operations, mois])

  const parId = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories])

  const duMois = useMemo(() => (operations ?? []).filter((o) => moisDe(o.date) === mois), [operations, mois])
  const typeDe = (o: Operation) => parId.get(o.categorieId)?.type ?? (o.montant < 0 ? 'depense' : 'revenu')

  const bilan = useMemo(() => {
    let depenses = 0
    let revenus = 0
    const parCat = new Map<string, number>()
    for (const o of duMois) {
      const t = typeDe(o)
      if (t === 'transfert') continue
      if (t === 'revenu') revenus += o.montant
      else {
        depenses -= o.montant
        parCat.set(o.categorieId, (parCat.get(o.categorieId) ?? 0) - o.montant)
      }
    }
    const lignes = [...parCat.entries()].filter(([, v]) => Math.abs(v) > 0.004).sort((a, b) => b[1] - a[1])
    return { depenses, revenus, lignes }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [duMois, parId])

  const liste = useMemo(() => {
    const ops = duMois.filter((o) => !filtre || o.categorieId === filtre).sort((a, b) => b.date.localeCompare(a.date) || a.montant - b.montant)
    const groupes: { date: string; ops: Operation[] }[] = []
    for (const o of ops) {
      const g = groupes[groupes.length - 1]
      if (g?.date === o.date) g.ops.push(o)
      else groupes.push({ date: o.date, ops: [o] })
    }
    return groupes
  }, [duMois, filtre])

  if (!categories || !operations) return null
  const rien = operations.length === 0

  return (
    <Page
      titre="Dépenses"
      retour
      action={
        <div className="flex gap-2">
          <BoutonRond libelle="Importer un relevé" onClick={() => ouvrirImport(true)}>
            <IcImporter taille={20} />
          </BoutonRond>
          <BoutonRond libelle="Ajouter une opération" onClick={ouvrirAjout}>
            <IcPlus taille={20} />
          </BoutonRond>
        </div>
      }
    >
      {rien ? (
        <Carte className="flex flex-col gap-3 p-5">
          <p className="m-0 font-titre font-bold text-lg">Commence par importer</p>
          <p className="m-0 text-[14px] text-doux leading-relaxed">
            Ajoute une dépense avec le bouton + en bas, ou importe ton export Dime et tes relevés PDF Banque Postale et Trade Republic. Chaque dépense est classée automatiquement : tu peux ensuite la changer de catégorie, en ajouter ou en supprimer.
          </p>
          <Bouton onClick={() => ouvrirImport(true)}>
            <IcImporter taille={18} /> Importer un fichier
          </Bouton>
        </Carte>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <button type="button" aria-label="Mois précédent" onClick={() => {
                moisChoisi.current = true
                setMois(decalerMois(mois, -1))
              }} className="w-11 h-11 rounded-full flex items-center justify-center text-doux active:bg-carte">
              <IcRetour />
            </button>
            <span className="font-titre font-semibold text-lg">{libelleMois(mois)}</span>
            <button type="button" aria-label="Mois suivant" onClick={() => {
                moisChoisi.current = true
                setMois(decalerMois(mois, 1))
              }} className="w-11 h-11 rounded-full flex items-center justify-center text-doux active:bg-carte">
              <IcChevron />
            </button>
          </div>

          <section className="rounded-[28px] p-5 flex flex-col gap-1" style={{ background: '#2A2214' }}>
            <span className="text-xs tracking-[0.06em] uppercase text-[#D6C59E]">Dépensé</span>
            <span className="font-titre font-bold text-[36px] leading-tight">
              <Montant valeur={bilan.depenses} />
            </span>
            <span className="text-[13px] text-[#D6C59E]">
              Entrées <Montant valeur={bilan.revenus} /> · Reste <Montant valeur={bilan.revenus - bilan.depenses} signe />
            </span>
          </section>

          {bilan.lignes.length > 0 && (
            <Carte className="flex flex-col gap-1">
              <h2 className="m-0 text-sm font-semibold text-doux mb-1">Par catégorie</h2>
              {bilan.lignes.map(([id, v]) => {
                const c = parId.get(id)
                const actif = filtre === id
                return (
                  <button key={id} type="button" aria-pressed={actif} onClick={() => setFiltre(actif ? null : id)} className={`flex flex-col gap-1.5 py-2 px-2 -mx-2 rounded-xl text-left ${actif ? 'bg-ligne' : ''}`}>
                    <span className="flex items-center gap-2.5 w-full text-[14px]">
                      <span className="w-6 text-center shrink-0" aria-hidden="true">{emojiDe(c)}</span>
                      <span className="flex-1 truncate">{c?.nom ?? 'Catégorie supprimée'}</span>
                      <span className="text-xs text-doux">{Math.round((v / (bilan.depenses || 1)) * 100)} %</span>
                      <span className="font-titre font-semibold w-24 text-right">
                        <Montant valeur={v} />
                      </span>
                    </span>
                    <Jauge valeur={v / (bilan.lignes[0][1] || 1)} couleur={c?.couleur ?? '#64748B'} />
                  </button>
                )
              })}
            </Carte>
          )}

          {filtre && (
            <button type="button" onClick={() => setFiltre(null)} className="self-start h-9 px-3.5 rounded-full bg-ligne text-[13px] flex items-center gap-1.5">
              {parId.get(filtre)?.nom} <IcFermer taille={14} />
            </button>
          )}

          {liste.length === 0 ? (
            <p className="m-0 text-sm text-doux px-1">Aucune opération ce mois-ci.</p>
          ) : (
            liste.map((g) => (
              <div key={g.date} className="flex flex-col gap-1.5">
                <h3 className="m-0 text-xs font-semibold text-doux px-1">{libelleJour(g.date)}</h3>
                <Carte className="!py-1">
                  {g.ops.map((o, i) => (
                    <LigneOperation key={o.id} op={o} cat={parId.get(o.categorieId)} derniere={i === g.ops.length - 1} onClick={() => setEdition(o)} />
                  ))}
                </Carte>
              </div>
            ))
          )}
        </>
      )}

      <Link to="/categories" className="bg-carte rounded-3xl px-4 py-3.5 flex items-center gap-3 no-underline text-texte active:opacity-80">
        <span className="flex-1 text-sm font-semibold">Gérer les catégories et le classement</span>
        <IcChevron taille={18} className="text-doux" />
      </Link>

      <PanneauImport ouvert={importOuvert} onFermer={() => ouvrirImport(false)} />
      {edition && <PanneauOperation op={edition} categories={categories} onFermer={() => setEdition(null)} />}
    </Page>
  )
}

function LigneOperation({ op, cat, derniere, onClick }: { op: Operation; cat?: Categorie; derniere: boolean; onClick: () => void }) {
  const { masque } = useMasque()
  const transfert = cat?.type === 'transfert'
  return (
    <button type="button" onClick={onClick} className={`w-full flex items-center gap-3 py-3 text-left ${derniere ? '' : 'border-b border-ligne'}`}>
      <span className="w-10 h-10 rounded-[14px] shrink-0 flex items-center justify-center text-[19px]" style={{ background: `${cat?.couleur ?? '#64748B'}29`, color: cat?.couleur ?? '#94A3B8' }} aria-hidden="true">
        {emojiDe(cat)}
      </span>
      <span className="flex-1 min-w-0 flex flex-col">
        <span className="text-[14px] truncate">{libelleLisible(op.libelle)}</span>
        <span className="text-xs text-doux truncate">
          {cat?.nom ?? 'Non classé'} · {op.source === 'manuel' ? 'Saisie' : op.compte}
          {op.note && op.source !== 'dime' ? ` · ${op.note}` : ''}
        </span>
      </span>
      <span className={`font-titre font-semibold text-[14px] whitespace-nowrap ${transfert ? 'text-doux' : op.montant > 0 ? 'text-menthe' : ''}`}>
        {masque ? '•••• €' : `${op.montant > 0 ? '+' : '−'}${eurosCentimes(Math.abs(op.montant))}`}
      </span>
    </button>
  )
}

function PanneauOperation({ op, categories, onFermer }: { op: Operation | null; categories: Categorie[]; onFermer: () => void }) {
  const [libelle, setLibelle] = useState(op ? libelleLisible(op.libelle) : '')
  const [montant, setMontant] = useState(op ? String(Math.abs(op.montant)).replace('.', ',') : '')
  const [entree, setEntree] = useState(op ? op.montant > 0 : false)
  const [date, setDate] = useState(op?.date ?? aujourdhui())
  const [categorieId, setCategorieId] = useState(op?.categorieId ?? CAT_NON_CLASSE)
  const [note, setNote] = useState(op?.source === 'dime' ? '' : (op?.note ?? ''))
  const [apprendre, setApprendre] = useState(false)
  const [motCle, setMotCle] = useState(op ? motCleSuggere(op.libelle) : '')
  const [confirmer, setConfirmer] = useState(false)

  const importee = op && op.source !== 'manuel' && op.source !== 'dime'
  const categorieChangee = op && categorieId !== op.categorieId
  const triees = [...categories].sort((a, b) => ({ depense: 0, revenu: 1, transfert: 2 })[a.type] - ({ depense: 0, revenu: 1, transfert: 2 })[b.type] || a.ordre - b.ordre)
  const valide = libelle.trim() !== '' && lireMontant(montant) > 0

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    if (!valide) return
    const valeur = Math.abs(lireMontant(montant)) * (entree ? 1 : -1)
    await enregistrerOperation({
      id: op?.id ?? nouvelId(),
      // Un libellé importé reste intact (il sert au classement) sauf si l'utilisateur l'a réécrit.
      libelle: op && libelle === libelleLisible(op.libelle) ? op.libelle : libelle.trim(),
      montant: valeur,
      date,
      compte: op?.compte ?? 'Saisie',
      categorieId,
      categorieManuelle: op ? op.categorieManuelle || categorieChangee || undefined : true,
      note: note.trim() || (op?.source === 'dime' ? op.note : undefined),
    })
    if (apprendre && categorieChangee && motCle.trim()) {
      await apprendreMotCle(categorieId, motCle)
      await reclasserTout()
    }
    onFermer()
  }

  return (
    <Panneau titre={op ? 'Opération' : 'Nouvelle opération'} ouvert onFermer={onFermer}>
      <form onSubmit={enregistrer} className="flex flex-col gap-4">
        {op && (
          <p className="m-0 text-xs text-doux">
            {NOMS_SOURCES[op.source]}
            {op.source !== 'manuel' && op.libelle !== libelleLisible(op.libelle) ? ` · « ${op.libelle} »` : ''}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-fond" role="group" aria-label="Sens">
          {[false, true].map((v) => (
            <button key={String(v)} type="button" aria-pressed={entree === v} onClick={() => setEntree(v)} className={`h-11 rounded-xl text-sm font-semibold ${entree === v ? 'bg-carte text-texte' : 'text-doux'}`}>
              {v ? 'Entrée d’argent' : 'Dépense'}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <Champ libelle="Montant (€)">
            <input className={classeSaisie} inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value)} placeholder="0,00" required autoFocus={!op} />
          </Champ>
          <Champ libelle="Date">
            <input className={`${classeSaisie} w-[150px]`} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Champ>
        </div>
        <Champ libelle="Libellé">
          <input className={classeSaisie} value={libelle} onChange={(e) => setLibelle(e.target.value)} placeholder="Courses, essence…" required />
        </Champ>

        <div className="flex flex-col gap-2">
          <span className="text-[13px] text-doux">Catégorie</span>
          <div className="flex flex-wrap gap-2">
            {triees.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={categorieId === c.id}
                onClick={() => setCategorieId(c.id)}
                className="h-9 px-3 rounded-full text-[13px] font-medium border"
                style={categorieId === c.id ? { background: c.couleur, color: '#0B1120', borderColor: c.couleur } : { borderColor: '#1E293B', color: '#CBD5E1' }}
              >
                {c.emoji ? `${c.emoji} ` : ''}
                {c.nom}
              </button>
            ))}
          </div>
        </div>

        {importee && categorieChangee && (
          <div className="flex flex-col gap-2 p-3 rounded-2xl bg-fond">
            <label className="flex items-center gap-3 text-sm">
              <input type="checkbox" checked={apprendre} onChange={(e) => setApprendre(e.target.checked)} className="w-5 h-5 accent-[#5EEAD4]" />
              Toujours classer ainsi les opérations contenant :
            </label>
            {apprendre && <input className={classeSaisie} value={motCle} onChange={(e) => setMotCle(e.target.value)} aria-label="Mot-clé" />}
          </div>
        )}

        <Champ libelle="Note (facultatif)">
          <input className={classeSaisie} value={note} onChange={(e) => setNote(e.target.value)} placeholder={op?.source === 'dime' || op?.note ? op?.note : 'Avec qui, pourquoi…'} />
        </Champ>

        <Bouton type="submit" disabled={!valide}>
          Enregistrer
        </Bouton>
        {op &&
          (confirmer ? (
            <div className="grid grid-cols-2 gap-2">
              <Bouton variante="secondaire" onClick={() => setConfirmer(false)}>
                Annuler
              </Bouton>
              <Bouton
                variante="danger"
                onClick={async () => {
                  await supprimerOperation(op.id)
                  onFermer()
                }}
              >
                Supprimer
              </Bouton>
            </div>
          ) : (
            <Bouton variante="danger" onClick={() => setConfirmer(true)}>
              Supprimer l’opération
            </Bouton>
          ))}
      </form>
    </Panneau>
  )
}
