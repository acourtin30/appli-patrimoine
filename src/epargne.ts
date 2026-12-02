/** Emoji d'un livret, déduit de son nom (comme les emojis des enveloppes d'investissement). */
export function emojiLivret(nom: string): string {
  const n = nom
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
  if (/\blep\b|populaire/.test(n)) return '🤝'
  if (/\bldds?\b|durable|solidaire/.test(n)) return '🌱'
  if (/\bpel\b|\bcel\b|epargne logement/.test(n)) return '🏠'
  if (/jeune/.test(n)) return '🎒'
  if (/livret a\b/.test(n)) return '💶'
  return '🐷'
}
