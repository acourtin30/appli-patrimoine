import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState, type FormEvent } from 'react'
import { Area, AreaChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { aujourdhui, db, nouvelId, type Objectif, type SourceObjectif } from '../db'
import { bilanEnveloppe, TYPES_ENVELOPPE } from '../invest'
import { suivre } from '../budget'
import { couleursComptes, emojiCompte, estEpargne } from '../epargne'
import { dateLongue, euros, lireMontant } from '../format'
import { Montant, useMasque } from '../components/Montant'
import { ChoixEmoji } from '../components/ChoixEmoji'
import { Note } from '../components/Note'
import { Bouton, BoutonRond, Champ, classeSaisie, Jauge, Page, Panneau } from '../components/ui'
import { IcPlus } from '../components/Icones'
import { anneeVisee, partsEnTrop, principalDefini, projeter, RETRAIT_DEFAUT, suivreObjectifs, TAUX_DEFAUT, type Etat, type Soldes, type Suivi } from '../objectifs'
import { TuilesChoix } from '../components/TuilesChoix'

const VIOLET = '#A78BFA'
const PALETTE_OBJECTIFS = ['#A78BFA', '#5EEAD4', '#FB923C', '#38BDF8', '#F472B6', '#A3E635', '#FBBF24', '#FCA5A5']
const EMOJIS_OBJECTIFS = ['🏝️', '🛟', '🏠', '🩺', '🚗', '✈️', '🎓', '💍', '👶', '🐶', '🏋️', '💻', '🛋️', '🎁', '🏖️', '⛵', '🏔️', '🎸', '📈', '🪙', '💰', '⭐']

const ETATS: Record<Etat, { libelle: string; couleur: string; pastille: string }> = {
  atteint: { libelle: 'Atteint', couleur: '#4ADE80', pastille: '✅' },
  ok: { libelle: 'Dans les temps', couleur: '#4ADE80', pastille: '🟢' },
  juste: { libelle: 'Juste', couleur: '#FBBF24', pastille: '🟠' },
  retard: { libelle: 'En retard', couleur: '#F87171', pastille: '🔴' },
  depasse: { libelle: 'Date passée', couleur: '#F87171', pastille: '🔴' },
}

const EXEMPLE_PLAN = '# Cette année\n[ ] Constituer mon épargne de précaution\n[ ] Investir chaque mois\n# Ensuite\n- Préparer un grand projet'
const EXEMPLE_NOTE = '- Budget, conditions, étapes…\n[ ] Première étape'

/** Genres d'objectif principal */
type Genre = 'rente' | 'patrimoine' | 'projet'
const GENRES: { cle: Genre; emoji: string; nom: string; couleur: string }[] = [
  { cle: 'rente', emoji: '🏝️', nom: 'Vivre de mes placements', couleur: '#A78BFA' },
  { cle: 'patrimoine', emoji: '💰', nom: 'Patrimoine à atteindre', couleur: '#5EEAD4' },
  { cle: 'projet', emoji: '🎯', nom: 'Grand projet', couleur: '#FB923C' },
]
const NOMS_GENRES: Record<Genre, string> = { rente: 'Liberté financière', patrimoine: 'Patrimoine cible', projet: '' }
const genreDe = (o?: Objectif): Genre => ((o?.mode ?? 'rente') === 'rente' ? 'rente' : o?.nom === NOMS_GENRES.patrimoine ? 'patrimoine' : 'projet')

/** Modèles d'étapes */
const MODELES = [
  { cle: 'precaution', emoji: '🛟', nom: 'Précaution', couleur: '#5EEAD4', titre: 'Épargne de précaution' },
  { cle: 'immo', emoji: '🏠', nom: 'Immobilier', couleur: '#38BDF8', titre: 'Apport immobilier' },
  { cle: 'vehicule', emoji: '🚗', nom: 'Véhicule', couleur: '#FB923C', titre: 'Véhicule' },
  { cle: 'voyage', emoji: '✈️', nom: 'Voyage', couleur: '#F472B6', titre: 'Voyage' },
  { cle: 'etudes', emoji: '🎓', nom: 'Études', couleur: '#A3E635', titre: 'Études' },
  { cle: 'mariage', emoji: '💍', nom: 'Mariage', couleur: '#FCA5A5', titre: 'Mariage' },
  { cle: 'famille', emoji: '👶', nom: 'Famille', couleur: '#FBBF24', titre: 'Famille' },
  { cle: 'projet', emoji: '💼', nom: 'Entreprise', couleur: '#A78BFA', titre: 'Création d’entreprise' },
  { cle: 'autre', emoji: '⭐', nom: 'Autre', couleur: '#94A3B8', titre: '' },
] as const
type CleModele = (typeof MODELES)[number]['cle']

const ans = (a: number) => `${Math.floor(a)} ans${a % 1 >= 0.5 ? ' ½' : ''}`

export default function Objectifs() {
  const { masque } = useMasque()
  const objectifs = useLiveQuery(() => db.objectifs.filter((o) => !o.deleted).toArray(), [])
  const comptes = useLiveQuery(() => db.comptes.filter(estEpargne).toArray(), [])
  const invest = useLiveQuery(async () => {
    const enveloppes = (await db.enveloppes.toArray()).filter((e) => !e.deleted)
    const actifs = await db.actifs.toArray()
    const tx = await db.transactions.toArray()
    return enveloppes.sort((a, b) => a.ordre - b.ordre).map((e) => ({ e, b: bilanEnveloppe(e, actifs, tx) }))
  }, [])
  const epargneBudget = useLiveQuery(async () => {
    const lignes = await db.budget.filter((l) => !l.deleted).toArray()
    if (!lignes.length) return 0
    const ops = await db.operations.filter((o) => !o.deleted && !o.fusionneDans).toArray()
    return suivre(lignes, ops, await db.categories.toArray(), aujourdhui().slice(0, 7)).totaux.investissements
  }, [])
  const [panneau, setPanneau] = useState<'principal' | 'nouveau' | Objectif | null>(null)

  const soldes: Soldes = useMemo(() => {
    const m: Soldes = new Map()
    const couleurs = couleursComptes(comptes ?? [])
    for (const c of comptes ?? []) m.set(`c:${c.id}`, { nom: c.nom, valeur: c.solde, emoji: emojiCompte(c), couleur: couleurs.get(c.id)! })
    for (const { e, b } of invest ?? []) m.set(`e:${e.id}`, { nom: e.nom, valeur: b.valeur, emoji: TYPES_ENVELOPPE[e.type].emoji, couleur: TYPES_ENVELOPPE[e.type].couleur })
    return m
  }, [comptes, invest])

  if (!objectifs || !comptes || !invest || epargneBudget === undefined) return null

  const patrimoine = [...soldes.values()].reduce((a, s) => a + s.valeur, 0)
  const principal = objectifs.find((o) => o.type === 'principal')
  const secondaires = objectifs.filter((o) => o.type === 'secondaire')
  const epargneMensuelle = principal?.epargneMensuelle ?? epargneBudget
  const projection = principalDefini(principal) ? projeter(principal!, patrimoine, epargneMensuelle) : null
  const rente = (principal?.mode ?? 'rente') === 'rente'
  const quand = (annee?: number, age?: number) => (annee === undefined ? 'Jamais' : `${Math.ceil(annee - 0.0001)}${age !== undefined ? ` · ${ans(age)}` : ''}`)
  const suivis = suivreObjectifs(secondaires, soldes, epargneMensuelle)
  const effortTotal = suivis.reduce((a, s) => a + (s.etat === 'atteint' || s.etat === 'depasse' ? 0 : s.effort), 0)
  const enTrop = partsEnTrop(secondaires, soldes)

  const enregistrerPrincipal = async (champs: Partial<Objectif>) => {
    await db.objectifs.put({ id: principal?.id ?? nouvelId(), type: 'principal', nom: 'Mon objectif', ordre: 0, ...principal, ...champs, updatedAt: Date.now() })
  }
  const deplacer = async (s: Suivi, sens: -1 | 1) => {
    const tries = [...secondaires].sort((a, b) => a.ordre - b.ordre)
    const i = tries.findIndex((o) => o.id === s.objectif.id)
    const autre = tries[i + sens]
    if (!autre) return
    const maintenant = Date.now()
    await db.objectifs.bulkPut([
      { ...s.objectif, ordre: autre.ordre, updatedAt: maintenant },
      { ...autre, ordre: s.objectif.ordre, updatedAt: maintenant },
    ])
  }

  return (
    <Page
      titre="Objectifs"
      retour
      action={
        <BoutonRond libelle="Ajouter un objectif" onClick={() => setPanneau('nouveau')}>
          <IcPlus taille={20} />
        </BoutonRond>
      }
    >
      {/* ————— Objectif principal ————— */}
      <section className="rounded-[28px] p-5 flex flex-col gap-3 border" style={{ background: `linear-gradient(150deg, ${VIOLET}2E, #1F1A36 45%, #131B2E)`, borderColor: `${VIOLET}40` }}>
        <div className="flex items-center gap-3">
          <span className="w-11 h-11 rounded-[14px] flex items-center justify-center text-[22px] shrink-0" style={{ background: `${VIOLET}2E` }} aria-hidden="true">
            {principal?.emoji ?? (projection ? GENRES.find((g) => g.cle === genreDe(principal))!.emoji : '🎯')}
          </span>
          <div className="flex-1 min-w-0">
            <span className="block text-xs tracking-[0.06em] uppercase" style={{ color: VIOLET }}>
              Objectif principal
            </span>
            <h2 className="m-0 font-titre font-bold text-[20px] leading-tight">{projection ? principal!.nom : 'Ton cap à long terme'}</h2>
          </div>
          {projection && (
            <button type="button" onClick={() => setPanneau('principal')} className="h-9 px-3.5 rounded-full bg-black/25 text-[13px] font-semibold">
              Modifier
            </button>
          )}
        </div>

        {!projection ? (
          <div className="flex flex-col gap-3">
            <p className="m-0 text-[14px] text-doux leading-relaxed">
              Vivre de tes placements, atteindre un patrimoine, financer un grand projet… Choisis ton objectif principal : l’appli calcule quand tu l’atteins à ton rythme actuel, et l’effort pour
              tenir la date que tu vises.
            </p>
            <Bouton onClick={() => setPanneau('principal')}>Définir mon objectif</Bouton>
          </div>
        ) : (
          <>
            <p className="m-0 text-[14px] text-[#C4B8E8]">
              {rente ? (
                <>
                  <strong className="text-texte">{masque ? '••' : euros(principal!.rente!)} par mois</strong>
                  {projection.anneeVisee ? <> en {projection.anneeVisee}</> : null} · il faut{' '}
                  <strong className="text-texte">
                    <Montant valeur={projection.capitalCible} />
                  </strong>
                </>
              ) : (
                <>
                  Objectif{' '}
                  <strong className="text-texte">
                    <Montant valeur={projection.capitalCible} />
                  </strong>
                  {projection.anneeVisee ? <> en {projection.anneeVisee}</> : null}
                </>
              )}
            </p>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-end justify-between gap-2">
                <span className="font-titre font-bold text-[30px] leading-none">
                  <Montant valeur={patrimoine} />
                </span>
                <span className="font-titre font-semibold text-[15px]" style={{ color: VIOLET }}>
                  {masque ? '••' : `${(projection.progression * 100).toLocaleString('fr-FR', { maximumFractionDigits: projection.progression < 0.1 ? 1 : 0 })} %`}
                </span>
              </div>
              <Jauge valeur={projection.progression} couleur={VIOLET} />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-black/25 p-3 flex flex-col gap-0.5">
                <span className="text-[11px] text-doux">À ton rythme actuel</span>
                <span className="font-titre font-bold text-[20px]">{quand(projection.anneeProjetee, projection.ageProjete)}</span>
                <span className="text-[11px] text-doux">
                  {masque ? '••' : euros(epargneMensuelle)}/mois à {String(principal!.taux ?? TAUX_DEFAUT).replace('.', ',')} %
                </span>
              </div>
              <div className="rounded-2xl bg-black/25 p-3 flex flex-col gap-0.5">
                <span className="text-[11px] text-doux">
                  {projection.anneeVisee ? `Pour ${projection.anneeVisee}${principal!.anneeNaissance ? ` (${projection.anneeVisee - principal!.anneeNaissance} ans)` : ''}` : 'Année visée'}
                </span>
                <span className="font-titre font-bold text-[20px]">
                  {projection.effortNecessaire !== undefined ? <>{masque ? '••' : euros(Math.ceil(projection.effortNecessaire / 10) * 10)}</> : '—'}
                </span>
                <span className="text-[11px] text-doux">
                  {projection.effortNecessaire === undefined
                    ? 'Ajoute une année visée'
                    : projection.effortNecessaire <= epargneMensuelle
                      ? '✓ par mois : tu y es'
                      : `par mois · ${masque ? '••' : euros(Math.ceil((projection.effortNecessaire - epargneMensuelle) / 10) * 10)} de plus`}
                </span>
              </div>
            </div>

            {!masque && projection.courbe.length > 1 && <CourbeProjection p={projection} />}
          </>
        )}

        <div className="border-t border-white/10 pt-3 flex flex-col gap-2">
          <h3 className="m-0 text-sm font-semibold" style={{ color: VIOLET }}>
            Mon plan
          </h3>
          <Note texte={principal?.note} couleur={VIOLET} exemple={EXEMPLE_PLAN} onChange={(note) => enregistrerPrincipal({ note })} />
        </div>
      </section>

      {/* ————— Objectifs secondaires ————— */}
      <div className="flex items-center justify-between px-1 mt-1">
        <h2 className="m-0 text-sm font-semibold text-doux">Étapes · par priorité</h2>
        {suivis.length > 0 && (
          <span className="text-xs text-doux">
            {suivis.filter((s) => s.etat === 'atteint').length}/{suivis.length} atteint{suivis.length > 1 ? 's' : ''}
          </span>
        )}
      </div>

      {suivis.length === 0 ? (
        <button type="button" onClick={() => setPanneau('nouveau')} className="rounded-[26px] border border-dashed p-5 flex flex-col gap-1.5 text-left" style={{ borderColor: `${VIOLET}55` }}>
          <span className="font-semibold" style={{ color: VIOLET }}>
            + Ajouter une étape
          </span>
          <span className="text-[13px] text-doux leading-relaxed">Épargne de précaution, apport immobilier, voyage… Un montant, une date, et les comptes qui la remplissent.</span>
        </button>
      ) : (
        suivis.map((s, i) => (
          <CarteObjectif
            key={s.objectif.id}
            s={s}
            soldes={soldes}
            premier={i === 0}
            dernier={i === suivis.length - 1}
            onClick={() => setPanneau(s.objectif)}
            onDeplacer={(sens) => deplacer(s, sens)}
          />
        ))
      )}

      {suivis.length > 0 && (
        <section className="rounded-[24px] bg-carte p-4 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[14px]">
            <span className="text-doux">Effort mensuel pour tes étapes</span>
            <strong className="font-titre">{masque ? '••' : euros(Math.ceil(effortTotal))}</strong>
          </div>
          <div className="flex items-center justify-between text-[14px]">
            <span className="text-doux">{principal?.epargneMensuelle != null ? 'Ton épargne mensuelle' : 'Épargne prévue au budget'}</span>
            <strong className="font-titre">{masque ? '••' : euros(epargneMensuelle)}</strong>
          </div>
          <span className={`text-xs ${effortTotal <= epargneMensuelle ? 'text-menthe' : 'text-ambre'}`}>
            {effortTotal <= epargneMensuelle
              ? 'Ton épargne couvre toutes tes étapes.'
              : `Il manque ${masque ? '••' : euros(Math.ceil(effortTotal - epargneMensuelle))} par mois : les dernières étapes par priorité prendront du retard.`}
          </span>
          {enTrop.map((x) => (
            <span key={x.ref} className="text-xs text-rouge">
              ⚠︎ Tu as réservé {masque ? '••' : euros(x.reserve)} sur « {x.nom} », qui n’a que {masque ? '••' : euros(x.solde)}.
            </span>
          ))}
        </section>
      )}

      {panneau === 'principal' && <PanneauPrincipal objectif={principal} epargneBudget={epargneBudget} onEnregistrer={enregistrerPrincipal} onFermer={() => setPanneau(null)} />}
      {panneau && panneau !== 'principal' && (
        <PanneauObjectif objectif={panneau === 'nouveau' ? undefined : panneau} ordre={Math.max(0, ...secondaires.map((o) => o.ordre)) + 1} soldes={soldes} onFermer={() => setPanneau(null)} />
      )}
    </Page>
  )
}

function CourbeProjection({ p }: { p: ReturnType<typeof projeter> }) {
  return (
    <div className="h-[130px] -mx-1" role="img" aria-label="Projection du patrimoine par année">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={p.courbe} margin={{ top: 6, right: 6, bottom: 0, left: 6 }}>
          <defs>
            <linearGradient id="degradeProj" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={VIOLET} stopOpacity={0.35} />
              <stop offset="100%" stopColor={VIOLET} stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="annee" type="number" domain={['dataMin', 'dataMax']} tick={{ fill: '#94A3B8', fontSize: 11 }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis hide domain={[0, 'dataMax']} />
          <Tooltip
            contentStyle={{ background: '#131B2E', border: '1px solid #1E293B', borderRadius: 12, fontSize: 12 }}
            labelFormatter={(a) => {
              const pt = p.courbe.find((x) => x.annee === a)
              return pt?.age !== undefined ? `${a} · ${pt.age} ans` : String(a)
            }}
            formatter={(v, n) => [euros(Number(v)), n === 'cible' ? 'Objectif' : 'Patrimoine projeté']}
          />
          {p.anneeVisee && <ReferenceLine x={p.anneeVisee} stroke="#C4B8E8" strokeDasharray="3 3" />}
          <Area dataKey="capital" stroke={VIOLET} strokeWidth={2.5} fill="url(#degradeProj)" isAnimationActive={false} type="monotone" />
          <Area dataKey="cible" stroke="#C4B8E8" strokeDasharray="4 4" strokeWidth={1.5} fill="none" isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

function CarteObjectif({
  s,
  soldes,
  premier,
  dernier,
  onClick,
  onDeplacer,
}: {
  s: Suivi
  soldes: Soldes
  premier: boolean
  dernier: boolean
  onClick: () => void
  onDeplacer: (sens: -1 | 1) => void
}) {
  const { masque } = useMasque()
  const o = s.objectif
  const coul = o.couleur ?? VIOLET
  const etat = ETATS[s.etat]
  const sources = (o.sources ?? []).map((x) => soldes.get(x.ref)).filter(Boolean)
  return (
    <section className="rounded-[26px] p-4 flex flex-col gap-3 border" style={{ background: `linear-gradient(150deg, ${coul}1F, #131B2E 65%)`, borderColor: `${coul}33` }}>
      <button type="button" onClick={onClick} className="flex items-center gap-3 text-left">
        <span className="w-11 h-11 rounded-[14px] flex items-center justify-center text-[21px] shrink-0" style={{ background: `${coul}2B` }} aria-hidden="true">
          {o.emoji ?? '⭐'}
        </span>
        <span className="flex-1 min-w-0 flex flex-col">
          <span className="text-[16px] font-semibold truncate">{o.nom}</span>
          <span className="text-xs truncate" style={{ color: `${coul}CC` }}>
            {o.date ? dateLongue(o.date) : 'Sans date'}
            {s.mois > 0 && s.etat !== 'atteint' ? ` · ${s.mois} mois` : ''}
          </span>
        </span>
        <span className="flex flex-col items-end">
          <span className="font-titre font-bold text-[17px] whitespace-nowrap">
            <Montant valeur={s.reuni} />
          </span>
          <span className="text-[11px] text-doux whitespace-nowrap">
            sur <Montant valeur={o.montant ?? 0} />
          </span>
        </span>
      </button>
      <Jauge valeur={s.progression} couleur={coul} />
      <div className="flex items-center gap-2 text-[12px]">
        <span className="font-semibold" style={{ color: etat.couleur }}>
          {etat.pastille} {etat.libelle}
        </span>
        <span className="flex-1 text-doux truncate text-right">
          {s.etat === 'atteint' ? (
            ''
          ) : s.etat === 'depasse' ? (
            <>
              reste <Montant valeur={s.reste} />
            </>
          ) : (
            <>
              {masque ? '••' : euros(Math.ceil(s.effort))}/mois · reste <Montant valeur={s.reste} />
            </>
          )}
        </span>
      </div>
      {sources.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {(o.sources ?? []).map((x) => {
            const src = soldes.get(x.ref)
            if (!src) return null
            return (
              <span key={x.ref} className="h-7 px-2.5 rounded-full text-[12px] flex items-center gap-1 bg-black/25">
                {src.emoji} {src.nom}
                {x.montant != null && (
                  <span className="text-doux">
                    {' '}
                    · <Montant valeur={x.montant} />
                  </span>
                )}
              </span>
            )
          })}
        </div>
      )}
      {o.note?.trim() && (
        <div className="rounded-2xl bg-black/20 p-3">
          <Note texte={o.note} couleur={coul} exemple={EXEMPLE_NOTE} onChange={(note) => db.objectifs.put({ ...o, note, updatedAt: Date.now() })} />
        </div>
      )}
      {!(premier && dernier) && (
        <div className="flex justify-end gap-1.5 -mt-1">
          <button type="button" disabled={premier} onClick={() => onDeplacer(-1)} aria-label={`Monter ${o.nom} en priorité`} className="w-9 h-8 rounded-full bg-black/25 text-doux disabled:opacity-25">
            ↑
          </button>
          <button
            type="button"
            disabled={dernier}
            onClick={() => onDeplacer(1)}
            aria-label={`Descendre ${o.nom} en priorité`}
            className="w-9 h-8 rounded-full bg-black/25 text-doux disabled:opacity-25"
          >
            ↓
          </button>
        </div>
      )}
    </section>
  )
}

/** Emoji et couleur, repliés par défaut pour garder le panneau léger. */
function Personnaliser({
  emoji,
  affiche,
  onEmoji,
  couleur,
  palette,
  onCouleur,
}: {
  emoji?: string
  affiche: string
  onEmoji: (e: string | undefined) => void
  couleur: string
  palette?: string[]
  onCouleur?: (c: string) => void
}) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <div className="rounded-2xl bg-fond p-3 flex flex-col gap-3">
      <button type="button" aria-expanded={ouvert} onClick={() => setOuvert((o) => !o)} className="flex items-center gap-3 text-left">
        <span className="w-10 h-10 rounded-xl flex items-center justify-center text-[20px]" style={{ background: `${couleur}2B` }} aria-hidden="true">
          {affiche}
        </span>
        <span className="flex-1 text-[14px]">Personnaliser l’emoji{palette ? ' et la couleur' : ''}</span>
        <span className={`text-doux transition-transform ${ouvert ? 'rotate-90' : ''}`} aria-hidden="true">
          ›
        </span>
      </button>
      {ouvert && <ChoixEmoji emoji={emoji} affiche={affiche} onEmoji={onEmoji} couleur={couleur} palette={palette} onCouleur={onCouleur} emojis={EMOJIS_OBJECTIFS} />}
    </div>
  )
}

const nb = (v?: number) => (v != null ? String(v).replace('.', ',') : '')
const lire = (s: string) => (s.trim() ? lireMontant(s) : undefined)

function PanneauPrincipal({
  objectif,
  epargneBudget,
  onEnregistrer,
  onFermer,
}: {
  objectif?: Objectif
  epargneBudget: number
  onEnregistrer: (c: Partial<Objectif>) => Promise<void>
  onFermer: () => void
}) {
  const [genre, setGenre] = useState<Genre>(genreDe(objectif))
  const [nom, setNom] = useState(objectif && genreDe(objectif) === 'projet' ? objectif.nom : '')
  const [rente, setRente] = useState(nb(objectif?.rente))
  const [capital, setCapital] = useState(nb(objectif?.capital))
  const [annee, setAnnee] = useState(nb(objectif ? anneeVisee(objectif) : undefined))
  const [naissance, setNaissance] = useState(nb(objectif?.anneeNaissance))
  const [taux, setTaux] = useState(nb(objectif?.taux))
  const [retrait, setRetrait] = useState(nb(objectif?.tauxRetrait))
  const [epargne, setEpargne] = useState(nb(objectif?.epargneMensuelle))
  const [emoji, setEmoji] = useState(objectif?.emoji)
  const g = GENRES.find((x) => x.cle === genre)!
  const r = lire(rente)
  const c = lire(capital)
  const cible = genre === 'rente' ? (r ? (r * 12) / ((lire(retrait) ?? RETRAIT_DEFAUT) / 100) : 0) : (c ?? 0)
  const valide = cible > 0 && (genre !== 'projet' || nom.trim() !== '')
  const anneeCourante = new Date().getFullYear()

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    if (!valide) return
    await onEnregistrer({
      mode: genre === 'rente' ? 'rente' : 'capital',
      nom: genre === 'projet' ? nom.trim() : NOMS_GENRES[genre],
      rente: genre === 'rente' ? r : undefined,
      capital: genre === 'rente' ? undefined : c,
      anneeVisee: lire(annee),
      ageVise: undefined,
      anneeNaissance: lire(naissance),
      taux: lire(taux),
      tauxRetrait: lire(retrait),
      epargneMensuelle: lire(epargne),
      emoji,
    })
    onFermer()
  }

  return (
    <Panneau titre="Objectif principal" ouvert onFermer={onFermer}>
      <form onSubmit={enregistrer} className="flex flex-col gap-4">
        <TuilesChoix libelle="Type d’objectif" options={GENRES} choisie={genre} onChoisir={setGenre} />
        {genre === 'projet' && (
          <Champ libelle="Nom du projet">
            <input className={classeSaisie} value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Maison, tour du monde…" required />
          </Champ>
        )}
        {genre === 'rente' ? (
          <Champ
            libelle="Revenu mensuel visé (€)"
            aide={cible ? `Il faut ${euros(cible)} placés (retrait de ${nb(lire(retrait) ?? RETRAIT_DEFAUT)} % par an).` : 'Ce que tu veux toucher chaque mois grâce à tes placements.'}
          >
            <input className={classeSaisie} inputMode="decimal" value={rente} onChange={(e) => setRente(e.target.value)} placeholder="2 000" required />
          </Champ>
        ) : (
          <Champ libelle="Montant visé (€)">
            <input className={classeSaisie} inputMode="decimal" value={capital} onChange={(e) => setCapital(e.target.value)} placeholder="100 000" required />
          </Champ>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Champ libelle="Pour l’année">
            <input className={classeSaisie} inputMode="numeric" value={annee} onChange={(e) => setAnnee(e.target.value)} placeholder={String(anneeCourante + 15)} />
          </Champ>
          <Champ libelle="Année de naissance" aide="Facultatif : affiche les âges">
            <input className={classeSaisie} inputMode="numeric" value={naissance} onChange={(e) => setNaissance(e.target.value)} placeholder="1995" />
          </Champ>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Champ libelle="Rendement (%/an)" aide="Moyen, tous placements">
            <input className={classeSaisie} inputMode="decimal" value={taux} onChange={(e) => setTaux(e.target.value)} placeholder={nb(TAUX_DEFAUT)} />
          </Champ>
          {genre === 'rente' ? (
            <Champ libelle="Retrait (%/an)" aide="4 % : règle classique">
              <input className={classeSaisie} inputMode="decimal" value={retrait} onChange={(e) => setRetrait(e.target.value)} placeholder={nb(RETRAIT_DEFAUT)} />
            </Champ>
          ) : (
            <Champ libelle="Épargne (€/mois)" aide={`Vide : budget (${euros(epargneBudget)})`}>
              <input className={classeSaisie} inputMode="decimal" value={epargne} onChange={(e) => setEpargne(e.target.value)} placeholder={String(Math.round(epargneBudget))} />
            </Champ>
          )}
        </div>
        {genre === 'rente' && (
          <Champ libelle="Épargne mensuelle (€)" aide={`Vide : celle prévue au budget (${euros(epargneBudget)}).`}>
            <input className={classeSaisie} inputMode="decimal" value={epargne} onChange={(e) => setEpargne(e.target.value)} placeholder={String(Math.round(epargneBudget))} />
          </Champ>
        )}
        <Personnaliser emoji={emoji} affiche={emoji ?? g.emoji} onEmoji={setEmoji} couleur={VIOLET} />
        <p className="m-0 text-xs text-doux leading-relaxed">Projection indicative : rendement constant, sans inflation ni impôts. Un rendement n’est jamais garanti.</p>
        <Bouton type="submit" disabled={!valide}>
          Enregistrer
        </Bouton>
      </form>
    </Panneau>
  )
}

function PanneauObjectif({ objectif, ordre, soldes, onFermer }: { objectif?: Objectif; ordre: number; soldes: Soldes; onFermer: () => void }) {
  const [modele, setModele] = useState<CleModele | undefined>(objectif ? undefined : undefined)
  const [nom, setNom] = useState(objectif?.nom ?? '')
  const [montant, setMontant] = useState(nb(objectif?.montant))
  const [date, setDate] = useState(objectif?.date ?? '')
  const [emoji, setEmoji] = useState(objectif?.emoji)
  const [couleur, setCouleur] = useState(objectif?.couleur ?? PALETTE_OBJECTIFS[ordre % PALETTE_OBJECTIFS.length])
  const [note, setNote] = useState(objectif?.note ?? '')
  const [sources, setSources] = useState<SourceObjectif[]>(objectif?.sources ?? [])
  const [parts, setParts] = useState<Record<string, string>>(() => Object.fromEntries((objectif?.sources ?? []).filter((s) => s.montant != null).map((s) => [s.ref, nb(s.montant)])))
  const [supprimer, setSupprimer] = useState(false)
  const valide = nom.trim() !== '' && !!lire(montant)

  const basculer = (ref: string) => setSources((l) => (l.some((s) => s.ref === ref) ? l.filter((s) => s.ref !== ref) : [...l, { ref }]))
  const modePart = (ref: string, part: boolean) => setSources((l) => l.map((s) => (s.ref === ref ? { ref, montant: part ? (lire(parts[ref] ?? '') ?? 0) : undefined } : s)))

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    if (!valide) return
    await db.objectifs.put({
      id: objectif?.id ?? nouvelId(),
      type: 'secondaire',
      nom: nom.trim(),
      montant: lire(montant),
      date: date || undefined,
      emoji,
      couleur,
      note: note.trim() || undefined,
      ordre: objectif?.ordre ?? ordre,
      sources: sources.map((s) => (s.montant != null ? { ref: s.ref, montant: lire(parts[s.ref] ?? '') ?? 0 } : { ref: s.ref })),
      updatedAt: Date.now(),
    })
    onFermer()
  }

  if (supprimer && objectif) {
    return (
      <Panneau titre="Supprimer cet objectif ?" ouvert onFermer={onFermer}>
        <div className="flex flex-col gap-4">
          <p className="m-0 text-sm text-doux">« {objectif.nom} » et sa note disparaîtront. Tes comptes ne bougent pas.</p>
          <div className="grid grid-cols-2 gap-2">
            <Bouton variante="secondaire" onClick={() => setSupprimer(false)}>
              Annuler
            </Bouton>
            <Bouton
              variante="danger"
              onClick={async () => {
                await db.objectifs.put({ ...objectif, deleted: true, updatedAt: Date.now() })
                onFermer()
              }}
            >
              Supprimer
            </Bouton>
          </div>
        </div>
      </Panneau>
    )
  }

  const toutes = [...soldes.entries()]
  return (
    <Panneau titre={objectif ? 'Modifier l’objectif' : 'Nouvel objectif'} ouvert onFermer={onFermer}>
      <form onSubmit={enregistrer} className="flex flex-col gap-4">
        {!objectif && (
          <TuilesChoix
            libelle="Type d’objectif"
            options={MODELES.map((m) => ({ cle: m.cle, emoji: m.emoji, nom: m.nom, couleur: m.couleur }))}
            choisie={modele}
            onChoisir={(cle) => {
              const m = MODELES.find((x) => x.cle === cle)!
              setModele(cle)
              setEmoji(m.emoji)
              setCouleur(m.couleur)
              if (!nom.trim() || MODELES.some((x) => x.titre === nom)) setNom(m.titre)
            }}
          />
        )}
        <Champ libelle="Nom">
          <input className={classeSaisie} value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ex. Apport immobilier" required />
        </Champ>
        <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
          <Champ libelle="Montant visé (€)">
            <input className={classeSaisie} inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value)} placeholder="30 000" required />
          </Champ>
          <Champ libelle="Pour le">
            <input className={classeSaisie} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Champ>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[13px] text-doux">Comptes qui le remplissent</span>
          {toutes.length === 0 && <span className="text-xs text-doux">Ajoute d’abord un compte d’épargne ou une enveloppe.</span>}
          {toutes.map(([ref, src]) => {
            const choisie = sources.find((s) => s.ref === ref)
            return (
              <div
                key={ref}
                className="rounded-2xl p-3 flex flex-col gap-2"
                style={{ background: choisie ? `${src.couleur}1A` : 'rgba(255,255,255,0.03)', outline: choisie ? `1.5px solid ${src.couleur}66` : 'none' }}
              >
                <button type="button" role="checkbox" aria-checked={!!choisie} onClick={() => basculer(ref)} className="flex items-center gap-2.5 text-left">
                  <span
                    className="w-5 h-5 rounded-md border-2 shrink-0 flex items-center justify-center text-[12px] font-bold text-fond"
                    style={{ borderColor: src.couleur, background: choisie ? src.couleur : 'transparent' }}
                  >
                    {choisie ? '✓' : ''}
                  </span>
                  <span className="text-[17px]" aria-hidden="true">
                    {src.emoji}
                  </span>
                  <span className="flex-1 text-[14px] truncate">{src.nom}</span>
                  <span className="text-[13px] text-doux">
                    <Montant valeur={src.valeur} />
                  </span>
                </button>
                {choisie && (
                  <div className="flex items-center gap-2 pl-7">
                    <div className="grid grid-cols-2 gap-1 p-0.5 rounded-xl bg-fond text-[12px]" role="group" aria-label={`Part de ${src.nom}`}>
                      <button
                        type="button"
                        aria-pressed={choisie.montant == null}
                        onClick={() => modePart(ref, false)}
                        className={`h-8 px-3 rounded-lg font-semibold ${choisie.montant == null ? 'bg-carte text-texte' : 'text-doux'}`}
                      >
                        Tout
                      </button>
                      <button
                        type="button"
                        aria-pressed={choisie.montant != null}
                        onClick={() => modePart(ref, true)}
                        className={`h-8 px-3 rounded-lg font-semibold ${choisie.montant != null ? 'bg-carte text-texte' : 'text-doux'}`}
                      >
                        Une part
                      </button>
                    </div>
                    {choisie.montant != null && (
                      <input
                        className={`${classeSaisie} h-10 flex-1 min-w-0`}
                        inputMode="decimal"
                        value={parts[ref] ?? ''}
                        onChange={(e) => setParts((p) => ({ ...p, [ref]: e.target.value }))}
                        placeholder="Montant €"
                        aria-label={`Part réservée sur ${src.nom}`}
                      />
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        <Personnaliser emoji={emoji} affiche={emoji ?? '⭐'} onEmoji={setEmoji} couleur={couleur} palette={PALETTE_OBJECTIFS} onCouleur={setCouleur} />

        <Champ libelle="Note" aide="# titre · - puce · [ ] case à cocher">
          <textarea className={`${classeSaisie} min-h-[110px] py-3 leading-relaxed`} value={note} onChange={(e) => setNote(e.target.value)} placeholder={EXEMPLE_NOTE} />
        </Champ>

        <Bouton type="submit" disabled={!valide}>
          Enregistrer
        </Bouton>
        {objectif && (
          <Bouton variante="danger" onClick={() => setSupprimer(true)}>
            Supprimer l’objectif
          </Bouton>
        )}
      </form>
    </Panneau>
  )
}
