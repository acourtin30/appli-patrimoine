import { useEffect, useRef, useState } from 'react'
import { attenteRestante } from '../code'

/** Résultat d'une saisie : rien si le code est accepté, sinon un message (et un temps d'attente éventuel en secondes). */
export type RetourCode = { erreur: string; attente?: number } | null

/**
 * Pavé numérique pour saisir un code à 4 ou 6 chiffres.
 * `plein` : écran entier (verrouillage, affichage des montants) ; sinon intégré dans un panneau.
 */
export function SaisieCode({
  titre,
  aide,
  longueur,
  plein,
  onCode,
  onAnnuler,
}: {
  titre: string
  aide?: string
  longueur: number
  plein?: boolean
  onCode: (code: string) => Promise<RetourCode>
  onAnnuler?: () => void
}) {
  const [saisie, setSaisie] = useState('')
  const [erreur, setErreur] = useState<string | null>(null)
  const [attente, setAttente] = useState(attenteRestante)
  const [secoue, setSecoue] = useState(false)
  const enCours = useRef(false)

  useEffect(() => {
    if (attente <= 0) return
    const t = setInterval(() => setAttente(attenteRestante()), 500)
    return () => clearInterval(t)
  }, [attente])

  const bloque = attente > 0

  const valider = async (code: string) => {
    enCours.current = true
    const r = await onCode(code)
    enCours.current = false
    if (!r) return
    setErreur(r.erreur)
    setAttente(r.attente ?? 0)
    setSecoue(true)
    setTimeout(() => {
      setSecoue(false)
      setSaisie('')
    }, 350)
  }

  const taper = (c: string) => {
    if (bloque || enCours.current || secoue) return
    setErreur(null)
    const suite = (saisie + c).slice(0, longueur)
    setSaisie(suite)
    if (suite.length === longueur) void valider(suite)
  }
  const effacer = () => {
    if (!enCours.current && !secoue) setSaisie((s) => s.slice(0, -1))
  }

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) taper(e.key)
      else if (e.key === 'Backspace') effacer()
    }
    window.addEventListener('keydown', touche)
    return () => window.removeEventListener('keydown', touche)
  })

  const pave = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
  const bouton = 'h-16 rounded-full bg-carte text-[26px] font-titre font-semibold active:bg-ligne disabled:opacity-40 transition-colors'

  return (
    <div className={plein ? 'fixed inset-0 z-[80] bg-fond flex flex-col items-center justify-center px-8 pt-safe pb-safe' : 'flex flex-col items-center'} role={plein ? 'dialog' : undefined} aria-modal={plein ? true : undefined} aria-label={titre}>
      <div className="flex flex-col items-center gap-2 text-center">
        <span className="text-[34px]" aria-hidden="true">
          🔒
        </span>
        <h2 className="m-0 font-titre font-bold text-[22px]">{titre}</h2>
        {aide && <p className="m-0 text-[13px] text-doux max-w-[280px] leading-relaxed">{aide}</p>}
      </div>

      <div className={`flex gap-4 my-7 ${secoue ? 'animate-[secousse_0.35s]' : ''}`} aria-label={`${saisie.length} chiffre${saisie.length > 1 ? 's' : ''} sur ${longueur}`} role="img">
        {Array.from({ length: longueur }, (_, i) => (
          <span key={i} className={`w-3.5 h-3.5 rounded-full border-2 transition-colors ${i < saisie.length ? (erreur ? 'bg-rouge border-rouge' : 'bg-menthe border-menthe') : 'border-doux'}`} />
        ))}
      </div>

      <p className="m-0 mb-4 min-h-5 text-[13px] text-rouge text-center" role="status">
        {bloque ? `Trop d’essais : réessaie dans ${attente} s` : erreur}
      </p>

      <div className="grid grid-cols-3 gap-x-5 gap-y-3 w-[260px]">
        {pave.map((c) => (
          <button key={c} type="button" disabled={bloque} onClick={() => taper(c)} className={bouton}>
            {c}
          </button>
        ))}
        {onAnnuler ? (
          <button type="button" onClick={onAnnuler} className="h-16 rounded-full text-[15px] text-doux active:bg-carte">
            Annuler
          </button>
        ) : (
          <span />
        )}
        <button type="button" disabled={bloque} onClick={() => taper('0')} className={bouton}>
          0
        </button>
        <button type="button" onClick={effacer} aria-label="Effacer le dernier chiffre" className="h-16 rounded-full text-[22px] text-doux active:bg-carte">
          ⌫
        </button>
      </div>
    </div>
  )
}
