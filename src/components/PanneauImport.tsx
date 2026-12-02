import { useRef, useState } from 'react'
import { apercuImport, appliquerImport, NOMS_SOURCES, type ApercuImport } from '../imports/importer'
import { lireFichier } from '../imports/lireFichier'
import { dateCourte, euros } from '../format'
import { Bouton, Panneau } from './ui'
import { IcImporter } from './Icones'

type Etape = { nom: 'choix' } | { nom: 'lecture' } | { nom: 'apercu'; apercu: ApercuImport; fichier: string } | { nom: 'fini'; texte: string }

export function PanneauImport({ ouvert, onFermer }: { ouvert: boolean; onFermer: () => void }) {
  const [etape, setEtape] = useState<Etape>({ nom: 'choix' })
  const [erreur, setErreur] = useState<string | null>(null)
  const champ = useRef<HTMLInputElement>(null)

  const fermer = () => {
    setEtape({ nom: 'choix' })
    setErreur(null)
    onFermer()
  }

  const choisir = async (f?: File) => {
    if (!f) return
    setErreur(null)
    setEtape({ nom: 'lecture' })
    try {
      const releve = await lireFichier(f)
      if (!releve.operations.length && !releve.soldesLivrets.length && !releve.investissements?.length) throw new Error('Aucune opération trouvée dans ce fichier.')
      setEtape({ nom: 'apercu', apercu: await apercuImport(releve), fichier: f.name })
    } catch (e) {
      setErreur((e as Error).message)
      setEtape({ nom: 'choix' })
    } finally {
      if (champ.current) champ.current.value = ''
    }
  }

  const importer = async (a: ApercuImport) => {
    setEtape({ nom: 'lecture' })
    try {
      const r = await appliquerImport(a.releve)
      const morceaux = [`${r.ajoutees} opération${r.ajoutees > 1 ? 's' : ''} ajoutée${r.ajoutees > 1 ? 's' : ''}`]
      if (r.rapprochees) morceaux.push(`${r.rapprochees} retrouvée${r.rapprochees > 1 ? 's' : ''} aussi dans Dime (comptée${r.rapprochees > 1 ? 's' : ''} une seule fois)`)
      if (a.livrets.length) morceaux.push('livrets mis à jour')
      if (r.investissements) morceaux.push(`${r.investissements} opération${r.investissements > 1 ? 's' : ''} d’investissement (${a.investParEnveloppe.map((x) => x.enveloppe).join(', ')})`)
      setEtape({ nom: 'fini', texte: morceaux.join(', ') + '.' })
    } catch (e) {
      setErreur((e as Error).message)
      setEtape({ nom: 'choix' })
    }
  }

  // Dernier solde connu par livret
  const derniersSoldes = (a: ApercuImport) => {
    const m = new Map<string, ApercuImport['livrets'][number]>()
    for (const l of a.livrets) if (!m.has(l.livret) || m.get(l.livret)!.date < l.date) m.set(l.livret, l)
    return [...m.values()]
  }

  return (
    <Panneau titre="Importer un relevé" ouvert={ouvert} onFermer={fermer}>
      <input ref={champ} type="file" accept=".pdf,.csv,application/pdf,text/csv,text/comma-separated-values" className="hidden" onChange={(e) => choisir(e.target.files?.[0])} />

      {etape.nom === 'choix' && (
        <div className="flex flex-col gap-4">
          <p className="m-0 text-[14px] text-doux leading-relaxed">
            Dépose ton relevé <strong className="text-texte font-semibold">PDF Banque Postale</strong> ou <strong className="text-texte font-semibold">Trade Republic</strong>, ou un <strong className="text-texte font-semibold">export CSV</strong> (Trade Republic, Dime ou trades Kraken). Tout est rangé au bon endroit : dépenses, livrets, PEA, CTO et crypto. Les opérations déjà importées sont ignorées : tu peux réimporter sans risque de doublon.
          </p>
          <Bouton onClick={() => champ.current?.click()}>
            <IcImporter taille={18} /> Choisir un fichier
          </Bouton>
          <p className="m-0 text-xs text-doux">Le fichier est lu sur ton téléphone : il n’est envoyé nulle part.</p>
        </div>
      )}

      {etape.nom === 'lecture' && <p className="m-0 py-8 text-center text-doux" role="status">Lecture en cours…</p>}

      {etape.nom === 'apercu' && (
        <div className="flex flex-col gap-4">
          <div className="text-[13px] text-doux">
            {NOMS_SOURCES[etape.apercu.releve.source]} · {etape.fichier}
            {etape.apercu.du
              ? ` · du ${dateCourte(etape.apercu.du)} au ${dateCourte(etape.apercu.au!)}`
              : etape.apercu.releve.periode && /^\d{4}-\d{2}-\d{2} → \d{4}-\d{2}-\d{2}$/.test(etape.apercu.releve.periode)
                ? ` · du ${dateCourte(etape.apercu.releve.periode.slice(0, 10))} au ${dateCourte(etape.apercu.releve.periode.slice(-10))}`
                : ''}
          </div>
          {etape.apercu.releve.operations.length > 0 ? (
          <div className="grid grid-cols-2 gap-2">
            <Chiffre libelle="Nouvelles opérations" valeur={String(etape.apercu.nouvelles)} couleur="text-menthe" />
            <Chiffre libelle="Déjà importées" valeur={String(etape.apercu.dejaImportees)} couleur="text-doux" />
            <Chiffre libelle="Sorties" valeur={euros(etape.apercu.depenses)} couleur="text-texte" />
            <Chiffre libelle="Entrées" valeur={euros(etape.apercu.revenus)} couleur="text-texte" />
          </div>
          ) : (
            etape.apercu.investissements === 0 &&
            derniersSoldes(etape.apercu).length === 0 && <p className="m-0 text-sm text-doux">Tout ce fichier est déjà importé : rien de nouveau.</p>
          )}
          {etape.apercu.investissements > 0 && (
            <div className="flex flex-col gap-1.5 bg-fond rounded-2xl p-3 text-sm">
              <span className="text-xs text-doux">Investissements (ordres, versements, dividendes)</span>
              {etape.apercu.investParEnveloppe.map((x) => (
                <div key={x.enveloppe} className="flex justify-between">
                  <span>{x.enveloppe}</span>
                  <span className="font-titre font-semibold text-ciel">{x.n}</span>
                </div>
              ))}
            </div>
          )}
          {derniersSoldes(etape.apercu).length > 0 && (
            <div className="flex flex-col gap-1.5 bg-fond rounded-2xl p-3">
              <span className="text-xs text-doux">Livrets mis à jour</span>
              {derniersSoldes(etape.apercu).map((l) => (
                <div key={l.livret} className="flex justify-between text-sm">
                  <span>
                    {l.livret}
                    {l.nouveau && <span className="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-menthe/15 text-menthe">nouveau</span>}
                  </span>
                  <span className="font-titre font-semibold">
                    {euros(l.solde)} <span className="text-doux font-sans font-normal text-xs">au {dateCourte(l.date)}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
          <Bouton disabled={etape.apercu.nouvelles === 0 && etape.apercu.mouvementsLivrets === 0 && etape.apercu.investissements === 0 && derniersSoldes(etape.apercu).length === 0} onClick={() => importer(etape.apercu)}>
            Importer
          </Bouton>
          <Bouton variante="secondaire" onClick={() => setEtape({ nom: 'choix' })}>
            Choisir un autre fichier
          </Bouton>
        </div>
      )}

      {etape.nom === 'fini' && (
        <div className="flex flex-col gap-4">
          <p className="m-0 text-[15px] text-menthe" role="status">{etape.texte}</p>
          <Bouton onClick={() => champ.current?.click()}>Importer un autre fichier</Bouton>
          <Bouton variante="secondaire" onClick={fermer}>
            Fermer
          </Bouton>
        </div>
      )}

      {erreur && <p className="m-0 mt-3 text-sm text-rouge" role="alert">{erreur}</p>}
    </Panneau>
  )
}

function Chiffre({ libelle, valeur, couleur }: { libelle: string; valeur: string; couleur: string }) {
  return (
    <div className="bg-fond rounded-2xl p-3">
      <div className={`font-titre font-bold text-xl ${couleur}`}>{valeur}</div>
      <div className="text-xs text-doux">{libelle}</div>
    </div>
  )
}
