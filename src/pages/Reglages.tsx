import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { analyserFusion, appliquerFusion, exporterSauvegarde, lireSauvegarde, remplacerTout, type PlanFusion, type Sauvegarde } from '../backup'
import { db, ecrireReglage } from '../db'
import { dateLongue } from '../format'
import { Bouton, Carte, Champ, classeSaisie, Page, Panneau } from '../components/ui'
import { IcExporter, IcImporter } from '../components/Icones'
import { SaisieCode } from '../components/SaisieCode'
import { aUnCode, definirCode, ecrireOptionMontants, ecrireOptionOuverture, longueurCode, optionMontants, optionOuverture, retirerCode, verifierCode } from '../code'

export default function Reglages() {
  const prenom = useLiveQuery(() => db.reglages.get('prenom'), [])
  const derniere = useLiveQuery(() => db.reglages.get('derniereSauvegarde'), [])
  const [nom, setNom] = useState<string | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null)
  const [importEnCours, setImportEnCours] = useState<{ sauvegarde: Sauvegarde; plan: PlanFusion; fichier: string } | null>(null)
  const [persistant, setPersistant] = useState<boolean | null>(null)
  const champFichier = useRef<HTMLInputElement>(null)

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersistant).catch(() => setPersistant(null))
  }, [])

  const valeurNom = nom ?? ((prenom?.valeur as string | undefined) ?? '')
  const dateDerniere = derniere?.valeur as number | undefined

  const exporter = async () => {
    setMessage(null)
    try {
      const r = await exporterSauvegarde()
      if (r !== 'annule') setMessage({ ok: true, texte: r === 'partage' ? 'Sauvegarde créée et partagée.' : 'Sauvegarde téléchargée.' })
    } catch (e) {
      setMessage({ ok: false, texte: `Échec de la sauvegarde : ${(e as Error).message}` })
    }
  }

  const choisirFichier = async (fichier: File | undefined) => {
    setMessage(null)
    if (!fichier) return
    try {
      const sauvegarde = await lireSauvegarde(fichier)
      const plan = await analyserFusion(sauvegarde)
      setImportEnCours({ sauvegarde, plan, fichier: fichier.name })
    } catch (e) {
      setMessage({ ok: false, texte: (e as Error).message })
    } finally {
      if (champFichier.current) champFichier.current.value = ''
    }
  }

  return (
    <Page titre="Réglages" retour>
      <Carte className="flex flex-col gap-3">
        <Champ libelle="Ton prénom (pour l’accueil)">
          <input
            className={classeSaisie}
            value={valeurNom}
            onChange={(e) => setNom(e.target.value)}
            onBlur={() => nom !== null && ecrireReglage('prenom', nom.trim())}
            placeholder="Alex"
            autoComplete="given-name"
          />
        </Champ>
      </Carte>

      <Carte className="flex flex-col gap-3">
        <div>
          <h2 className="m-0 font-titre font-bold text-lg">Sauvegardes</h2>
          <p className="m-0 mt-1 text-[13px] text-doux leading-relaxed">
            Tes données sont uniquement sur cet appareil. Exporte une sauvegarde pour les garder en sécurité ou les envoyer sur un autre appareil (iCloud, AirDrop, mail).
          </p>
        </div>
        <p className="m-0 text-sm">
          Dernière sauvegarde : <strong className="font-semibold">{dateDerniere ? dateLongue(dateDerniere) : 'jamais'}</strong>
        </p>
        <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-2">
          <Bouton onClick={exporter}>
            <IcExporter taille={18} /> Exporter
          </Bouton>
          <Bouton variante="secondaire" onClick={() => champFichier.current?.click()}>
            <IcImporter taille={18} /> Importer
          </Bouton>
        </div>
        <input ref={champFichier} type="file" accept="application/json,.json" className="hidden" onChange={(e) => choisirFichier(e.target.files?.[0])} />
        {message && <p className={`m-0 text-sm ${message.ok ? 'text-menthe' : 'text-rouge'}`} role="status">{message.texte}</p>}
      </Carte>

      <CarteSecurite />

      <Carte className="flex flex-col gap-1.5">
        <h2 className="m-0 font-titre font-bold text-lg">Stockage</h2>
        <p className="m-0 text-[13px] text-doux leading-relaxed">
          {persistant === true
            ? 'Stockage protégé : le téléphone ne supprimera pas tes données pour faire de la place.'
            : 'Stockage standard. Garde des sauvegardes régulières : supprimer l’appli de l’écran d’accueil efface ses données.'}
        </p>
      </Carte>

      <p className="m-0 text-xs text-doux px-1">Mon patrimoine · version 0.1 · aucune donnée envoyée sur Internet.</p>

      {importEnCours && (
        <PanneauImport
          {...importEnCours}
          onFermer={() => setImportEnCours(null)}
          onTermine={(texte) => {
            setImportEnCours(null)
            setMessage({ ok: true, texte })
          }}
        />
      )}
    </Page>
  )
}

