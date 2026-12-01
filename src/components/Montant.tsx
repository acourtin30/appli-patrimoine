import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { euros, eurosCentimes, eurosSigne } from '../format'

interface Ctx {
  masque: boolean
  basculer: () => void
}

const MasqueCtx = createContext<Ctx>({ masque: false, basculer: () => {} })

const CLE = 'patrimoine-masquer-montants'

export function FournisseurMasque({ children }: { children: ReactNode }) {
  const [masque, setMasque] = useState(() => {
    try {
      return localStorage.getItem(CLE) === '1'
    } catch {
      return false
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(CLE, masque ? '1' : '0')
    } catch {
      // stockage indisponible : on garde l'état en mémoire
    }
  }, [masque])
  return <MasqueCtx.Provider value={{ masque, basculer: () => setMasque((m) => !m) }}>{children}</MasqueCtx.Provider>
}

export const useMasque = () => useContext(MasqueCtx)

/** Affiche un montant, ou « •••• € » quand l'utilisateur a masqué les montants. */
export function Montant({ valeur, centimes, signe }: { valeur: number; centimes?: boolean; signe?: boolean }) {
  const { masque } = useMasque()
  if (masque) return <>•••• €</>
  return <>{signe ? eurosSigne(valeur) : centimes ? eurosCentimes(valeur) : euros(valeur)}</>
}
