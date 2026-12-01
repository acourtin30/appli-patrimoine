import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { analyserFusion, appliquerFusion, exporterSauvegarde, lireSauvegarde, remplacerTout, type PlanFusion, type Sauvegarde } from '../backup'
import { db, ecrireReglage } from '../db'
import { dateLongue } from '../format'
import { Bouton, Carte, Champ, classeSaisie, Page, Panneau } from '../components/ui'
import { IcExporter, IcImporter } from '../components/Icones'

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
