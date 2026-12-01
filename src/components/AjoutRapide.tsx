import { useLiveQuery } from 'dexie-react-hooks'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { aujourdhui, db, jourDe, nouvelId, type Categorie } from '../db'
import { enregistrerOperation } from '../imports/importer'
import { IcFermer, IcReglages } from './Icones'
import { GrilleCategories } from './GrilleCategories'

const Ctx = createContext<{ ouvrir: () => void }>({ ouvrir: () => {} })
export const useAjoutRapide = () => useContext(Ctx)

export function FournisseurAjoutRapide({ children }: { children: ReactNode }) {
  const [ouvert, setOuvert] = useState(false)
  return (
    <Ctx.Provider value={{ ouvrir: () => setOuvert(true) }}>
      {children}
      {ouvert && <AjoutRapide onFermer={() => setOuvert(false)} />}
    </Ctx.Provider>
  )
}

const TOUCHES = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0']

const libelleDate = (d: string) => {
  if (d === aujourdhui()) return 'Aujourd’hui'
  const hier = new Date()
  hier.setDate(hier.getDate() - 1)
  if (d === jourDe(hier)) return 'Hier'
  return new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })
}

/** Saisie rapide plein écran : pavé numérique, note, date, puis catégorie. */
function AjoutRapide({ onFermer }: { onFermer: () => void }) {
  const naviguer = useNavigate()
  const [entree, setEntree] = useState(false)
  const [saisie, setSaisie] = useState('0')
  const [note, setNote] = useState('')
  const [noteOuverte, setNoteOuverte] = useState(false)
  const [date, setDate] = useState(aujourdhui())
  const [categorie, setCategorie] = useState<Categorie | null>(null)
  const [grille, setGrille] = useState(false)
  const [enregistre, setEnregistre] = useState(false)

  const categories = useLiveQuery(
    () => db.categories.filter((c) => !c.deleted && c.type === (entree ? 'revenu' : 'depense')).toArray().then((l) => l.sort((a, b) => a.ordre - b.ordre)),
    [entree],
  )

  useEffect(() => {
    const echap = (e: KeyboardEvent) => e.key === 'Escape' && onFermer()
    window.addEventListener('keydown', echap)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', echap)
      document.body.style.overflow = ''
    }
  }, [onFermer])

  const montant = Number(saisie.replace(',', '.')) || 0

  const taper = (t: string) => {
    setSaisie((s) => {
      if (t === ',') return s.includes(',') ? s : s + ','
      const [, dec] = s.split(',')
      if (dec !== undefined && dec.length >= 2) return s
      if (s === '0') return t
      if (s.replace(',', '').length >= 7) return s
      return s + t
    })
  }
  const effacer = () => setSaisie((s) => (s.length <= 1 ? '0' : s.slice(0, -1)))

  const enregistrer = async (cat: Categorie) => {
    if (montant <= 0) return
    await enregistrerOperation({
      id: nouvelId(),
      libelle: note.trim() || cat.nom,
      montant: entree ? montant : -montant,
      date,
      compte: 'Saisie',
      categorieId: cat.id,
      categorieManuelle: true,
    })
    setEnregistre(true)
    setTimeout(onFermer, 450)
  }

  const valider = () => {
    if (montant <= 0) return
    if (categorie) enregistrer(categorie)
    else setGrille(true)
  }

  return (
    <div className="fixed inset-0 z-[60] bg-black flex flex-col pt-safe pb-safe px-5" role="dialog" aria-modal="true" aria-label="Ajouter une opération">
      <div className="flex items-center justify-between gap-3 pt-2">
        <button type="button" aria-label="Fermer" onClick={onFermer} className="w-12 h-12 rounded-full bg-carte flex items-center justify-center">
          <IcFermer />
        </button>
        <div className="flex p-1 rounded-full bg-carte" role="group" aria-label="Sens">
          {[false, true].map((v) => (
            <button
              key={String(v)}
              type="button"
              aria-pressed={entree === v}
              onClick={() => {
                setEntree(v)
                setCategorie(null)
              }}
              className={`h-10 px-5 rounded-full text-[15px] font-semibold ${entree === v ? 'bg-ligne text-texte' : 'text-doux'}`}
            >
              {v ? 'Entrée' : 'Dépense'}
            </button>
          ))}
        </div>
        <span className="w-12" />
      </div>

      <div className="flex-1 flex flex-col items-center justify-center gap-4 min-h-0">
        <div className="relative w-full flex justify-center">
          <output className={`font-titre font-bold tracking-tight leading-none ${saisie.length > 6 ? 'text-[56px]' : 'text-[72px]'} ${montant > 0 ? 'text-texte' : 'text-doux'}`} aria-live="polite">
            {saisie}
            <span className="text-doux ml-1">€</span>
          </output>
          <button type="button" onClick={effacer} aria-label="Effacer le dernier chiffre" className="absolute right-0 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-carte flex items-center justify-center text-doux text-xl">
            ⌫
          </button>
        </div>
        {noteOuverte ? (
          <input
            className="w-full max-w-xs h-11 px-4 rounded-2xl bg-carte text-center text-[16px] outline-none"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note (ex. Carrefour)"
            autoFocus
            onBlur={() => !note && setNoteOuverte(false)}
          />
        ) : (
          <button type="button" onClick={() => setNoteOuverte(true)} className="h-11 px-4 text-doux text-[16px] flex items-center gap-2">
            <span aria-hidden="true">≡</span> {note || 'Note'}
          </button>
        )}
      </div>

      <div className="flex items-center justify-center gap-3 text-[15px] font-semibold text-doux pb-4">
        <label className="relative h-10 px-3 rounded-full flex items-center">
          {libelleDate(date)}
          <input type="date" value={date} max={aujourdhui()} onChange={(e) => e.target.value && setDate(e.target.value)} className="absolute inset-0 opacity-0" aria-label="Date" />
        </label>
        <span aria-hidden="true">·</span>
        <button type="button" onClick={() => setGrille(true)} className="h-10 px-3 rounded-full" style={categorie ? { color: categorie.couleur } : undefined}>
          {categorie ? `${categorie.emoji ?? ''} ${categorie.nom}` : 'Catégorie'}
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2.5 pb-2">
        {TOUCHES.map((t) => (
          <button key={t} type="button" onClick={() => taper(t)} className="h-[62px] rounded-[22px] bg-carte text-[28px] font-medium active:bg-ligne">
            {t}
          </button>
        ))}
        <button
          type="button"
          onClick={valider}
          disabled={montant <= 0}
          aria-label="Valider"
          className="h-[62px] rounded-[22px] bg-texte text-fond text-[28px] font-bold disabled:opacity-30 active:opacity-80"
        >
          ✓
        </button>
      </div>

      {grille && categories && (
        <div className="absolute inset-x-3 bottom-3 rounded-[32px] bg-[#1C2333] border border-ligne p-4 pb-safe shadow-2xl shadow-black max-h-[75vh] overflow-y-auto">
          <div className="flex items-center justify-between mb-3">
            <button type="button" aria-label="Fermer les catégories" onClick={() => setGrille(false)} className="w-11 h-11 rounded-full bg-ligne flex items-center justify-center">
              <IcFermer taille={18} />
            </button>
            <span className="font-titre font-bold text-lg">{entree ? 'Catégorie d’entrée' : 'Catégorie'}</span>
            <button
              type="button"
              aria-label="Gérer les catégories"
              onClick={() => {
                onFermer()
                naviguer('/categories')
              }}
              className="w-11 h-11 rounded-full bg-ligne flex items-center justify-center"
            >
              <IcReglages taille={18} />
            </button>
          </div>
          <GrilleCategories
            categories={categories}
            choisie={categorie?.id}
            onChoisir={(c) => {
              setCategorie(c)
              setGrille(false)
              if (montant > 0) enregistrer(c)
            }}
          />
        </div>
      )}

      {enregistre && (
        <div className="absolute inset-0 bg-black/80 flex items-center justify-center" role="status">
          <span className="font-titre font-bold text-2xl text-menthe">Enregistré ✓</span>
        </div>
      )}
    </div>
  )
}
