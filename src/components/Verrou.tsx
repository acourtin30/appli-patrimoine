import { useEffect, useRef, useState, type ReactNode } from 'react'
import { aUnCode, DELAI_REVERROUILLAGE_MS, longueurCode, optionOuverture, verifierCode } from '../code'
import { SaisieCode } from './SaisieCode'

/** Verrouille l'appli à l'ouverture (et après un moment hors de l'appli) quand un code est défini. Tant qu'elle est verrouillée, rien n'est affiché. */
export function Verrou({ children }: { children: ReactNode }) {
  const [verrouille, setVerrouille] = useState(() => optionOuverture())
  const parti = useRef<number | null>(null)

  useEffect(() => {
    const changement = () => {
      if (document.visibilityState === 'hidden') {
        parti.current = Date.now()
      } else if (parti.current !== null) {
        if (Date.now() - parti.current > DELAI_REVERROUILLAGE_MS && optionOuverture()) setVerrouille(true)
        parti.current = null
      }
    }
    document.addEventListener('visibilitychange', changement)
    return () => document.removeEventListener('visibilitychange', changement)
  }, [])

  if (verrouille && aUnCode()) {
    return (
      <SaisieCode
        plein
        titre="Mon patrimoine"
        aide="Saisis ton code pour ouvrir l’appli."
        longueur={longueurCode()}
        onCode={async (code) => {
          const r = await verifierCode(code)
          if (r.ok) {
            setVerrouille(false)
            return null
          }
          return { erreur: 'Code incorrect', attente: r.attente }
        }}
      />
    )
  }
  return <>{children}</>
}
