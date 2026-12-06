import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { lignesDuMois, modifierLigne, moyenneCategorie, retirerLigne, suggestions, suivre, type Portee, type SuiviLigne } from '../budget'
import { emojiDe } from '../categories'
import { aujourdhui, db, nouvelId, type Categorie, type GroupeBudget, type LigneBudget } from '../db'
import { euros, lireMontant } from '../format'
import { Montant, useMasque } from '../components/Montant'
import { GrilleCategories } from '../components/GrilleCategories'
import { Bouton, Champ, classeSaisie, Jauge, Page, Panneau } from '../components/ui'
import { IcChevron, IcPlus, IcRetour } from '../components/Icones'

export const GROUPES: Record<GroupeBudget, { titre: string; court: string; aide: string; couleur: string; fond: string; emoji: string; signe: '+' | '−'; vide: string }> = {
  entree: { titre: 'Entrées fixes', court: 'Entrées', aide: 'Salaire, aides, ce qui arrive chaque mois', couleur: '#4ADE80', fond: '#0F2A1E', emoji: '💶', signe: '+', vide: 'Ajoute ton salaire, la CAF…' },
  fixe: { titre: 'Charges fixes', court: 'Fixes', aide: 'Loyer, abonnements, assurances', couleur: '#FB7185', fond: '#2C1520', emoji: '🧾', signe: '−', vide: 'Ajoute ton loyer, ton forfait…' },
  investissement: { titre: 'Épargne & investissements', court: 'Épargne', aide: 'Ce que tu mets de côté chaque mois', couleur: '#38BDF8', fond: '#0F2236', emoji: '📈', signe: '−', vide: 'Ajoute ton versement PEA, livret…' },
  variable: { titre: 'Dépenses variables', court: 'Variables', aide: 'Une enveloppe par catégorie : courses, essence…', couleur: '#FBBF24', fond: '#2A2214', emoji: '🛒', signe: '−', vide: 'Crée tes enveloppes : courses, essence, sorties…' },
}

