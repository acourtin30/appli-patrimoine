import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { aujourdhui, db, nouvelId, type Objectif, type Simulation, type TypeEnveloppe } from '../db'
import { bilanEnveloppe } from '../invest'
import { suivre } from '../budget'
import { estEpargne } from '../epargne'
import { euros, lireMontant } from '../format'
import { principalDefini, TAUX_DEFAUT } from '../objectifs'
import { useMasque } from './Montant'
import { Bouton, Champ, classeSaisie, Panneau } from './ui'

export const ORANGE = '#FB923C'
export const FOND_ORANGE = '#2B1D14'
export const ORANGE_DOUX = '#E2C1A6'

/** Carte au fond en dégradé de la couleur du domaine, avec un contour fin de la même couleur. */
export function CarteSim({ couleur = ORANGE, className = '', children }: { couleur?: string; className?: string; children: ReactNode }) {
  return (
    <section className={`rounded-[26px] p-4 border flex flex-col gap-3 ${className}`} style={{ background: `linear-gradient(150deg, ${couleur}24, #131B2E 68%)`, borderColor: `${couleur}40` }}>
      {children}
    </section>
  )
}

const nombre = (n: number, max = 2) => n.toLocaleString('fr-FR', { maximumFractionDigits: max })

/** Curseur avec sa valeur ; toucher la valeur permet de la taper au clavier. */
export function Curseur({
  libelle,
  valeur,
  min,
  max,
  pas,
  unite,
  montant,
  onChange,
  couleur = ORANGE,
  aide,
}: {
  libelle: string
  valeur: number
  min: number
  max: number
  pas: number
  unite: string
  /** La valeur est un montant (masquée quand les montants le sont) */
  montant?: boolean
  onChange: (v: number) => void
  couleur?: string
  aide?: string
}) {
  const { masque } = useMasque()
  const [saisie, setSaisie] = useState<string | null>(null)
  const borne = Math.max(max, valeur)
  const affiche = montant && masque ? `•• ${unite}` : `${nombre(valeur)} ${unite}`
  const valider = () => {
    if (saisie !== null) {
      const v = lireMontant(saisie)
      onChange(Math.max(min, Number.isFinite(v) ? v : min))
    }
    setSaisie(null)
  }
  return (
    <div className="flex flex-col gap-1 min-w-0">
      <div className="flex items-center justify-between gap-2 min-h-9">
        <span className="text-[14px] text-doux">{libelle}</span>
        {saisie === null ? (
          <button type="button" onClick={() => setSaisie(String(valeur).replace('.', ','))} className="font-titre font-bold text-[18px] px-2 -mr-2 h-9 rounded-xl active:bg-white/10" aria-label={`${libelle} : ${affiche}, toucher pour saisir`}>
            {affiche}
          </button>
        ) : (
          <input
            autoFocus
            inputMode="decimal"
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            onBlur={valider}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            className="w-32 h-9 px-3 rounded-xl bg-fond border text-right font-titre font-bold text-[16px] outline-none"
            style={{ borderColor: couleur }}
            aria-label={libelle}
          />
        )}
      </div>
      <input type="range" min={min} max={borne} step={pas} value={valeur} onChange={(e) => onChange(Number(e.target.value))} className="w-full h-7" style={{ accentColor: couleur }} aria-label={libelle} />
      {aide && <span className="text-xs text-doux">{aide}</span>}
    </div>
  )
}

/** Petite case de résultat dans une carte. */
export function Case({ libelle, children, couleur, sous }: { libelle: string; children: ReactNode; couleur?: string; sous?: ReactNode }) {
  return (
    <div className="rounded-2xl bg-black/25 p-3 flex flex-col gap-0.5 min-w-0">
      <span className="text-[12px]" style={{ color: couleur ?? '#94A3B8' }}>
        {libelle}
      </span>
      <span className="font-titre font-bold text-[18px] truncate" style={couleur ? { color: couleur } : undefined}>
        {children}
      </span>
      {sous && <span className="text-[11px] text-doux">{sous}</span>}
    </div>
  )
}

// ————— Chiffres de l'utilisateur (seulement quand il touche « Partir de mes chiffres ») —————

export interface MesChiffres {
  parType: Partial<Record<TypeEnveloppe, number>>
  livrets: number
  total: number
  epargneMensuelle: number
}

