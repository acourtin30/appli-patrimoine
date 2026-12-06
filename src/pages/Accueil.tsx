import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState, type ComponentType, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { aujourdhui, db } from '../db'
import { bilanEnveloppe, TYPES_ENVELOPPE } from '../invest'
import { dateCourte, pourcent } from '../format'
import { Courbe } from '../components/Courbe'
import { Repartition } from '../components/Repartition'
import { suivre } from '../budget'
import { principalDefini, projeter } from '../objectifs'
import { couleursComptes, emojiCompte, estEpargne } from '../epargne'
import { Montant, useMasque } from '../components/Montant'
import { BoutonRond } from '../components/ui'
import { useAjoutRapide } from '../components/AjoutRapide'
import { IcAlerte, IcImporter, IcBudget, IcCalendrier, IcChevron, IcEpargne, IcInvestir, IcObjectifs, IcOeil, IcOeilBarre, IcPlus, IcReglages, IcSimulation } from '../components/Icones'

const PERIODES = [
  { cle: '1M', jours: 31 },
  { cle: '6M', jours: 183 },
  { cle: '1A', jours: 366 },
  { cle: 'Tout', jours: Infinity },
] as const

const SEPT_JOURS = 7 * 24 * 3600 * 1000

export default function Accueil() {
  const { masque, basculer } = useMasque()
  const { ouvrir: ajouterDepense } = useAjoutRapide()
  const [periode, setPeriode] = useState<(typeof PERIODES)[number]['cle']>('1A')

  const nbScenarios = useLiveQuery(() => db.simulations.filter((s) => !s.deleted).count(), [])
  const comptes = useLiveQuery(() => db.comptes.filter(estEpargne).toArray(), [])
  const depensesMois = useLiveQuery(async () => {
    const mois = aujourdhui().slice(0, 7)
    const transferts = new Set((await db.categories.filter((c) => c.type !== 'depense').toArray()).map((c) => c.id))
    const ops = await db.operations.filter((o) => !o.deleted && !o.fusionneDans && o.date.startsWith(mois) && !transferts.has(o.categorieId)).toArray()
    return {
      total: ops.reduce((a, o) => a - o.montant, 0),
      nb: ops.length,
      existe: (await db.operations.count()) > 0,
    }
  }, [])
  const instantanes = useLiveQuery(
    () =>
      db.instantanes
        .orderBy('date')
        .filter((i) => !i.deleted)
        .toArray(),
    [],
  )
  const budget = useLiveQuery(async () => {
    const lignes = await db.budget.filter((l) => !l.deleted).toArray()
    if (!lignes.length) return null
    const ops = await db.operations.filter((o) => !o.deleted && !o.fusionneDans).toArray()
    return suivre(lignes, ops, await db.categories.toArray(), aujourdhui().slice(0, 7))
  }, [])
  const prenom = useLiveQuery(() => db.reglages.get('prenom'), [])
  const derniereSauvegarde = useLiveQuery(() => db.reglages.get('derniereSauvegarde'), [])

  const invest = useLiveQuery(async () => {
    const enveloppes = (await db.enveloppes.toArray()).filter((e) => !e.deleted)
    const actifs = await db.actifs.toArray()
    const tx = await db.transactions.toArray()
    return enveloppes.sort((a, b) => a.ordre - b.ordre).map((e) => ({ e, b: bilanEnveloppe(e, actifs, tx) }))
  }, [])

  const objectifPrincipal = useLiveQuery(() => db.objectifs.filter((o) => !o.deleted && o.type === 'principal').first(), [])

  const totaux = useMemo(() => {
    const c = comptes ?? []
    const livrets = c.reduce((a, x) => a + x.solde, 0)
    const investissements = (invest ?? []).reduce((a, x) => a + x.b.valeur, 0)
    const investi = (invest ?? []).reduce((a, x) => a + x.b.investi, 0)
    return {
      livrets,
      investissements,
      investi,
      net: livrets + investissements,
    }
  }, [comptes, invest])

  const parts = useMemo(() => {
    const couleurs = couleursComptes(comptes ?? [])
    const p: {
      nom: string
      valeur: number
      couleur: string
      emoji?: string
    }[] = (comptes ?? [])
      .filter((c) => c.solde > 0)
      .sort((a, b) => b.solde - a.solde)
      .map((c) => ({
        nom: c.nom,
        valeur: c.solde,
        couleur: couleurs.get(c.id)!,
        emoji: emojiCompte(c),
      }))
    for (const { e, b } of invest ?? [])
      if (b.valeur > 0)
        p.push({
          nom: e.nom,
          valeur: b.valeur,
          couleur: TYPES_ENVELOPPE[e.type].couleur,
          emoji: TYPES_ENVELOPPE[e.type].emoji,
        })
    return p
  }, [comptes, invest])

  // Variation sur 30 jours : on compare au dernier instantané d'il y a au moins 30 jours (sinon le plus ancien).
  const variation = useMemo(() => {
    const liste = instantanes ?? []
    if (liste.length < 2) return null
    const limite = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString().slice(0, 10)
    const avant = [...liste].reverse().find((i) => i.date <= limite) ?? liste[0]
    const diff = totaux.net - avant.total
    return {
      diff,
      pct: avant.total ? diff / avant.total : 0,
      depuis: avant.date,
    }
  }, [instantanes, totaux.net])

  const pointsCourbe = useMemo(() => {
    const p = PERIODES.find((x) => x.cle === periode)!
    const debut = p.jours === Infinity ? '' : new Date(Date.now() - p.jours * 24 * 3600 * 1000).toISOString().slice(0, 10)
    return (instantanes ?? []).filter((i) => i.date >= debut).map((i) => ({ date: i.date, total: i.total }))
  }, [instantanes, periode])

  if (!comptes) return null

  const nom = (prenom?.valeur as string | undefined)?.trim()
  const dateSauvegarde = derniereSauvegarde?.valeur as number | undefined
  const rappelSauvegarde = (comptes.length > 0 || (invest?.length ?? 0) > 0) && (!dateSauvegarde || Date.now() - dateSauvegarde > SEPT_JOURS)

  return (
    <div className="flex flex-col gap-3.5">
      <header className="flex justify-between items-center">
        <h1 className="m-0 font-titre font-bold text-[26px] tracking-tight">{nom ? `Salut ${nom}` : 'Salut'}</h1>
        <div className="flex gap-2">
          <BoutonRond libelle={masque ? 'Afficher les montants' : 'Masquer les montants'} onClick={basculer}>
            {masque ? <IcOeilBarre taille={20} /> : <IcOeil taille={20} />}
          </BoutonRond>
          <Link to="/reglages" aria-label="Réglages" className="min-[900px]:hidden w-11 h-11 rounded-full bg-carte flex items-center justify-center text-[#CBD5E1] active:bg-ligne">
            <IcReglages taille={20} />
          </Link>
        </div>
      </header>

      {rappelSauvegarde && (
        <Link to="/reglages" className="flex items-center gap-3 rounded-2xl px-4 py-3 bg-ambre/10 text-ambre no-underline">
          <IcAlerte taille={20} />
          <span className="flex-1 text-sm">{dateSauvegarde ? `Dernière sauvegarde le ${dateCourte(dateSauvegarde)}` : 'Aucune sauvegarde pour l’instant'} — pense à en faire une.</span>
          <IcChevron taille={18} />
        </Link>
      )}

      <section className="bg-carte rounded-[28px] px-5 pt-5 pb-3.5 flex flex-col gap-1.5">
        <div className="text-xs text-doux tracking-[0.06em] uppercase">Patrimoine net</div>
        <div className="font-titre font-bold text-[40px] leading-tight tracking-tight">
          <Montant valeur={totaux.net} />
        </div>
        <div className="flex gap-2 items-center min-h-7">
          {variation ? (
            <>
              <span className={`px-2.5 py-1 rounded-full text-[13px] font-semibold ${variation.diff >= 0 ? 'bg-menthe/12 text-menthe' : 'bg-rouge/12 text-rouge'}`}>
                {masque ? '••' : pourcent(variation.pct)}
              </span>
              <span className="text-[13px] text-doux">
                <Montant valeur={variation.diff} signe /> depuis le {dateCourte(variation.depuis)}
              </span>
            </>
          ) : (
            <span className="text-[13px] text-doux">{comptes.length ? 'La courbe se remplira au fil de tes mises à jour.' : 'Ajoute tes comptes d’épargne ou importe un relevé pour commencer.'}</span>
          )}
        </div>

        {pointsCourbe.length >= 2 && !masque && (
          <div className="mt-1">
            <Courbe
              points={pointsCourbe.map((p) => ({
                date: p.date,
                valeur: p.total,
              }))}
              forme="monotone"
              libelle="Patrimoine"
            />
          </div>
        )}

        {(instantanes?.length ?? 0) >= 2 && (
          <div className="flex gap-1.5 mt-1" role="group" aria-label="Période de la courbe">
            {PERIODES.map((p) => (
              <button
                key={p.cle}
                type="button"
                aria-pressed={periode === p.cle}
                onClick={() => setPeriode(p.cle)}
                className={`flex-1 h-8 rounded-[10px] text-xs ${periode === p.cle ? 'bg-ligne text-texte font-semibold' : 'text-doux font-medium'}`}
              >
                {p.cle}
              </button>
            ))}
          </div>
        )}
      </section>

      {parts.length > 0 && <Repartition parts={parts} />}

      <div className="grid grid-cols-2 min-[900px]:grid-cols-3 gap-3">
        <Tuile vers="/epargne" fond="#10262B" couleur="#5EEAD4" doux="#A7C9C4" Icone={IcEpargne} libelle="Épargne">
          <span className="font-titre font-bold text-[22px]">
            <Montant valeur={totaux.livrets} />
          </span>
        </Tuile>
        <Tuile vers="/investissements" fond="#0F2236" couleur="#38BDF8" doux="#A5BFD6" Icone={IcInvestir} libelle="Investissements">
          {invest?.length ? (
            <span className="flex flex-col">
              <span className="font-titre font-bold text-[22px]">
                <Montant valeur={totaux.investissements} />
              </span>
              {totaux.investi > 0 && (
                <span className={`text-xs font-semibold ${totaux.investissements >= totaux.investi ? 'text-menthe' : 'text-rouge'}`}>
                  <Montant valeur={totaux.investissements - totaux.investi} signe />
                </span>
              )}
            </span>
          ) : (
            <span className="text-[13px] text-[#A5BFD6]">Ajoute ton PEA</span>
          )}
        </Tuile>
        <Tuile vers="/depenses" fond="#2B1817" couleur="#FF8A7A" doux="#E7B8B1" Icone={IcBudget} libelle="Dépenses du mois">
          {depensesMois?.existe ? (
            <span className="font-titre font-bold text-[22px]">
              <Montant valeur={depensesMois.total} />
            </span>
          ) : (
            <span className="text-[13px] text-[#E7B8B1]">Importe un relevé</span>
          )}
        </Tuile>
        <Tuile vers="/budget" fond="#2A1525" couleur="#F472B6" doux="#E3B5CC" Icone={IcCalendrier} libelle="Budget du mois">
          {budget ? (
            <span className="flex flex-col">
              <span className="font-titre font-bold text-[22px]">
                <Montant valeur={budget.totaux.marge} signe />
              </span>
              <span className="text-xs text-[#E3B5CC] truncate">
                enveloppes <Montant valeur={budget.depenseVariables} /> / <Montant valeur={budget.totaux.variables} />
              </span>
            </span>
          ) : (
            <span className="text-[13px] text-[#E3B5CC]">Prépare ton mois</span>
          )}
        </Tuile>
        <Tuile vers="/objectifs" fond="#1F1A36" couleur="#A78BFA" doux="#C4B8E8" Icone={IcObjectifs} libelle="Objectifs">
          {principalDefini(objectifPrincipal) ? (
            (() => {
              const p = projeter(objectifPrincipal!, totaux.net, objectifPrincipal!.epargneMensuelle ?? budget?.totaux.investissements ?? 0)
              return (
                <span className="flex flex-col">
                  <span className="font-titre font-bold text-[22px]">
                    {p.progression >= 1
                      ? 'Atteint 🎉'
                      : p.anneeProjetee !== undefined
                        ? p.ageProjete !== undefined
                          ? `${Math.floor(p.ageProjete)} ans`
                          : `En ${Math.ceil(p.anneeProjetee)}`
                        : `${(p.progression * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`}
                  </span>
                  <span className="text-xs text-[#C4B8E8] truncate">{objectifPrincipal!.nom}</span>
                </span>
              )
            })()
          ) : (
            <span className="text-[13px] text-[#C4B8E8]">Fixe ton cap</span>
          )}
        </Tuile>
        <Tuile vers="/simulations" fond="#2B1D14" couleur="#FB923C" doux="#E2C1A6" Icone={IcSimulation} libelle="Simulations">
          {nbScenarios ? (
            <span className="flex flex-col">
              <span className="font-titre font-bold text-[22px]">{nbScenarios}</span>
              <span className="text-xs text-[#E2C1A6] truncate">scénario{nbScenarios > 1 ? 's' : ''} enregistré{nbScenarios > 1 ? 's' : ''}</span>
            </span>
          ) : (
            <span className="text-[13px] text-[#E2C1A6]">PEA, intérêts composés</span>
          )}
        </Tuile>
      </div>

      <Ligne vers="/depenses?importer=1" Icone={IcImporter} titre="Importer un relevé">
        PDF Banque Postale, Trade Republic, export Dime ou Kraken
      </Ligne>

      {/* Raccourci : saisir une dépense dès l'ouverture (même saisie rapide que l'onglet Dépenses) */}
      <button
        type="button"
        onClick={ajouterDepense}
        aria-label="Ajouter une dépense"
        className="fixed right-5 bottom-[calc(96px+env(safe-area-inset-bottom))] min-[900px]:bottom-8 min-[900px]:right-10 z-40 w-16 h-16 rounded-full text-fond shadow-xl shadow-black/50 flex items-center justify-center active:scale-95 transition-transform"
        style={{ background: '#FF8A7A' }}
      >
        <IcPlus taille={30} strokeWidth={2.6} />
      </button>
    </div>
  )
}