function PanneauImport({
  sauvegarde,
  plan,
  fichier,
  onFermer,
  onTermine,
}: {
  sauvegarde: Sauvegarde
  plan: PlanFusion
  fichier: string
  onFermer: () => void
  onTermine: (texte: string) => void
}) {
  const [confirmerRemplacement, setConfirmerRemplacement] = useState(false)
  const { ajoutes, misAJour, inchanges } = plan.total
  const rienANouveau = ajoutes + misAJour === 0

  return (
    <Panneau titre="Importer une sauvegarde" ouvert onFermer={onFermer}>
      <div className="flex flex-col gap-4">
        <p className="m-0 text-[13px] text-doux">
          {fichier} · créée le {dateLongue(sauvegarde.exporteLe)}
        </p>
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            ['Ajoutés', ajoutes, 'text-menthe'],
            ['Mis à jour', misAJour, 'text-ciel'],
            ['Inchangés', inchanges, 'text-doux'],
          ].map(([l, n, c]) => (
            <div key={l as string} className="bg-fond rounded-2xl py-3">
              <div className={`font-titre font-bold text-2xl ${c}`}>{n}</div>
              <div className="text-xs text-doux">{l}</div>
            </div>
          ))}
        </div>
        <p className="m-0 text-[13px] text-doux leading-relaxed">
          <strong className="text-texte font-semibold">Fusionner</strong> garde, pour chaque élément, la version la plus récente entre cet appareil et la sauvegarde. Rien n’est perdu.
        </p>
        <Bouton
          disabled={rienANouveau}
          onClick={async () => {
            await appliquerFusion(plan)
            onTermine(`Fusion terminée : ${ajoutes} ajouté(s), ${misAJour} mis à jour.`)
          }}
        >
          {rienANouveau ? 'Déjà à jour' : 'Fusionner'}
        </Bouton>
        {confirmerRemplacement ? (
          <div className="flex flex-col gap-2 p-3 rounded-2xl bg-rouge/10">
            <p className="m-0 text-[13px] text-rouge">Toutes les données de cet appareil seront remplacées par celles de la sauvegarde. Continuer ?</p>
            <div className="grid grid-cols-2 gap-2">
              <Bouton variante="secondaire" onClick={() => setConfirmerRemplacement(false)}>
                Annuler
              </Bouton>
              <Bouton
                variante="danger"
                onClick={async () => {
                  await remplacerTout(sauvegarde)
                  onTermine('Données remplacées par la sauvegarde.')
                }}
              >
                Remplacer
              </Bouton>
            </div>
          </div>
        ) : (
          <Bouton variante="secondaire" onClick={() => setConfirmerRemplacement(true)}>
            Remplacer tout (restauration)
          </Bouton>
        )}
      </div>
    </Panneau>
  )
}

// ————— Sécurité : code de verrouillage —————

type ActionCode = { type: 'definir' } | { type: 'changer' } | { type: 'retirer' } | { type: 'option'; cle: 'ouverture' | 'montants' }

