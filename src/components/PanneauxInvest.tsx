import { useRef, useState, type FormEvent } from 'react'
import { aujourdhui, db, nouvelId, type Actif, type Enveloppe, type Transaction, type TypeEnveloppe, type TypeTransaction } from '../db'
import { actifPour, coursA, enregistrerTransaction, mettreAJourCoursPartout, serieCours, supprimerTransaction, TYPES_ENVELOPPE, type Position } from '../invest'
import { Courbe } from './Courbe'
import { useLiveQuery } from 'dexie-react-hooks'
import { eurosCentimes, lireMontant } from '../format'
import { Bouton, Champ, classeSaisie, Panneau } from './ui'
import { normaliser } from '../categories'
import { NOMS_CRYPTO } from '../imports/kraken'

const nombre = (n?: number) => (n == null ? '' : String(n).replace('.', ','))

// ————— Enveloppe (création / modification) —————

export function PanneauEnveloppe({ enveloppe, nb, onFermer, onSupprimee }: { enveloppe?: Enveloppe; nb: number; onFermer: () => void; onSupprimee?: () => void }) {
  const [type, setType] = useState<TypeEnveloppe>(enveloppe?.type ?? 'PEA')
  const [nom, setNom] = useState(enveloppe?.nom ?? '')
  const [banque, setBanque] = useState(enveloppe?.banque ?? '')
  const [ouverture, setOuverture] = useState(enveloppe?.ouverture ?? '')
  const [externes, setExternes] = useState(enveloppe?.especesExternes ?? false)
  const [confirmer, setConfirmer] = useState(false)

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    await db.enveloppes.put({
      id: enveloppe?.id ?? nouvelId(),
      type,
      nom: nom.trim() || TYPES_ENVELOPPE[type].nom,
      banque: banque.trim() || undefined,
      ouverture: ouverture || undefined,
      especesExternes: externes || undefined,
      ordre: enveloppe?.ordre ?? nb,
      updatedAt: Date.now(),
    })
    onFermer()
  }

  return (
    <Panneau titre={enveloppe ? 'Modifier l’enveloppe' : 'Nouvelle enveloppe'} ouvert onFermer={onFermer}>
      <form onSubmit={enregistrer} className="flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-2">
          {(Object.keys(TYPES_ENVELOPPE) as TypeEnveloppe[]).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={type === t}
              onClick={() => {
                setType(t)
                if (!enveloppe && t === 'CTO' && /trade/i.test(banque)) setExternes(true)
              }}
              className="h-16 rounded-2xl flex flex-col items-center justify-center gap-0.5 text-[12px] font-semibold"
              style={{ background: type === t ? `${TYPES_ENVELOPPE[t].couleur}40` : '#0B1120', outline: type === t ? `2px solid ${TYPES_ENVELOPPE[t].couleur}` : 'none' }}
            >
              <span className="text-xl">{TYPES_ENVELOPPE[t].emoji}</span>
              {TYPES_ENVELOPPE[t].nom}
            </button>
          ))}
        </div>
        <Champ libelle="Nom">
          <input className={classeSaisie} value={nom} onChange={(e) => setNom(e.target.value)} placeholder={TYPES_ENVELOPPE[type].nom} />
        </Champ>
        <div className="grid grid-cols-2 gap-3">
          <Champ libelle="Banque / courtier">
            <input className={classeSaisie} value={banque} onChange={(e) => setBanque(e.target.value)} placeholder="Trade Republic" />
          </Champ>
          <Champ libelle="Ouvert le">
            <input className={classeSaisie} type="date" value={ouverture} onChange={(e) => setOuverture(e.target.value)} />
          </Champ>
        </div>
        <label className="flex items-start gap-3 text-sm p-3 rounded-2xl bg-fond">
          <input type="checkbox" checked={externes} onChange={(e) => setExternes(e.target.checked)} className="w-5 h-5 mt-0.5 accent-[#5EEAD4]" />
          <span>
            Les espèces restent sur mon compte courant
            <span className="block text-xs text-doux mt-0.5">Ex. compte-titres Trade Republic : pas de dépôt à saisir, chaque achat compte comme argent investi.</span>
          </span>
        </label>
        <Bouton type="submit">Enregistrer</Bouton>
        {enveloppe &&
          (confirmer ? (
            <div className="grid grid-cols-2 gap-2">
              <Bouton variante="secondaire" onClick={() => setConfirmer(false)}>
                Annuler
              </Bouton>
              <Bouton
                variante="danger"
                onClick={async () => {
                  await db.enveloppes.put({ ...enveloppe, deleted: true, updatedAt: Date.now() })
                  onSupprimee?.()
                }}
              >
                Supprimer
              </Bouton>
            </div>
          ) : (
            <Bouton variante="danger" onClick={() => setConfirmer(true)}>
              Supprimer l’enveloppe
            </Bouton>
          ))}
      </form>
    </Panneau>
  )
}