function Tuile({
  vers,
  fond,
  couleur,
  doux,
  Icone,
  libelle,
  children,
}: {
  vers: string
  fond: string
  couleur: string
  doux: string
  Icone: ComponentType<{ taille?: number }>
  libelle: string
  children: ReactNode
}) {
  return (
    <Link to={vers} className="rounded-3xl p-4 h-[142px] flex flex-col justify-between no-underline text-texte active:opacity-80" style={{ background: fond }}>
      <span className="w-10 h-10 rounded-[14px] flex items-center justify-center" style={{ background: `${couleur}29`, color: couleur }}>
        <Icone taille={20} />
      </span>
      <span className="flex flex-col gap-0.5">
        <span className="text-[13px]" style={{ color: doux }}>
          {libelle}
        </span>
        {children}
      </span>
    </Link>
  )
}

function Ligne({ vers, Icone, titre, children }: { vers: string; Icone: ComponentType<{ taille?: number }>; titre: string; children: ReactNode }) {
  return (
    <Link to={vers} className="bg-carte rounded-3xl px-4 py-3.5 flex items-center gap-3 no-underline text-texte active:opacity-80">
      <span className="w-10 h-10 rounded-[14px] bg-ligne flex items-center justify-center text-[#CBD5E1]">
        <Icone taille={20} />
      </span>
      <span className="flex-1 flex flex-col gap-0.5 min-w-0">
        <span className="text-sm font-semibold">{titre}</span>
        <span className="text-xs text-doux truncate">{children}</span>
      </span>
      <IcChevron taille={18} className="text-doux" />
    </Link>
  )
}