function Interrupteur({ actif, libelle, aide, onClick }: { actif: boolean; libelle: string; aide: string; onClick: () => void }) {
  return (
    <button type="button" role="switch" aria-checked={actif} onClick={onClick} className="flex items-center gap-3 text-left py-1">
      <span className="flex-1 flex flex-col">
        <span className="text-[15px]">{libelle}</span>
        <span className="text-xs text-doux">{aide}</span>
      </span>
      <span className={`w-12 h-7 rounded-full p-0.5 transition-colors shrink-0 ${actif ? 'bg-menthe' : 'bg-ligne'}`}>
        <span className={`block w-6 h-6 rounded-full bg-white transition-transform ${actif ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  )
}

function CarteSecurite() {
  const [version, setVersion] = useState(0)
  const [action, setAction] = useState<ActionCode | null>(null)
  void version
  const code = aUnCode()
  const maj = () => setVersion((v) => v + 1)

  return (
    <Carte className="flex flex-col gap-3">
      <div>
        <h2 className="m-0 font-titre font-bold text-lg">Sécurité</h2>
        <p className="m-0 mt-1 text-[13px] text-doux leading-relaxed">
          {code
            ? 'Un code protège l’appli sur cet appareil. Il n’est jamais envoyé ni inclus dans les sauvegardes.'
            : 'Ajoute un code à 4 ou 6 chiffres pour ouvrir l’appli, ou pour afficher les montants masqués.'}
        </p>
      </div>
      {code ? (
        <>
          <Interrupteur actif={optionOuverture()} libelle="Code à l’ouverture" aide="Redemandé après 30 s hors de l’appli" onClick={() => (optionOuverture() ? setAction({ type: 'option', cle: 'ouverture' }) : (ecrireOptionOuverture(true), maj()))} />
          <Interrupteur actif={optionMontants()} libelle="Code pour afficher les montants" aide="L’appli s’ouvre montants masqués (👁️ sur l’accueil)" onClick={() => (optionMontants() ? setAction({ type: 'option', cle: 'montants' }) : (ecrireOptionMontants(true), maj()))} />
          <div className="grid grid-cols-2 gap-2">
            <Bouton variante="secondaire" onClick={() => setAction({ type: 'changer' })}>
              Changer le code
            </Bouton>
            <Bouton variante="danger" onClick={() => setAction({ type: 'retirer' })}>
              Retirer
            </Bouton>
          </div>
        </>
      ) : (
        <Bouton onClick={() => setAction({ type: 'definir' })}>Définir un code</Bouton>
      )}
      {action && (
        <PanneauCode
          action={action}
          onFermer={() => setAction(null)}
          onTermine={() => {
            setAction(null)
            maj()
          }}
        />
      )}
    </Carte>
  )
}

function PanneauCode({ action, onFermer, onTermine }: { action: ActionCode; onFermer: () => void; onTermine: () => void }) {
  // Étapes : vérifier le code actuel (sauf à la création), puis (création / changement) saisir et confirmer le nouveau.
  const creation = action.type === 'definir' || action.type === 'changer'
  const [etape, setEtape] = useState<'longueur' | 'actuel' | 'nouveau' | 'confirmer'>(action.type === 'definir' ? 'longueur' : 'actuel')
  const [longueur, setLongueur] = useState(action.type === 'changer' ? longueurCode() : 4)
  const [premier, setPremier] = useState('')

  const titre = { definir: 'Définir un code', changer: 'Changer le code', retirer: 'Retirer le code', option: 'Désactiver cette protection' }[action.type]

  const appliquerOption = () => {
    if (action.type === 'retirer') retirerCode()
    else if (action.type === 'option') (action.cle === 'ouverture' ? ecrireOptionOuverture : ecrireOptionMontants)(false)
    onTermine()
  }

  return (
    <Panneau titre={titre} ouvert onFermer={onFermer}>
      {etape === 'longueur' && (
        <div className="flex flex-col gap-4">
          <p className="m-0 text-[13px] text-doux leading-relaxed">
            Choisis la longueur du code. Si tu l’oublies, la seule issue est de supprimer l’appli de l’écran d’accueil, ce qui efface toutes les données : pense à faire une sauvegarde (Exporter) avant.
          </p>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-fond" role="group" aria-label="Longueur du code">
            {[4, 6].map((n) => (
              <button key={n} type="button" aria-pressed={longueur === n} onClick={() => setLongueur(n)} className={`h-11 rounded-xl text-[14px] font-semibold ${longueur === n ? 'bg-carte text-texte' : 'text-doux'}`}>
                {n} chiffres
              </button>
            ))}
          </div>
          <Bouton onClick={() => setEtape('nouveau')}>Continuer</Bouton>
        </div>
      )}
      {etape === 'actuel' && (
        <SaisieCode
          titre="Code actuel"
          longueur={longueurCode()}
          onCode={async (c) => {
            const r = await verifierCode(c)
            if (!r.ok) return { erreur: 'Code incorrect', attente: r.attente }
            if (creation) setEtape(action.type === 'changer' ? 'longueur' : 'nouveau')
            else appliquerOption()
            return null
          }}
        />
      )}
      {etape === 'nouveau' && (
        <SaisieCode
          key="nouveau"
          titre="Nouveau code"
          aide={`${longueur} chiffres`}
          longueur={longueur}
          onCode={async (c) => {
            setPremier(c)
            setEtape('confirmer')
            return null
          }}
        />
      )}
      {etape === 'confirmer' && (
        <SaisieCode
          key="confirmer"
          titre="Confirme le code"
          aide="Saisis-le une seconde fois."
          longueur={longueur}
          onCode={async (c) => {
            if (c !== premier) {
              setPremier('')
              setTimeout(() => setEtape('nouveau'), 600)
              return { erreur: 'Les deux codes sont différents' }
            }
            await definirCode(c)
            if (action.type === 'definir') ecrireOptionOuverture(true)
            onTermine()
            return null
          }}
        />
      )}
    </Panneau>
  )
}