// ————— Opération (dépôt, achat, vente…) —————

const TYPES: { type: TypeTransaction; nom: string }[] = [
  { type: 'achat', nom: 'Achat' },
  { type: 'vente', nom: 'Vente' },
  { type: 'depot', nom: 'Dépôt' },
  { type: 'retrait', nom: 'Retrait' },
  { type: 'dividende', nom: 'Dividende' },
]

export function PanneauTransaction({
  enveloppe,
  actifs,
  transaction,
  typeInitial = 'achat',
  onFermer,
}: {
  enveloppe: Enveloppe
  actifs: Actif[]
  transaction?: Transaction
  typeInitial?: TypeTransaction
  onFermer: () => void
}) {
  const [type, setType] = useState<TypeTransaction>(transaction?.type ?? typeInitial)
  const [date, setDate] = useState(transaction?.date ?? aujourdhui())
  const [actifId, setActifId] = useState(transaction?.actifId ?? (actifs.length === 1 ? actifs[0].id : ''))
  const [nouvelActif, setNouvelActif] = useState('')
  const [isin, setIsin] = useState('')
  const [quantite, setQuantite] = useState(nombre(transaction?.quantite))
  const [cours, setCours] = useState(nombre(transaction?.cours))
  const [frais, setFrais] = useState(nombre(transaction?.frais))
  const [montant, setMontant] = useState(transaction && !['achat', 'vente'].includes(transaction.type) ? nombre(transaction.montant) : '')
  const [confirmer, setConfirmer] = useState(false)

  const champCapture = useRef<HTMLInputElement>(null)
  const [capture, setCapture] = useState<{ etat: 'lecture'; p: number } | { etat: 'ok' | 'erreur'; texte: string } | null>(null)

  /** Lit une capture d'écran d'ordre et pré-remplit le formulaire (à vérifier avant d'enregistrer). */
  const lireCapture = async (f?: File) => {
    if (champCapture.current) champCapture.current.value = ''
    if (!f) return
    setCapture({ etat: 'lecture', p: 0 })
    try {
      const { lireTexteCapture, analyserCapture } = await import('../imports/capture')
      const o = analyserCapture(await lireTexteCapture(f, (p) => setCapture({ etat: 'lecture', p })))
      const trouves: string[] = []
      if (o.type) setType(o.type)
      if (o.quantite) (setQuantite(nombre(o.quantite)), trouves.push('quantité'))
      if (o.cours) (setCours(nombre(o.cours)), trouves.push('prix'))
      if (o.frais != null) (setFrais(nombre(o.frais)), trouves.push('frais'))
      if (o.date) (setDate(o.date), trouves.push('date'))
      if (o.actif) {
        const symbole = o.actif.toUpperCase()
        const nom = NOMS_CRYPTO[symbole] ?? symbole
        const existant = actifs.find((a) => a.isin === symbole || normaliser(a.nom) === normaliser(nom) || normaliser(a.nom) === normaliser(symbole))
        if (existant) {
          setActifId(existant.id)
          setNouvelActif('')
        } else {
          setActifId('')
          setNouvelActif(nom)
          setIsin(symbole)
        }
        trouves.push(nom)
      }
      if (!o.quantite && !o.cours) throw new Error('Je n’ai pas reconnu d’ordre sur cette capture. Prends l’écran de détail de l’achat ou de la vente.')
      const ecart = o.total && o.quantite && o.cours ? Math.abs((o.type === 'vente' ? o.quantite * o.cours - (o.frais ?? 0) : o.quantite * o.cours + (o.frais ?? 0)) - o.total) : 0
      setCapture({
        etat: 'ok',
        texte: `Lu : ${trouves.join(', ')}.${ecart > 0.05 ? ` Le total calculé diffère de ${eurosCentimes(ecart)} du total de la capture (${eurosCentimes(o.total!)}) : vérifie les chiffres.` : ' Vérifie avant d’enregistrer.'}`,
      })
    } catch (e) {
      setCapture({ etat: 'erreur', texte: (e as Error).message || 'Lecture impossible.' })
    }
  }

  const ordre = type === 'achat' || type === 'vente'
  const avecActif = ordre || type === 'dividende'
  const q = lireMontant(quantite)
  const c = lireMontant(cours)
  const f = lireMontant(frais)
  const total = ordre ? (type === 'achat' ? q * c + f : q * c - f) : lireMontant(montant)
  const actifChoisi = actifId || nouvelActif.trim()
  const valide = total > 0 && (!avecActif || !!actifChoisi) && (!ordre || (q > 0 && c > 0))

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    if (!valide) return
    let id = actifId
    if (avecActif && !id) id = (await actifPour(enveloppe.id, nouvelActif, isin.trim().toUpperCase() || undefined)).id
    await enregistrerTransaction({
      id: transaction?.id ?? nouvelId(),
      enveloppeId: enveloppe.id,
      date,
      type,
      actifId: avecActif ? id : undefined,
      quantite: ordre ? q : undefined,
      cours: ordre ? c : undefined,
      frais: ordre && f ? f : undefined,
      montant: total,
      libelle: transaction?.libelle,
      cle: transaction?.cle,
    })
    onFermer()
  }

  return (
    <Panneau titre={transaction ? 'Modifier l’opération' : `Nouvelle opération · ${enveloppe.nom}`} ouvert onFermer={onFermer}>
      <form onSubmit={enregistrer} className="flex flex-col gap-4">
        {!transaction && (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={capture?.etat === 'lecture'}
              onClick={() => champCapture.current?.click()}
              className="h-12 rounded-2xl border border-dashed border-ciel/50 text-ciel font-semibold text-[15px] flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {capture?.etat === 'lecture' ? `Lecture de la capture… ${Math.round(capture.p * 100)} %` : '📷 Remplir depuis une capture d’écran'}
            </button>
            <input ref={champCapture} type="file" accept="image/*" className="hidden" onChange={(e) => lireCapture(e.target.files?.[0])} />
            {capture && capture.etat !== 'lecture' && (
              <p className={`m-0 text-[13px] leading-relaxed ${capture.etat === 'ok' ? 'text-menthe' : 'text-rouge'}`} role="status">
                {capture.texte}
              </p>
            )}
            {!capture && <p className="m-0 text-xs text-doux">L’écran de détail d’un ordre (Kraken, Trade Republic…). Lue sur ton téléphone, l’image n’est envoyée nulle part.</p>}
          </div>
        )}
        <div className="flex flex-wrap gap-1 p-1 rounded-2xl bg-fond" role="group" aria-label="Type d’opération">
          {TYPES.filter((t) => !enveloppe.especesExternes || (t.type !== 'depot' && t.type !== 'retrait')).map((t) => (
            <button key={t.type} type="button" aria-pressed={type === t.type} onClick={() => setType(t.type)} className={`flex-1 h-10 px-2 rounded-xl text-[13px] font-semibold ${type === t.type ? 'bg-carte text-texte' : 'text-doux'}`}>
              {t.nom}
            </button>
          ))}
        </div>

        {avecActif && (
          <div className="flex flex-col gap-2">
            <span className="text-[13px] text-doux">Actif</span>
            <div className="flex flex-wrap gap-2">
              {actifs.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={actifId === a.id}
                  onClick={() => {
                    setActifId(a.id)
                    setNouvelActif('')
                  }}
                  className={`h-10 px-3 rounded-full text-[13px] font-medium border ${actifId === a.id ? 'bg-ciel text-fond border-ciel' : 'border-ligne text-[#CBD5E1]'}`}
                >
                  {a.nom}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-[1fr_130px] gap-2">
              <input
                className={classeSaisie}
                value={nouvelActif}
                onChange={(e) => {
                  setNouvelActif(e.target.value)
                  if (e.target.value) setActifId('')
                }}
                placeholder={actifs.length ? 'ou nouvel actif…' : enveloppe.type === 'Crypto' ? 'Nom (ex. Bitcoin)' : 'Nom de l’actif (ex. S&P 500)'}
                aria-label="Nouvel actif"
              />
              <input className={classeSaisie} value={isin} onChange={(e) => setIsin(e.target.value)} placeholder={enveloppe.type === 'Crypto' ? 'Symbole (BTC)' : 'ISIN (option)'} aria-label="ISIN" />
            </div>
          </div>
        )}

        {ordre ? (
          <div className="grid grid-cols-3 gap-2">
            <Champ libelle="Quantité">
              <input className={classeSaisie} inputMode="decimal" value={quantite} onChange={(e) => setQuantite(e.target.value)} placeholder="1" required />
            </Champ>
            <Champ libelle="Cours (€)">
              <input className={classeSaisie} inputMode="decimal" value={cours} onChange={(e) => setCours(e.target.value)} placeholder="33,01" required />
            </Champ>
            <Champ libelle="Frais (€)">
              <input className={classeSaisie} inputMode="decimal" value={frais} onChange={(e) => setFrais(e.target.value)} placeholder="0" />
            </Champ>
          </div>
        ) : (
          <Champ libelle="Montant (€)">
            <input className={classeSaisie} inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value)} placeholder="50" required />
          </Champ>
        )}
        <Champ libelle="Date">
          <input className={classeSaisie} type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        </Champ>
        {ordre && (
          <p className="m-0 text-sm text-doux">
            Total {type === 'achat' ? 'payé' : 'reçu'} : <strong className="text-texte font-titre">{eurosCentimes(Math.max(0, total))}</strong>
          </p>
        )}
        <Bouton type="submit" disabled={!valide}>
          Enregistrer
        </Bouton>
        {transaction &&
          (confirmer ? (
            <div className="grid grid-cols-2 gap-2">
              <Bouton variante="secondaire" onClick={() => setConfirmer(false)}>
                Annuler
              </Bouton>
              <Bouton
                variante="danger"
                onClick={async () => {
                  await supprimerTransaction(transaction.id)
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

// ————— Actif : cours actuel, nom, ISIN, part visée —————

export function PanneauActif({ position, actif, onFermer }: { position?: Position; actif: Actif; onFermer: () => void }) {
  const tx = useLiveQuery(() => db.transactions.where('actifId').equals(actif.id).toArray(), [actif.id])
  const serie = tx ? serieCours(actif, tx) : []
  const [nom, setNom] = useState(actif.nom)
  const [isin, setIsin] = useState(actif.isin ?? '')
  const [cours, setCours] = useState(nombre(actif.cours ?? (position ? Math.round(position.cours * 1000) / 1000 : undefined)))
  const [cible, setCible] = useState(nombre(actif.cible))

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    const a = await db.actifs.get(actif.id)
    if (!a) return
    await db.actifs.put({ ...a, nom: nom.trim() || a.nom, isin: isin.trim().toUpperCase() || undefined, cible: cible.trim() ? lireMontant(cible) : undefined, updatedAt: Date.now() })
    const c = lireMontant(cours)
    if (c > 0 && c !== actif.cours) await mettreAJourCoursPartout({ ...a, nom: nom.trim() || a.nom, isin: isin.trim().toUpperCase() || a.isin }, c, aujourdhui())
    onFermer()
  }

  return (
    <Panneau titre={actif.nom} ouvert onFermer={onFermer}>
      <form onSubmit={enregistrer} className="flex flex-col gap-4">
        {position && (
          <div className="grid grid-cols-3 gap-2 text-center">
            {(
              [
                ['Valeur', eurosCentimes(position.valeur)],
                ['PRU', eurosCentimes(position.pru)],
                ['Plus-value', `${position.plusValue >= 0 ? '+' : '−'}${eurosCentimes(Math.abs(position.plusValue))}`],
              ] as const
            ).map(([l, v]) => (
              <div key={l} className="bg-fond rounded-2xl py-2.5 px-1">
                <div className={`font-titre font-semibold text-[14px] ${l === 'Plus-value' ? (position.plusValue >= 0 ? 'text-menthe' : 'text-rouge') : ''}`}>{v}</div>
                <div className="text-[11px] text-doux">{l}</div>
              </div>
            ))}
          </div>
        )}
        {serie.length >= 2 && (
          <div className="bg-fond rounded-2xl p-3 flex flex-col gap-1">
            <span className="text-xs text-doux">Évolution du cours (ordres et cours saisis)</span>
            <Courbe points={serie} couleur="#38BDF8" hauteur={110} libelle="Cours" forme="monotone" />
          </div>
        )}
        <Champ libelle="Cours actuel (€)" aide={actif.coursDate ? `Dernière mise à jour le ${new Date(actif.coursDate).toLocaleDateString('fr-FR')}` : 'Regarde le cours sur ton appli de courtier et recopie-le ici.'}>
          <input className={`${classeSaisie} text-xl font-titre`} inputMode="decimal" value={cours} onChange={(e) => setCours(e.target.value)} autoFocus />
        </Champ>
        <Champ libelle="Part visée dans l’enveloppe (%)" aide="Ta stratégie, ex. 70 % S&P 500 / 30 % Europe">
          <input className={classeSaisie} inputMode="decimal" value={cible} onChange={(e) => setCible(e.target.value)} placeholder="ex. 70" />
        </Champ>
        <div className="grid grid-cols-[1fr_140px] gap-2">
          <Champ libelle="Nom">
            <input className={classeSaisie} value={nom} onChange={(e) => setNom(e.target.value)} />
          </Champ>
          <Champ libelle="ISIN">
            <input className={classeSaisie} value={isin} onChange={(e) => setIsin(e.target.value)} placeholder="FR001…" />
          </Champ>
        </div>
        <Bouton type="submit">Enregistrer</Bouton>
      </form>
    </Panneau>
  )
}

// ————— Mise à jour de tous les cours d'un coup —————

export function PanneauCours({ actifs, transactions, onFermer }: { actifs: Actif[]; transactions: Transaction[]; onFermer: () => void }) {
  // Un même titre détenu dans plusieurs enveloppes (même ISIN) n'apparaît qu'une fois
  const lignes = (() => {
    const vus = new Map<string, Actif>()
    for (const a of actifs) {
      if (a.deleted) continue
      const q = transactions.filter((t) => t.actifId === a.id && !t.deleted).reduce((s, t) => s + (t.type === 'achat' ? (t.quantite ?? 0) : t.type === 'vente' ? -(t.quantite ?? 0) : 0), 0)
      if (q < 1e-9) continue
      const cle = a.isin ?? a.nom.toUpperCase()
      if (!vus.has(cle)) vus.set(cle, a)
    }
    return [...vus.values()].sort((x, y) => x.nom.localeCompare(y.nom))
  })()
  const [valeurs, setValeurs] = useState<Record<string, string>>(() =>
    Object.fromEntries(lignes.map((a) => [a.id, nombre(coursA(a, transactions)?.cours != null ? Math.round(coursA(a, transactions)!.cours * 1000) / 1000 : undefined)])),
  )
  const [enCours, setEnCours] = useState(false)

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    setEnCours(true)
    const jour = aujourdhui()
    for (const a of lignes) {
      const c = lireMontant(valeurs[a.id] ?? '')
      const avant = coursA(a, transactions)
      if (c > 0 && (!avant || Math.abs(avant.cours - c) > 1e-9 || avant.date !== jour || !avant.saisi)) await mettreAJourCoursPartout(a, c, jour)
    }
    onFermer()
  }

  return (
    <Panneau titre="Mettre à jour les cours" ouvert onFermer={onFermer}>
      <form onSubmit={enregistrer} className="flex flex-col gap-3">
        <p className="m-0 text-[13px] text-doux leading-relaxed">
          Recopie le cours affiché dans ton appli de courtier. Chaque mise à jour ajoute un point aux courbes : une fois par semaine suffit pour bien suivre l’évolution.
        </p>
        {lignes.length === 0 ? (
          <p className="m-0 text-sm text-doux">Aucune position pour l’instant.</p>
        ) : (
          lignes.map((a) => {
            const avant = coursA(a, transactions)
            return (
              <label key={a.id} className="flex items-center gap-3">
                <span className="flex-1 min-w-0 flex flex-col">
                  <span className="text-[14px] truncate">{a.nom}</span>
                  <span className="text-[11px] text-doux">{avant ? `${avant.saisi ? 'Saisi' : 'Dernier ordre'} le ${new Date(avant.date).toLocaleDateString('fr-FR')}` : ''}</span>
                </span>
                <input
                  className={`${classeSaisie} !w-[120px] text-right font-titre`}
                  inputMode="decimal"
                  value={valeurs[a.id] ?? ''}
                  onChange={(e) => setValeurs({ ...valeurs, [a.id]: e.target.value })}
                  aria-label={`Cours de ${a.nom}`}
                />
              </label>
            )
          })
        )}
        <Bouton type="submit" disabled={enCours || lignes.length === 0}>
          Enregistrer les cours
        </Bouton>
      </form>
    </Panneau>
  )
}