export async function lireMesChiffres(): Promise<MesChiffres> {
  const enveloppes = (await db.enveloppes.toArray()).filter((e) => !e.deleted)
  const actifs = await db.actifs.toArray()
  const tx = await db.transactions.toArray()
  const parType: MesChiffres['parType'] = {}
  for (const e of enveloppes) parType[e.type] = (parType[e.type] ?? 0) + bilanEnveloppe(e, actifs, tx).valeur
  const livrets = (await db.comptes.toArray()).filter(estEpargne).reduce((a, c) => a + c.solde, 0)
  const principal = (await db.objectifs.toArray()).find((o) => o.type === 'principal' && !o.deleted)
  let epargneMensuelle = principal?.epargneMensuelle ?? 0
  if (principal?.epargneMensuelle == null) {
    const lignes = await db.budget.filter((l) => !l.deleted).toArray()
    if (lignes.length) {
      const ops = await db.operations.filter((o) => !o.deleted && !o.fusionneDans).toArray()
      epargneMensuelle = suivre(lignes, ops, await db.categories.toArray(), aujourdhui().slice(0, 7)).totaux.investissements
    }
  }
  const total = livrets + Object.values(parType).reduce((a, b) => a + (b ?? 0), 0)
  return { parType, livrets, total, epargneMensuelle }
}

// ————— Scénarios enregistrés —————

/** Paramètres du simulateur, chargés depuis un scénario enregistré quand l'adresse en contient un. */
export function useScenario<P extends Record<string, number | string | boolean>>(type: Simulation['type'], defaut: P) {
  const { id } = useParams()
  const navigate = useNavigate()
  const scenario = useLiveQuery(async () => (id ? ((await db.simulations.get(id)) ?? null) : null), [id])
  const [params, setParams] = useState<P>(defaut)
  const [chargeId, setChargeId] = useState<string | null>(null)

  useEffect(() => {
    if (scenario && scenario.id !== chargeId && !scenario.deleted) {
      setParams({ ...defaut, ...(scenario.params as Partial<P>) })
      setChargeId(scenario.id)
    }
  }, [scenario, chargeId, defaut])

  const actif = scenario && !scenario.deleted ? scenario : null
  const modifie = !!actif && JSON.stringify({ ...defaut, ...actif.params }) !== JSON.stringify(params)
  const base = type === 'pea' ? '/simulations/pea' : '/simulations/avancee'

  const enregistrer = async (nom: string, nouveau: boolean) => {
    const sid = nouveau || !actif ? nouvelId() : actif.id
    await db.simulations.put({ id: sid, nom: nom.trim() || 'Mon scénario', type, params, updatedAt: Date.now() })
    setChargeId(sid)
    if (sid !== id) navigate(`${base}/${sid}`, { replace: true })
  }
  const supprimer = async () => {
    if (!actif) return
    await db.simulations.put({ ...actif, deleted: true, updatedAt: Date.now() })
    navigate('/simulations', { replace: true })
  }
  return { params, setParams, scenario: actif, introuvable: !!id && scenario === null, modifie, enregistrer, supprimer }
}

export function PanneauScenario({
  scenario,
  nomPropose,
  onEnregistrer,
  onSupprimer,
  onFermer,
}: {
  scenario: Simulation | null
  nomPropose: string
  onEnregistrer: (nom: string, nouveau: boolean) => Promise<void>
  onSupprimer: () => Promise<void>
  onFermer: () => void
}) {
  const [nom, setNom] = useState(scenario?.nom ?? nomPropose)
  const [confirmer, setConfirmer] = useState(false)
  const fait = async (nouveau: boolean) => {
    await onEnregistrer(nom, nouveau)
    onFermer()
  }
  return (
    <Panneau titre={scenario ? 'Scénario' : 'Enregistrer le scénario'} ouvert onFermer={onFermer}>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          fait(false)
        }}
      >
        <Champ libelle="Nom du scénario">
          <input className={classeSaisie} value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex. Scénario prudent" maxLength={60} autoFocus />
        </Champ>
        <Bouton type="submit">{scenario ? 'Enregistrer les changements' : 'Enregistrer'}</Bouton>
        {scenario && (
          <>
            <Bouton variante="secondaire" onClick={() => fait(true)}>
              Enregistrer comme nouveau scénario
            </Bouton>
            <Bouton variante="danger" onClick={() => (confirmer ? onSupprimer() : setConfirmer(true))}>
              {confirmer ? 'Confirmer la suppression' : 'Supprimer ce scénario'}
            </Bouton>
          </>
        )}
      </form>
    </Panneau>
  )
}

