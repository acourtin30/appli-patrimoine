import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { euros, eurosCentimes, eurosSigne } from '../format'
import { aUnCode, DELAI_REVERROUILLAGE_MS, longueurCode, optionMontants, verifierCode } from '../code'
import { SaisieCode } from './SaisieCode'

interface Ctx {
  masque: boolean
  basculer: () => void
}

const MasqueCtx = createContext<Ctx>({ masque: false, basculer: () => {} })

const CLE = 'patrimoine-masquer-montants'

export function FournisseurMasque({ children }: { children: ReactNode }) {
  // Avec « code pour afficher les montants », l'appli s'ouvre toujours montants masqués.
  const [masque, setMasque] = useState(() => {
    if (optionMontants()) return true
    try {
      return localStorage.getItem(CLE) === '1'
    } catch {
      return false
    }
  })
  const [demande, setDemande] = useState(false)
  const parti = useRef<number | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(CLE, masque ? '1' : '0')
    } catch {
      // stockage indisponible : on garde l'état en mémoire
    }
  }, [masque])

  // Après un moment hors de l'appli, les montants se re-masquent.
  useEffect(() => {
    const changement = () => {
      if (document.visibilityState === 'hidden') parti.current = Date.now()
      else if (parti.current !== null) {
        if (Date.now() - parti.current > DELAI_REVERROUILLAGE_MS && optionMontants()) setMasque(true)
        parti.current = null
      }
    }
    document.addEventListener('visibilitychange', changement)
    return () => document.removeEventListener('visibilitychange', changement)
  }, [])

  const basculer = () => {
    if (masque && aUnCode() && optionMontants()) setDemande(true)
    else setMasque((m) => !m)
  }

  return (
    <MasqueCtx.Provider value={{ masque, basculer }}>
      {children}
      {demande && (
        <SaisieCode
          plein
          titre="Afficher les montants"
          aide="Saisis ton code."
          longueur={longueurCode()}
          onAnnuler={() => setDemande(false)}
          onCode={async (code) => {
            const r = await verifierCode(code)
            if (r.ok) {
              setMasque(false)
              setDemande(false)
              return null
            }
            return { erreur: 'Code incorrect', attente: r.attente }
          }}
        />
      )}
    </MasqueCtx.Provider>
  )
}

export const useMasque = () => useContext(MasqueCtx)

/** Affiche un montant, ou « •••• € » quand l'utilisateur a masqué les montants. */
export function Montant({ valeur, centimes, signe }: { valeur: number; centimes?: boolean; signe?: boolean }) {
  const { masque } = useMasque()
  if (masque) return <>•••• €</>
  return <>{signe ? eurosSigne(valeur) : centimes ? eurosCentimes(valeur) : euros(valeur)}</>
}
