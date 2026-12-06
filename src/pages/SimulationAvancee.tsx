import { useDeferredValue, useMemo, useState } from 'react'
import { Area, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { euros } from '../format'
import { Montant, useMasque } from '../components/Montant'
import { Page } from '../components/ui'
import { TuilesChoix } from '../components/TuilesChoix'
import { ActionsScenario, BoutonObjectif, Case, CarteSim, Curseur, Info, lireMesChiffres, ORANGE, PanneauObjectif, PanneauScenario, useScenario } from '../components/Simulation'
import { court, Legende } from './SimulationPea'
import { AV_ABATTEMENT, AVANCE_DEFAUT, FISCALITES, NB_TIRAGES, PLAFOND_VERSEMENTS_PEA, simulerAvance, type Fiscalite, type ModeMarche, type ParamsAvance } from '../simulations'

const GRIS = '#64748B'
const fr = (n: number, max = 1) => n.toLocaleString('fr-FR', { maximumFractionDigits: max })

const MODES: { cle: ModeMarche; emoji: string; nom: string; detail: string }[] = [
  { cle: 'fixe', emoji: '📏', nom: 'Rendement fixe', detail: 'Le même rendement chaque année.' },
  { cle: 'fourchette', emoji: '🎲', nom: 'Fourchette', detail: 'Les marchés montent et descendent.' },
]

export default function SimulationAvancee() {
  const { masque } = useMasque()
  const { params, setParams, scenario, introuvable, modifie, enregistrer, supprimer } = useScenario('avancee', AVANCE_DEFAUT as ParamsAvance & Record<string, number | string | boolean>)
  const [panneau, setPanneau] = useState<'scenario' | 'objectif' | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  // Calcul différé : le curseur reste fluide pendant les 1 000 tirages du mode fourchette.
  const differes = useDeferredValue(params)
  const r = useMemo(() => simulerAvance(differes), [differes])
  const maj = <K extends keyof ParamsAvance>(champ: K) => (v: ParamsAvance[K]) => setParams((p) => ({ ...p, [champ]: v }))
  const fisc = FISCALITES.find((f) => f.cle === params.fiscalite)!
  const coul = fisc.couleur
  const fourchette = params.mode === 'fourchette'

  const mesChiffres = async () => {
    const c = await lireMesChiffres()
    const source: Record<Fiscalite, { valeur: number; nom: string }> = {
      pea: { valeur: c.parType.PEA ?? 0, nom: 'tes PEA' },
      cto: { valeur: c.parType.CTO ?? 0, nom: 'tes comptes-titres' },
      av: { valeur: c.parType.AV ?? 0, nom: 'tes assurances-vie' },
      livret: { valeur: c.livrets, nom: 'ton épargne disponible' },
      aucune: { valeur: c.total, nom: 'tout ton patrimoine' },
    }
    const s = source[params.fiscalite]
    const depart = Math.round(s.valeur)
    const mois = Math.round(c.epargneMensuelle)
    if (!depart && !mois) {
      setInfo('Aucun chiffre trouvé pour cette fiscalité : ajoute tes comptes dans Épargne ou Investissements, ou ton épargne dans Budget.')
      return
    }
    setParams((p) => ({ ...p, depart, versement: mois || p.versement }))
    setInfo(`Repris : ${masque ? '••' : euros(depart)} sur ${s.nom}${mois ? `, ${masque ? '••' : euros(mois)} d’épargne par mois` : ''}. Modifie les curseurs si besoin.`)
  }

  return (
    <Page titre={scenario ? scenario.nom : 'Intérêts composés'} retour retourVers="/simulations">
      {introuvable && <Info texte="Ce scénario n’existe plus : voici une nouvelle simulation." onFermer={() => {}} />}
      {info && <Info texte={info} onFermer={() => setInfo(null)} />}

      <CarteSim>
        <Titre>Épargne</Titre>
        <Curseur libelle="Somme de départ" valeur={params.depart} min={0} max={200000} pas={1000} unite="€" montant onChange={maj('depart')} />
        <Curseur libelle="Versement par mois" valeur={params.versement} min={0} max={5000} pas={10} unite="€" montant onChange={maj('versement')} />
        <Curseur libelle="Hausse des versements" valeur={params.hausse} min={0} max={10} pas={0.5} unite="%/an" onChange={maj('hausse')} aide="Ex. 2 % : tes versements suivent tes augmentations." />
        <Curseur libelle="Durée" valeur={params.duree} min={1} max={50} pas={1} unite="ans" onChange={(v) => maj('duree')(Math.max(1, Math.round(v)))} />
        <Titre>Rendement</Titre>
        <Curseur libelle="Rendement brut par an" valeur={params.rendement} min={0} max={15} pas={0.5} unite="%" onChange={maj('rendement')} />
        <Curseur libelle="Frais annuels" valeur={params.frais} min={0} max={3} pas={0.05} unite="%" onChange={maj('frais')} aide="Frais des ETF (TER), frais de gestion du contrat…" />
        <Curseur libelle="Inflation" valeur={params.inflation} min={0} max={6} pas={0.1} unite="%/an" onChange={maj('inflation')} />
        <ActionsScenario onMesChiffres={mesChiffres} onEnregistrer={() => setPanneau('scenario')} scenario={scenario} modifie={modifie} />
      </CarteSim>

      <CarteSim couleur={coul}>
        <Titre>Fiscalité à la sortie</Titre>
        <TuilesChoix libelle="Fiscalité" options={FISCALITES} choisie={params.fiscalite} onChoisir={maj('fiscalite')} />
        <p className="m-0 text-[13px] text-doux leading-relaxed">{fisc.detail}</p>
        {params.fiscalite === 'av' && <p className="m-0 text-[13px] text-doux">Abattement sur les gains : {euros(params.couple ? AV_ABATTEMENT.couple : AV_ABATTEMENT.seul)}.</p>}
        {params.fiscalite === 'av' && (
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Abattement">
            {[false, true].map((couple) => (
              <button
                key={String(couple)}
                type="button"
                aria-pressed={params.couple === couple}
                onClick={() => maj('couple')(couple)}
                className="h-11 rounded-2xl text-[14px] font-semibold"
                style={{ background: params.couple === couple ? `${coul}55` : '#00000040', outline: params.couple === couple ? `2px solid ${coul}` : 'none' }}
              >
                {couple ? '👫 En couple' : '🙋 Seul'}
              </button>
            ))}
          </div>
        )}
      </CarteSim>

      <CarteSim couleur={ORANGE}>
        <Titre>Marchés</Titre>
        <div className="grid grid-cols-2 gap-2.5" role="group" aria-label="Scénario de marché">
          {MODES.map((m) => (
            <button
              key={m.cle}
              type="button"
              aria-pressed={params.mode === m.cle}
              onClick={() => maj('mode')(m.cle)}
              className="h-[92px] rounded-[22px] flex flex-col items-center justify-center gap-1 px-2 active:scale-95 transition-transform"
              style={{ background: `${ORANGE}${params.mode === m.cle ? '55' : '22'}`, outline: params.mode === m.cle ? `2px solid ${ORANGE}` : 'none' }}
            >
              <span className="text-[26px] leading-none" aria-hidden="true">
                {m.emoji}
              </span>
              <span className="text-[13px] font-semibold">{m.nom}</span>
              <span className="text-[11px] text-doux leading-tight text-center">{m.detail}</span>
            </button>
          ))}
        </div>
        {fourchette && (
          <Curseur
            libelle="Volatilité"
            valeur={params.volatilite}
            min={2}
            max={40}
            pas={1}
            unite="%/an"
            onChange={maj('volatilite')}
            aide="≈ 15 % pour les actions mondiales, 25 % et plus pour un seul pays ou un secteur, 5 % pour un placement prudent."
          />
        )}
      </CarteSim>

      <CarteSim couleur={coul} className="items-center text-center">
        <span className="text-[14px] text-doux">
          Dans {params.duree} an{params.duree > 1 ? 's' : ''}, {fourchette ? 'cas médian, ' : ''}net d’impôts
        </span>
        <span className="font-titre font-bold text-[38px] leading-none" style={{ color: coul }}>
          <Montant valeur={r.net} />
        </span>
        <span className="text-[13px] text-doux">
          soit <Montant valeur={r.reel} /> en euros d’aujourd’hui
        </span>
        {fourchette && (
          <div className="w-full grid grid-cols-3 gap-2 text-left">
            <Case libelle="Pessimiste" couleur="#FCA5A5">
              <Montant valeur={r.pessimiste!} />
            </Case>
            <Case libelle="Médian">
              <Montant valeur={r.net} />
            </Case>
            <Case libelle="Optimiste" couleur="#86EFAC">
              <Montant valeur={r.optimiste!} />
            </Case>
          </div>
        )}
        <div className="w-full grid grid-cols-2 gap-2 text-left">
          <Case libelle="Tu as versé">
            <Montant valeur={r.verse} />
          </Case>
          <Case libelle="Gains nets" couleur={coul}>
            <Montant valeur={r.net - r.verse} />
          </Case>
          <Case libelle="Impôts à la sortie">
            <Montant valeur={r.impots} />
          </Case>
          <Case libelle="Coût des frais" sous={`rendement net ${fr(r.rendementNet, 2)} %`}>
            <Montant valeur={r.coutFrais} />
          </Case>
        </div>
        {fourchette && (
          <p className="m-0 text-[13px] text-doux leading-relaxed">
            Pessimiste : 1 cas sur 10 fait moins bien. Optimiste : 1 cas sur 10 fait mieux. Dans <strong className="text-texte">{fr(r.risquePerte! * 100, 0)} %</strong> des cas, tu finis sous la
            somme versée.
          </p>
        )}
        {r.plafondPeaDepasse && (
          <p className="m-0 text-[13px] text-ambre leading-relaxed">⚠︎ Tes versements dépassent le plafond du PEA ({euros(PLAFOND_VERSEMENTS_PEA)}) : le surplus devrait aller sur une autre enveloppe.</p>
        )}
      </CarteSim>

      {!masque && (
        <CarteSim couleur={coul}>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-doux">
            <Legende couleur={coul} texte={fourchette ? 'Médiane nette' : 'Capital net'} />
            {fourchette && <Legende couleur={`${coul}55`} texte="8 cas sur 10" />}
            <Legende couleur={GRIS} texte="Argent versé" pointille={fourchette} />
          </div>
          <div className="h-[220px] -mx-1" role="img" aria-label={`Évolution du capital sur ${params.duree} ans`}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={r.points} margin={{ top: 6, right: 8, bottom: 0, left: 4 }}>
                <defs>
                  <linearGradient id="degradeAvance" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={coul} stopOpacity={0.45} />
                    <stop offset="100%" stopColor={coul} stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="annee" type="number" domain={[0, 'dataMax']} tick={{ fill: '#94A3B8', fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={(a) => `${a} a`} />
                <YAxis width={50} tick={{ fill: '#94A3B8', fontSize: 11 }} tickLine={false} axisLine={false} tickFormatter={court} />
                <Tooltip
                  contentStyle={{ background: '#0B1120', border: '1px solid #1E293B', borderRadius: 12, fontSize: 12 }}
                  labelStyle={{ color: '#94A3B8' }}
                  labelFormatter={(a) => `Année ${a}`}
                  formatter={(v, n) =>
                    Array.isArray(v)
                      ? [`${euros(Number(v[0]))} – ${euros(Number(v[1]))}`, '8 cas sur 10']
                      : [euros(Number(v)), n === 'net' ? (fourchette ? 'Médiane nette' : 'Capital net') : 'Versé']
                  }
                />
                {fourchette ? (
                  <>
                    <Area dataKey="plage" type="monotone" stroke="none" fill={coul} fillOpacity={0.22} isAnimationActive={false} />
                    <Line dataKey="verse" type="monotone" stroke={GRIS} strokeWidth={1.5} strokeDasharray="4 4" dot={false} isAnimationActive={false} />
                    <Line dataKey="net" type="monotone" stroke={coul} strokeWidth={2.5} dot={false} isAnimationActive={false} />
                  </>
                ) : (
                  <>
                    <Area dataKey="net" type="monotone" stroke={coul} strokeWidth={2.5} fill="url(#degradeAvance)" isAnimationActive={false} />
                    <Area dataKey="verse" type="monotone" stroke="none" fill={GRIS} fillOpacity={0.55} isAnimationActive={false} />
                  </>
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </CarteSim>
      )}

      <CarteSim couleur="#5EEAD4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col gap-1 min-w-0">
            <span className="text-[14px] text-doux">Sur un livret à {fr(params.tauxLivret, 2)} %</span>
            {r.net > r.livret && (
              <span className="text-[13px] text-doux">
                Soit <Montant valeur={r.net - r.livret} /> de moins
              </span>
            )}
          </div>
          <span className="font-titre font-bold text-[22px] text-menthe shrink-0">
            <Montant valeur={r.livret} />
          </span>
        </div>
        <Curseur libelle="Taux du livret" valeur={params.tauxLivret} min={0} max={6} pas={0.1} unite="%" couleur="#5EEAD4" onChange={maj('tauxLivret')} aide="Livret A et LDDS : 1,7 % jusqu’au 31 janvier 2027. Plafond non pris en compte." />
      </CarteSim>

      <BoutonObjectif onClick={() => setPanneau('objectif')} />

      <p className="m-0 text-xs text-doux text-center leading-relaxed px-2">
        Versements en début de mois, rendement capitalisé chaque mois, frais retirés du rendement. Impôts calculés comme si tout était retiré à la fin, aux taux de 2026.
        {params.fiscalite === 'av' ? ' Assurance-vie : supports en unités de compte, un seul retrait total.' : ''}
        {fourchette
          ? ` Fourchette : ${fr(NB_TIRAGES, 0)} trajectoires tirées au hasard, calculées sur ton téléphone. Le cas médian est un peu sous le calcul à rendement fixe : c’est l’effet des années de baisse.`
          : ''}{' '}
        Ce n’est pas un conseil en investissement.
      </p>

      {panneau === 'scenario' && <PanneauScenario scenario={scenario} nomPropose="Mon scénario" onEnregistrer={enregistrer} onSupprimer={supprimer} onFermer={() => setPanneau(null)} />}
      {panneau === 'objectif' && <PanneauObjectif taux={r.rendementNet} epargne={params.versement} onFermer={() => setPanneau(null)} />}
    </Page>
  )
}

function Titre({ children }: { children: string }) {
  return <h2 className="m-0 text-[13px] font-semibold tracking-[0.06em] uppercase text-doux">{children}</h2>
}
