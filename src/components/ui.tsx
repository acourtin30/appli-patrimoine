import { useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { IcFermer, IcRetour } from './Icones'

export function Page({ titre, retour, retourVers = '/', action, children }: { titre: ReactNode; retour?: boolean; retourVers?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-center gap-2 min-h-11">
        {retour && (
          <Link to={retourVers} aria-label="Retour" className="w-11 h-11 -ml-2 rounded-full flex items-center justify-center text-doux active:bg-carte">
            <IcRetour />
          </Link>
        )}
        <h1 className="flex-1 font-titre font-bold text-[26px] tracking-tight m-0">{titre}</h1>
        {action}
      </header>
      {children}
    </div>
  )
}

export function Carte({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`bg-carte rounded-3xl p-4 ${className}`}>{children}</section>
}

export function BoutonRond({ libelle, onClick, children }: { libelle: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={libelle} onClick={onClick} className="w-11 h-11 rounded-full bg-carte flex items-center justify-center text-[#CBD5E1] active:bg-ligne">
      {children}
    </button>
  )
}

export function Bouton({
  children,
  onClick,
  variante = 'principal',
  type = 'button',
  disabled,
}: {
  children: ReactNode
  onClick?: () => void
  variante?: 'principal' | 'secondaire' | 'danger'
  type?: 'button' | 'submit'
  disabled?: boolean
}) {
  const styles = {
    principal: 'bg-menthe text-fond',
    secondaire: 'bg-ligne text-texte',
    danger: 'bg-rouge/15 text-rouge',
  }[variante]
  return (
    <button type={type} onClick={onClick} disabled={disabled} className={`h-12 px-5 rounded-2xl font-semibold text-[15px] flex items-center justify-center gap-2 disabled:opacity-40 active:opacity-80 ${styles}`}>
      {children}
    </button>
  )
}

export function Champ({ libelle, children, aide }: { libelle: string; children: ReactNode; aide?: string }) {
  return (
    <label className="flex flex-col gap-1.5 min-w-0">
      <span className="text-[13px] text-doux">{libelle}</span>
      {children}
      {aide && <span className="text-xs text-doux">{aide}</span>}
    </label>
  )
}

export const classeSaisie =
  'h-12 px-4 rounded-2xl bg-fond border border-ligne text-[16px] outline-none focus:border-menthe placeholder:text-slate-500 w-full'

/** Panneau qui monte du bas (téléphone) ou fenêtre centrée (ordi). */
export function Panneau({ titre, ouvert, onFermer, children }: { titre: string; ouvert: boolean; onFermer: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!ouvert) return
    const echap = (e: KeyboardEvent) => e.key === 'Escape' && onFermer()
    window.addEventListener('keydown', echap)
    return () => window.removeEventListener('keydown', echap)
  }, [ouvert, onFermer])
  if (!ouvert) return null
  return (
    <div className="fixed inset-0 z-50 flex items-end min-[900px]:items-center justify-center" role="dialog" aria-modal="true" aria-label={titre}>
      <button type="button" aria-label="Fermer" className="absolute inset-0 bg-black/60" onClick={onFermer} />
      <div className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto overflow-x-hidden overscroll-contain bg-carte border-t min-[900px]:border border-ligne rounded-t-3xl min-[900px]:rounded-3xl p-5 pb-safe">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-titre font-bold text-xl m-0">{titre}</h2>
          <button type="button" aria-label="Fermer" onClick={onFermer} className="w-11 h-11 -mr-2 rounded-full flex items-center justify-center text-doux active:bg-ligne">
            <IcFermer />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Jauge({ valeur, couleur }: { valeur: number; couleur: string }) {
  const v = Math.max(0, Math.min(1, valeur))
  return (
    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden" role="progressbar" aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full" style={{ width: `${v * 100}%`, background: couleur }} />
    </div>
  )
}