const libelleMois = (m: string) => {
  const s = new Date(`${m}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}
const decalerMois = (m: string, n: number) => {
  const d = new Date(`${m}-01T12:00:00`)
  d.setMonth(d.getMonth() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const jourTexte = (j?: number) => (j ? (j === 1 ? 'le 1er' : `le ${j}`) : '')

export default function Budget() {
  const { masque } = useMasque()
  const [mois, setMois] = useState(aujourdhui().slice(0, 7))
  const [edition, setEdition] = useState<{ groupe: GroupeBudget; ligne?: LigneBudget } | null>(null)
  const lignes = useLiveQuery(() => db.budget.filter((l) => !l.deleted).toArray(), [])
  const ops = useLiveQuery(() => db.operations.filter((o) => !o.deleted && !o.fusionneDans).toArray(), [])
  const categories = useLiveQuery(() => db.categories.filter((c) => !c.deleted).toArray(), [])

  const suivi = useMemo(() => (lignes && ops && categories ? suivre(lignes, ops, categories, mois) : null), [lignes, ops, categories, mois])
  const parId = useMemo(() => new Map((categories ?? []).map((c) => [c.id, c])), [categories])

  if (!suivi || !lignes || !ops || !categories) return null

  const estMoisCourant = mois === aujourdhui().slice(0, 7)
  const finMois = new Date(Number(mois.slice(0, 4)), Number(mois.slice(5, 7)), 0).getDate()
  const joursRestants = estMoisCourant ? finMois - new Date().getDate() + 1 : 0
  const resteVariables = suivi.totaux.variables - suivi.depenseVariables
  const vide = lignes.length === 0

  return (
    <Page titre="Budget" retour>
      <div className="flex items-center justify-between -mt-2">
        <button type="button" aria-label="Mois précédent" onClick={() => setMois(decalerMois(mois, -1))} className="w-11 h-11 rounded-full flex items-center justify-center text-doux active:bg-carte">
          <IcRetour />
        </button>
        <span className="font-titre font-semibold text-lg">{libelleMois(mois)}</span>
        <button type="button" aria-label="Mois suivant" onClick={() => setMois(decalerMois(mois, 1))} className="w-11 h-11 rounded-full flex items-center justify-center text-doux active:bg-carte">
          <IcChevron />
        </button>
      </div>

      <section className="bg-carte rounded-[28px] p-5 flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <span className="text-xs tracking-[0.06em] uppercase text-doux">Reste prévu à la fin du mois</span>
          <span className={`font-titre font-bold text-[38px] leading-tight ${suivi.totaux.marge < 0 ? 'text-rouge' : ''}`}>
            <Montant valeur={suivi.totaux.marge} signe />
          </span>
        </div>
        <BarreRepartition totaux={suivi.totaux} />
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ['entree', suivi.totaux.entrees],
              ['fixe', suivi.totaux.fixes],
              ['investissement', suivi.totaux.investissements],
              ['variable', suivi.totaux.variables],
            ] as const
          ).map(([g, v]) => {
            const G = GROUPES[g]
            return (
              <div key={g} className="rounded-2xl p-3 flex items-center gap-2.5 border" style={{ background: G.fond, borderColor: `${G.couleur}40` }}>
                <span className="w-9 h-9 rounded-xl shrink-0 flex items-center justify-center text-[17px]" style={{ background: `${G.couleur}26` }} aria-hidden="true">
                  {G.emoji}
                </span>
                <span className="flex flex-col min-w-0">
                  <span className="text-[11px] uppercase tracking-wide font-semibold" style={{ color: G.couleur }}>
                    {G.court}
                  </span>
                  <span className="font-titre font-bold text-[17px] leading-tight whitespace-nowrap">
                    {masque ? '••' : `${G.signe} ${euros(v)}`}
                  </span>
                </span>
              </div>
            )
          })}
        </div>
        {suivi.totaux.variables > 0 && (
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between text-[13px]">
              <span className="text-doux">Enveloppes variables</span>
              <span>
                <Montant valeur={suivi.depenseVariables} /> / <Montant valeur={suivi.totaux.variables} />
              </span>
            </div>
            <Jauge valeur={suivi.depenseVariables / suivi.totaux.variables} couleur={resteVariables < 0 ? '#F87171' : '#FBBF24'} />
            {estMoisCourant && (
              <span className="text-xs text-doux">
                {resteVariables >= 0 ? (
                  <>
                    Il te reste <Montant valeur={resteVariables} />, soit <strong className="text-texte">{masque ? '••' : euros(resteVariables / Math.max(1, joursRestants))}</strong> par jour pendant {joursRestants} jour{joursRestants > 1 ? 's' : ''}.
                  </>
                ) : (
                  <span className="text-rouge">
                    Enveloppes dépassées de <Montant valeur={-resteVariables} />.
                  </span>
                )}
              </span>
            )}
          </div>
        )}
        {suivi.horsBudget > 0 && (
          <span className="text-xs text-doux">
            Hors budget ce mois-ci : <Montant valeur={suivi.horsBudget} /> (dépenses sans enveloppe)
          </span>
        )}
      </section>

      {vide && (
        <p className="m-0 text-[13px] text-doux leading-relaxed px-1">
          Construis ton mois type en 4 blocs. Pour les entrées et les charges fixes, l’appli te propose ce qu’elle a trouvé dans tes relevés : un appui suffit pour les ajouter.
        </p>
      )}

      {(['entree', 'fixe', 'investissement'] as const).map((g) => (
        <Section key={g} groupe={g} total={suivi.totaux[g === 'entree' ? 'entrees' : g === 'fixe' ? 'fixes' : 'investissements']} onAjouter={() => setEdition({ groupe: g })}>
          {(g === 'entree' ? suivi.entrees : g === 'fixe' ? suivi.fixes : suivi.investissements).map((s, i, l) => (
            <LigneFixe key={s.ligne.id} s={s} cat={parId.get(s.ligne.categorieId ?? '')} derniere={i === l.length - 1} mois={mois} onClick={() => setEdition({ groupe: g, ligne: s.ligne })} />
          ))}
        </Section>
      ))}

      <Section groupe="variable" total={suivi.totaux.variables} onAjouter={() => setEdition({ groupe: 'variable' })} grille>
        {suivi.variables.map((s) => (
          <Enveloppe key={s.ligne.id} s={s} cat={parId.get(s.ligne.categorieId ?? '')} onClick={() => setEdition({ groupe: 'variable', ligne: s.ligne })} />
        ))}
      </Section>

      {edition && <PanneauLigne groupe={edition.groupe} ligne={edition.ligne} lignes={lignes} ops={ops} categories={categories} mois={mois} onFermer={() => setEdition(null)} />}
    </Page>
  )
}

/** Où part l'argent qui rentre : charges fixes, épargne, variables, et ce qui reste (ou le dépassement). */
function BarreRepartition({ totaux }: { totaux: { entrees: number; fixes: number; investissements: number; variables: number; marge: number } }) {
  const { masque } = useMasque()
  const base = Math.max(totaux.entrees, totaux.fixes + totaux.investissements + totaux.variables)
  if (!base) return null
  const morceaux = [
    { cle: 'fixe', v: totaux.fixes, c: GROUPES.fixe.couleur },
    { cle: 'investissement', v: totaux.investissements, c: GROUPES.investissement.couleur },
    { cle: 'variable', v: totaux.variables, c: GROUPES.variable.couleur },
    { cle: 'reste', v: Math.max(0, totaux.marge), c: GROUPES.entree.couleur },
  ].filter((m) => m.v > 0)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex h-3 rounded-full overflow-hidden gap-[3px] bg-fond" role="img" aria-label="Répartition des entrées du mois">
        {morceaux.map((m) => (
          <div key={m.cle} style={{ width: `${(m.v / base) * 100}%`, background: m.c, opacity: m.cle === 'reste' ? 0.55 : 1 }} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-doux">
        {morceaux.map((m) => (
          <span key={m.cle} className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full" style={{ background: m.c, opacity: m.cle === 'reste' ? 0.55 : 1 }} />
            {m.cle === 'reste' ? 'Reste' : GROUPES[m.cle as GroupeBudget].court} {masque || !totaux.entrees ? '' : `${Math.round((m.v / totaux.entrees) * 100)} %`}
          </span>
        ))}
      </div>
    </div>
  )
}

function Section({ groupe, total, onAjouter, grille, children }: { groupe: GroupeBudget; total: number; onAjouter: () => void; grille?: boolean; children: ReactNode[] }) {
  const g = GROUPES[groupe]
  const entete = (
    <div className="flex items-center gap-3">
      <span className="w-10 h-10 rounded-[14px] shrink-0 flex items-center justify-center text-[19px]" style={{ background: `${g.couleur}2E` }} aria-hidden="true">
        {g.emoji}
      </span>
      <div className="flex-1 min-w-0 flex flex-col">
        <h2 className="m-0 text-[16px] font-semibold" style={{ color: g.couleur }}>
          {g.titre}
        </h2>
        <span className="text-xs text-doux truncate">{g.aide}</span>
      </div>
      <span className="font-titre font-bold text-[17px] whitespace-nowrap" style={{ color: g.couleur }}>
        <Montant valeur={groupe === 'entree' ? total : -total} signe />
      </span>
    </div>
  )
  const ajouter = (
    <span className="w-8 h-8 rounded-full flex items-center justify-center shrink-0" style={{ background: `${g.couleur}26`, color: g.couleur }}>
      <IcPlus taille={16} />
    </span>
  )
  return (
    <section className="rounded-[28px] p-4 flex flex-col gap-3 border" style={{ background: g.fond, borderColor: `${g.couleur}33` }}>
      {entete}
      {children.length === 0 ? (
        <button type="button" onClick={onAjouter} className="rounded-2xl p-3 text-left text-sm text-doux flex items-center gap-3 bg-black/20">
          {ajouter}
          {g.vide}
        </button>
      ) : grille ? (
        <div className="grid grid-cols-2 min-[900px]:grid-cols-4 gap-2.5">
          {children}
          <button type="button" onClick={onAjouter} className="rounded-3xl border border-dashed min-h-[132px] flex flex-col items-center justify-center gap-1.5 text-sm" style={{ borderColor: `${g.couleur}55`, color: g.couleur }}>
            <IcPlus taille={20} /> Enveloppe
          </button>
        </div>
      ) : (
        <div className="rounded-2xl bg-black/25 px-3">
          {children}
          <button type="button" onClick={onAjouter} className="w-full flex items-center gap-2 py-2.5 text-sm border-t border-white/5" style={{ color: g.couleur }}>
            {ajouter} Ajouter
          </button>
        </div>
      )}
    </section>
  )
}


function LigneFixe({ s, cat, derniere, mois, onClick }: { s: SuiviLigne; cat?: Categorie; derniere: boolean; mois?: string; onClick: () => void }) {
  const avenir = !s.passe && s.ligne.jour && s.ligne.jour >= new Date().getDate()
  const suivie = !!(s.ligne.motCle || s.ligne.categorieId)
  return (
    <button type="button" onClick={onClick} className={`w-full flex items-center gap-3 py-3 text-left ${derniere ? '' : 'border-b border-white/5'}`}>
      <span className="w-10 h-10 rounded-[14px] shrink-0 flex items-center justify-center text-[19px]" style={{ background: `${cat?.couleur ?? GROUPES[s.ligne.groupe].couleur}26` }} aria-hidden="true">
        {cat?.emoji ?? GROUPES[s.ligne.groupe].emoji}
      </span>
      <span className="flex-1 min-w-0 flex flex-col">
        <span className="text-[15px] truncate">{s.ligne.nom}</span>
        <span className="text-xs text-doux truncate">
          {[jourTexte(s.ligne.jour), suivie && !s.passe ? (avenir ? 'à venir' : 'pas encore vu') : null, mois && s.ligne.exceptions?.[mois] ? 'modifié ce mois-ci' : null].filter(Boolean).join(' · ') || 'Montant prévu'}
        </span>
      </span>
      <span className="flex flex-col items-end">
        <span className="font-titre font-semibold text-[15px] whitespace-nowrap">
          <Montant valeur={s.ligne.groupe === 'entree' ? s.ligne.montant : -s.ligne.montant} signe />
        </span>
        {s.passe && <span className="text-[11px] font-semibold" style={{ color: GROUPES[s.ligne.groupe].couleur }}>✓ passé</span>}
      </span>
    </button>
  )
}

export function Enveloppe({ s, cat, onClick }: { s: SuiviLigne; cat?: Categorie; onClick: () => void }) {
  const reste = s.ligne.montant - s.reel
  const couleur = cat?.couleur ?? '#FBBF24'
  return (
    <button type="button" onClick={onClick} className="bg-carte rounded-3xl p-4 flex flex-col gap-1.5 text-left min-h-[132px] border" style={{ borderColor: `${couleur}33`, backgroundImage: `linear-gradient(160deg, ${couleur}1F, transparent 70%)` }}>
      <span className="flex items-center gap-2 text-[14px] font-semibold">
        <span aria-hidden="true">{emojiDe(cat)}</span>
        <span className="truncate">{cat?.nom ?? s.ligne.nom}</span>
      </span>
      <span className={`font-titre font-bold text-[24px] leading-tight ${reste < 0 ? 'text-rouge' : ''}`}>
        <Montant valeur={Math.abs(reste)} />
        <span className="text-doux text-[13px] font-sans font-normal"> {reste < 0 ? 'de trop' : 'restants'}</span>
      </span>
      <span className="text-xs text-doux">
        {s.reel > 0 ? (
          <>
            <Montant valeur={s.reel} /> sur <Montant valeur={s.ligne.montant} />
          </>
        ) : (
          'Rien dépensé'
        )}
      </span>
      <div className="mt-auto">
        <Jauge valeur={s.reel / (s.ligne.montant || 1)} couleur={reste < 0 ? '#F87171' : couleur} />
      </div>
    </button>
  )
}

const PORTEES: { cle: Portee; nom: string }[] = [
  { cle: 'mois', nom: 'Ce mois-ci' },
  { cle: 'suite', nom: 'Ce mois et les suivants' },
  { cle: 'tous', nom: 'Tous les mois' },
]

export function PanneauLigne({
  groupe,
  ligne,
  lignes,
  ops,
  categories,
  mois,
  onFermer,
}: {
  groupe: GroupeBudget
  mois: string
  ligne?: LigneBudget
  lignes: LigneBudget[]
  ops: Parameters<typeof suggestions>[1]
  categories: Categorie[]
  onFermer: () => void
}) {
  const [nom, setNom] = useState(ligne?.nom ?? '')
  const [montant, setMontant] = useState(ligne ? String(ligne.montant).replace('.', ',') : '')
  const [jour, setJour] = useState(ligne?.jour ? String(ligne.jour) : '')
  const [motCle, setMotCle] = useState(ligne?.motCle ?? '')
  const [categorieId, setCategorieId] = useState(ligne?.categorieId ?? '')
  const [confirmer, setConfirmer] = useState(false)
  const [portee, setPortee] = useState<Portee>('suite')
  const variable = groupe === 'variable'
  const libelleMoisCourt = new Date(`${mois}-01T12:00:00`).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })

  const propositions = useMemo(() => (!ligne && !variable ? suggestions(groupe as 'entree' | 'fixe' | 'investissement', ops, categories, lignes) : []), [ligne, variable, groupe, ops, categories, lignes])
  const libres = useMemo(() => {
    if (!variable) {
      const type = groupe === 'entree' ? 'revenu' : groupe === 'fixe' ? 'fixe' : 'transfert'
      return categories.filter((c) => c.type === type).sort((a, b) => a.ordre - b.ordre)
    }
    const prises = new Set(lignesDuMois(lignes, mois).filter((l) => l.groupe === 'variable' && l.id !== ligne?.id).map((l) => l.categorieId))
    return categories.filter((c) => c.type === 'depense' && !prises.has(c.id)).sort((a, b) => a.ordre - b.ordre)
  }, [categories, lignes, ligne, variable, groupe, mois])
  const moyenne = variable && categorieId ? moyenneCategorie(categorieId, ops) : null
  const valide = lireMontant(montant) > 0 && (variable ? !!categorieId : nom.trim() !== '')

  const enregistrer = async (e: FormEvent) => {
    e.preventDefault()
    if (!valide) return
    const cat = categories.find((c) => c.id === categorieId)
    const valeurs = {
      groupe,
      nom: variable ? (cat?.nom ?? nom) : nom.trim(),
      montant: lireMontant(montant),
      jour: jour ? Math.min(31, Math.max(1, Number(jour))) : undefined,
      motCle: motCle.trim() || undefined,
      categorieId: categorieId || undefined,
    }
    if (ligne) {
      // La ligne affichée peut porter le montant propre à ce mois : on repart de la ligne enregistrée
      const origine = await db.budget.get(ligne.id)
      if (origine) await modifierLigne(origine, valeurs, mois, portee)
    } else {
      await db.budget.put({
        ...valeurs,
        id: nouvelId(),
        ordre: lignes.length,
        debut: portee === 'tous' ? undefined : mois,
        fin: portee === 'mois' ? mois : undefined,
        updatedAt: Date.now(),
      })
    }
    onFermer()
  }

  return (
    <Panneau titre={`${ligne ? 'Modifier' : 'Ajouter'} · ${GROUPES[groupe].titre}`} ouvert onFermer={onFermer}>
      <form onSubmit={enregistrer} className="flex flex-col gap-4">
        {propositions.length > 0 && (
          <div className="flex flex-col gap-2">
            <span className="text-[13px] text-doux">Trouvé dans tes relevés — touche pour remplir</span>
            <div className="flex flex-wrap gap-2">
              {propositions.map((p) => (
                <button
                  key={p.motCle}
                  type="button"
                  onClick={() => {
                    setNom(p.nom)
                    setMontant(String(p.montant).replace('.', ','))
                    setJour(String(p.jour))
                    setMotCle(p.motCle)
                    if (p.categorieId && libres.some((c) => c.id === p.categorieId)) setCategorieId(p.categorieId)
                  }}
                  className="min-h-9 py-1.5 px-3 rounded-full bg-fond border border-ligne text-[13px] text-left"
                >
                  {p.nom} · {euros(p.montant)}
                  {p.jour ? ` · le ${p.jour}` : ''}
                </button>
              ))}
            </div>
          </div>
        )}

        {variable ? (
          <div className="flex flex-col gap-2">
            <span className="text-[13px] text-doux">Catégorie suivie</span>
            <GrilleCategories categories={libres} choisie={categorieId} onChoisir={(c) => setCategorieId(c.id)} />
          </div>
        ) : (
          <>
            <Champ libelle="Nom">
              <input className={classeSaisie} value={nom} onChange={(e) => setNom(e.target.value)} placeholder={groupe === 'entree' ? 'Salaire' : groupe === 'fixe' ? 'Loyer' : 'Versement PEA'} required />
            </Champ>
            {libres.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-[13px] text-doux">Catégorie</span>
                <div className="flex flex-wrap gap-2">
                  {libres.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={categorieId === c.id}
                      onClick={() => setCategorieId(categorieId === c.id ? '' : c.id)}
                      className="h-10 px-3 rounded-full text-[13px] font-medium border"
                      style={categorieId === c.id ? { background: c.couleur, color: '#0B1120', borderColor: c.couleur } : { borderColor: '#1E293B', color: '#CBD5E1' }}
                    >
                      {c.emoji} {c.nom}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        <div className="grid grid-cols-[1fr_120px] gap-3">
          <Champ libelle="Montant par mois (€)" aide={moyenne != null ? `Tu dépenses en moyenne ${euros(moyenne)} par mois` : undefined}>
            <input className={classeSaisie} inputMode="decimal" value={montant} onChange={(e) => setMontant(e.target.value)} placeholder="0" required />
          </Champ>
          {!variable && (
            <Champ libelle="Jour">
              <input className={classeSaisie} inputMode="numeric" value={jour} onChange={(e) => setJour(e.target.value.replace(/\D/g, ''))} placeholder="5" />
            </Champ>
          )}
        </div>
        {moyenne != null && !montant && (
          <button type="button" onClick={() => setMontant(String(moyenne))} className="self-start -mt-2 text-sm text-menthe underline underline-offset-4 h-9">
            Utiliser {euros(moyenne)}
          </button>
        )}

        {!variable && (
          <Champ libelle="Mot-clé sur le relevé (facultatif)" aide="Pour cocher automatiquement la ligne quand l’opération apparaît sur un relevé.">
            <input className={classeSaisie} value={motCle} onChange={(e) => setMotCle(e.target.value.toUpperCase())} placeholder="ex. LOYER, EDF…" />
          </Champ>
        )}

        <div className="flex flex-col gap-2">
          <span className="text-[13px] text-doux">{ligne ? 'Appliquer le changement à' : 'Ajouter pour'}</span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-fond" role="group" aria-label="Mois concernés">
            {PORTEES.map((p) => (
              <button key={p.cle} type="button" aria-pressed={portee === p.cle} onClick={() => setPortee(p.cle)} className={`min-h-11 px-1.5 py-1 rounded-xl text-[12px] font-semibold leading-tight ${portee === p.cle ? 'bg-carte text-texte' : 'text-doux'}`}>
                {p.nom}
              </button>
            ))}
          </div>
          <span className="text-xs text-doux">
            {portee === 'mois'
              ? `Seulement ${libelleMoisCourt}. Les autres mois ne changent pas.`
              : portee === 'suite'
                ? `À partir de ${libelleMoisCourt}. Les mois précédents gardent l’ancienne valeur.`
                : 'Tous les mois, passés et à venir.'}
          </span>
        </div>
        <Bouton type="submit" disabled={!valide}>
          Enregistrer
        </Bouton>
        {ligne &&
          (confirmer ? (
            <div className="flex flex-col gap-2 p-3 rounded-2xl bg-rouge/10">
              <p className="m-0 text-[13px] text-rouge">
                {portee === 'mois' ? `Retirer cette ligne pour ${libelleMoisCourt} seulement ?` : portee === 'suite' ? `Retirer cette ligne à partir de ${libelleMoisCourt} ?` : 'Supprimer cette ligne pour tous les mois ?'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Bouton variante="secondaire" onClick={() => setConfirmer(false)}>
                  Annuler
                </Bouton>
                <Bouton
                  variante="danger"
                  onClick={async () => {
                    const origine = await db.budget.get(ligne.id)
                    if (origine) await retirerLigne(origine, mois, portee)
                    onFermer()
                  }}
                >
                  Retirer
                </Bouton>
              </div>
            </div>
          ) : (
            <Bouton variante="danger" onClick={() => setConfirmer(true)}>
              Retirer
            </Bouton>
          ))}
      </form>
    </Panneau>
  )
}