/** Boutons sous les réglages : partir de ses chiffres, enregistrer. */
export function ActionsScenario({ onMesChiffres, onEnregistrer, scenario, modifie }: { onMesChiffres: () => void; onEnregistrer: () => void; scenario: Simulation | null; modifie: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" onClick={onMesChiffres} className="h-11 rounded-2xl text-[14px] font-semibold bg-black/25 active:opacity-80">
        Partir de mes chiffres
      </button>
      <button type="button" onClick={onEnregistrer} className="h-11 rounded-2xl text-[14px] font-semibold text-fond active:opacity-80" style={{ background: ORANGE }}>
        {scenario ? (modifie ? 'Enregistrer •' : 'Scénario') : 'Enregistrer'}
      </button>
    </div>
  )
}

/** Bandeau d'information temporaire (chiffres repris, rien trouvé…). */
export function Info({ texte, onFermer }: { texte: string; onFermer: () => void }) {
  return (
    <div className="rounded-2xl px-3.5 py-2.5 text-[13px] flex items-start gap-2" style={{ background: `${ORANGE}1F`, color: ORANGE_DOUX }}>
      <span className="flex-1">{texte}</span>
      <button type="button" onClick={onFermer} aria-label="Fermer" className="text-doux -my-1 px-1">
        ✕
      </button>
    </div>
  )
}

// ————— Lien avec l'objectif principal —————

export function BoutonObjectif({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="h-12 rounded-2xl text-[14px] font-semibold border flex items-center justify-center gap-2 active:opacity-80" style={{ borderColor: '#A78BFA66', color: '#C4B8E8', background: '#A78BFA14' }}>
      🎯 Utiliser pour mon objectif
    </button>
  )
}

export function PanneauObjectif({ taux, epargne, onFermer }: { taux: number; epargne: number; onFermer: () => void }) {
  const { masque } = useMasque()
  const principal = useLiveQuery(async () => (await db.objectifs.toArray()).find((o) => o.type === 'principal' && !o.deleted) ?? null, [])
  const [fait, setFait] = useState(false)
  if (principal === undefined) return null
  const tauxArrondi = Math.round(taux * 10) / 10
  const epargneArrondie = Math.round(epargne)
  const m = (v: number) => (masque ? '•• €' : euros(v))
  const ligne = (libelle: string, avant: string, apres: string) => (
    <div className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2 text-[14px]">
      <span className="text-doux">{libelle}</span>
      <span className="text-doux line-through decoration-white/30">{avant}</span>
      <span className="text-doux">→</span>
      <strong className="font-titre">{apres}</strong>
    </div>
  )
  const appliquer = async (o: Objectif) => {
    await db.objectifs.put({ ...o, taux: tauxArrondi, epargneMensuelle: epargneArrondie, updatedAt: Date.now() })
    setFait(true)
  }
  return (
    <Panneau titre="Utiliser pour mon objectif" ouvert onFermer={onFermer}>
      {!principal || !principalDefini(principal) ? (
        <div className="flex flex-col gap-4">
          <p className="m-0 text-[14px] text-doux leading-relaxed">Définis d’abord ton objectif principal : ce simulateur pourra ensuite lui donner son rendement et ton épargne mensuelle.</p>
          <Link to="/objectifs" className="h-12 rounded-2xl font-semibold text-[15px] flex items-center justify-center bg-violet text-fond no-underline">
            Définir mon objectif
          </Link>
        </div>
      ) : fait ? (
        <div className="flex flex-col gap-4">
          <p className="m-0 text-[15px]">✅ « {principal.nom} » utilise maintenant ces chiffres.</p>
          <Link to="/objectifs" className="h-12 rounded-2xl font-semibold text-[15px] flex items-center justify-center bg-violet text-fond no-underline">
            Voir mon objectif
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <p className="m-0 text-[14px] text-doux leading-relaxed">« {principal.nom} » sera recalculé avec le rendement (après frais) et le versement mensuel de cette simulation.</p>
          <div className="rounded-2xl bg-fond p-3.5 flex flex-col gap-2.5">
            {ligne('Rendement', `${nombre(principal.taux ?? TAUX_DEFAUT, 1)} %`, `${nombre(tauxArrondi, 1)} %`)}
            {ligne('Épargne / mois', principal.epargneMensuelle != null ? m(principal.epargneMensuelle) : 'budget', m(epargneArrondie))}
          </div>
          {principal.epargneMensuelle == null && <p className="m-0 text-xs text-doux">Ton objectif suivait l’épargne prévue au budget : il utilisera ce montant fixe à la place (modifiable dans Objectifs).</p>}
          <Bouton onClick={() => appliquer(principal)}>Mettre à jour mon objectif</Bouton>
        </div>
      )}
    </Panneau>
  )
}
