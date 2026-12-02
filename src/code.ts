/**
 * Code de verrouillage (4 ou 6 chiffres).
 * Stocké dans localStorage (donc jamais dans les sauvegardes JSON), sous forme d'empreinte PBKDF2 avec un sel : le code lui-même n'est jamais écrit.
 * C'est un verrou d'écran, pas un chiffrement : les données restent lisibles par quelqu'un qui a accès aux outils du navigateur.
 */

const CLE_CODE = 'patrimoine-code'
const CLE_OUVERTURE = 'patrimoine-code-ouverture'
const CLE_MONTANTS = 'patrimoine-code-montants'
const CLE_ESSAIS = 'patrimoine-code-essais'

/** Au-delà de ce temps hors de l'appli, elle se reverrouille. */
export const DELAI_REVERROUILLAGE_MS = 30_000

interface CodeStocke {
  sel: string
  hash: string
  longueur: number
}

function lire(): CodeStocke | null {
  try {
    const v = localStorage.getItem(CLE_CODE)
    return v ? (JSON.parse(v) as CodeStocke) : null
  } catch {
    return null
  }
}

const hex = (octets: Uint8Array) => [...octets].map((x) => x.toString(16).padStart(2, '0')).join('')
const depuisHex = (h: string) => Uint8Array.from(h.match(/../g) ?? [], (x) => parseInt(x, 16))

async function deriver(code: string, sel: Uint8Array<ArrayBuffer>): Promise<string> {
  const cle = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations: 150_000 }, cle, 256)
  return hex(new Uint8Array(bits))
}

export const aUnCode = () => lire() !== null
export const longueurCode = () => lire()?.longueur ?? 4

export async function definirCode(code: string): Promise<void> {
  const sel = crypto.getRandomValues(new Uint8Array(16))
  const valeur: CodeStocke = { sel: hex(sel), hash: await deriver(code, sel), longueur: code.length }
  localStorage.setItem(CLE_CODE, JSON.stringify(valeur))
  localStorage.removeItem(CLE_ESSAIS)
}

export function retirerCode(): void {
  for (const c of [CLE_CODE, CLE_OUVERTURE, CLE_MONTANTS, CLE_ESSAIS]) localStorage.removeItem(c)
}

// ————— Options —————

export const optionOuverture = () => aUnCode() && localStorage.getItem(CLE_OUVERTURE) !== '0'
export const optionMontants = () => aUnCode() && localStorage.getItem(CLE_MONTANTS) === '1'
export const ecrireOptionOuverture = (v: boolean) => localStorage.setItem(CLE_OUVERTURE, v ? '1' : '0')
export const ecrireOptionMontants = (v: boolean) => localStorage.setItem(CLE_MONTANTS, v ? '1' : '0')

// ————— Vérification, avec temps d'attente après 5 erreurs —————

interface Essais {
  n: number
  jusqua: number
}

function essais(): Essais {
  try {
    return { n: 0, jusqua: 0, ...JSON.parse(localStorage.getItem(CLE_ESSAIS) ?? '{}') }
  } catch {
    return { n: 0, jusqua: 0 }
  }
}

/** Secondes à attendre avant de pouvoir réessayer (0 si on peut saisir). */
export function attenteRestante(): number {
  return Math.max(0, Math.ceil((essais().jusqua - Date.now()) / 1000))
}

export async function verifierCode(code: string): Promise<{ ok: boolean; attente: number }> {
  const attente = attenteRestante()
  if (attente > 0) return { ok: false, attente }
  const c = lire()
  if (!c) return { ok: true, attente: 0 }
  if ((await deriver(code, depuisHex(c.sel) as Uint8Array<ArrayBuffer>)) === c.hash) {
    localStorage.removeItem(CLE_ESSAIS)
    return { ok: true, attente: 0 }
  }
  const n = essais().n + 1
  const pause = n >= 5 ? Math.min(900, 30 * 2 ** (n - 5)) : 0
  localStorage.setItem(CLE_ESSAIS, JSON.stringify({ n, jusqua: pause ? Date.now() + pause * 1000 : 0 }))
  return { ok: false, attente: pause }
}
