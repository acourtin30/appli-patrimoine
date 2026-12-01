const eur = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const eurCentimes = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 })
const pct = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' })

/** 48 230 € */
export const euros = (n: number) => eur.format(n)
/** 48 230,45 € */
export const eurosCentimes = (n: number) => eurCentimes.format(n)
/** +1 130 € */
export const eurosSigne = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '') + eur.format(Math.abs(n))
/** +2,4 % (n = 0.024) */
export const pourcent = (n: number) => pct.format(n)

export const dateCourte = (iso: string | number) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })

export const dateLongue = (iso: string | number) =>
  new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

/** Lit « 1 234,56 » ou « 1234.56 » saisi par l'utilisateur. */
export const lireMontant = (s: string) => {
  const n = Number(s.replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}
