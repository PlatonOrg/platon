/**
 * Logique pure du puzzle (sans Angular ni DOM), partagée par la vue, le composant et les tests.
 * Les positions et les morceaux sont numérotés à partir de 0, ligne par ligne (de gauche à droite, de haut en bas).
 * `order[position]` est le numéro du morceau placé à cette position ; le puzzle est résolu quand `order[i] === i`.
 */

/** Nombre de lignes ou de colonnes, ramené à un entier de 1 à 12. */
export function normalizeSize(value: unknown, fallback = 3): number {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n) || n < 1) return fallback
  return Math.min(12, n)
}

/** Ordre identité (puzzle non mélangé) de `n` morceaux. */
export function identityOrder(n: number): number[] {
  return Array.from({ length: Math.max(0, n) }, (_, i) => i)
}

/**
 * Répare un ordre invalide en permutation de 0..n-1 :
 * les valeurs valides (entiers dans les bornes, première occurrence) restent à leur position,
 * les cases restantes (doublon, hors bornes, non entier, manquante) reçoivent les morceaux absents, par ordre croissant.
 * Un tableau vide (ou absent) donne l'identité.
 */
export function normalizeOrder(order: unknown, n: number): number[] {
  const size = Math.max(0, Math.floor(n))
  const source = Array.isArray(order) ? order : []
  const result: (number | null)[] = new Array(size).fill(null)
  const used = new Set<number>()
  for (let i = 0; i < size; i++) {
    const v = Number(source[i])
    if (source[i] !== null && source[i] !== '' && Number.isInteger(v) && v >= 0 && v < size && !used.has(v)) {
      result[i] = v
      used.add(v)
    }
  }
  const missing = identityOrder(size).filter((v) => !used.has(v))
  return result.map((v) => (v === null ? (missing.shift() as number) : v))
}

/** Indique si `order` est une permutation valide de 0..n-1. */
export function isValidOrder(order: unknown, n: number): boolean {
  if (!Array.isArray(order) || order.length !== n) return false
  const seen = new Set<number>()
  return order.every((v) => Number.isInteger(v) && v >= 0 && v < n && !seen.has(v) && !!seen.add(v))
}

/** Nouvel ordre après l'échange des morceaux placés aux positions `a` et `b` (l'ordre donné n'est pas modifié). */
export function swap(order: readonly number[], a: number, b: number): number[] {
  const next = order.slice()
  if (a < 0 || b < 0 || a >= next.length || b >= next.length || a === b) return next
  const tmp = next[a]
  next[a] = next[b]
  next[b] = tmp
  return next
}

/** Le puzzle est résolu quand chaque morceau est à sa place (`order[i] === i`). */
export function isSolved(order: readonly number[]): boolean {
  return order.length > 0 && order.every((v, i) => v === i)
}

/**
 * Nouvelle position du focus après une touche de navigation dans la grille, ou `null` si la touche n'est pas gérée.
 * Flèches : case voisine (sans sortir de la grille) ; Début / Fin : début / fin de la ligne ;
 * Ctrl+Début / Ctrl+Fin : première / dernière case.
 */
export function moveFocus(index: number, key: string, rows: number, cols: number, ctrl = false): number | null {
  const n = rows * cols
  const i = Math.min(Math.max(0, index), n - 1)
  const r = Math.floor(i / cols)
  const c = i % cols
  switch (key) {
    case 'ArrowLeft':
      return c > 0 ? i - 1 : i
    case 'ArrowRight':
      return c < cols - 1 ? i + 1 : i
    case 'ArrowUp':
      return r > 0 ? i - cols : i
    case 'ArrowDown':
      return r < rows - 1 ? i + cols : i
    case 'Home':
      return ctrl ? 0 : r * cols
    case 'End':
      return ctrl ? n - 1 : r * cols + cols - 1
    default:
      return null
  }
}

/**
 * Taille et position CSS du fond d'un morceau d'image : l'image entière est étirée sur `cols` × `rows` morceaux,
 * et le morceau `piece` en montre la portion (ligne, colonne) correspondante. Les pourcentages ne dépendent pas
 * de la taille en pixels des cases.
 */
export function backgroundFor(piece: number, rows: number, cols: number): { size: string; position: string } {
  const r = Math.floor(piece / cols)
  const c = piece % cols
  const x = cols > 1 ? (c / (cols - 1)) * 100 : 0
  const y = rows > 1 ? (r / (rows - 1)) * 100 : 0
  const fmt = (v: number) => `${Math.round(v * 1000) / 1000}%`
  return { size: `${cols * 100}% ${rows * 100}%`, position: `${fmt(x)} ${fmt(y)}` }
}

/**
 * Hauteur totale (px) du puzzle : `height` si elle est donnée (> 0), sinon déduite du rapport d'aspect de l'image,
 * sinon `null` (hauteur automatique, par exemple pour un puzzle de textes).
 */
export function puzzleHeight(
  width: number,
  height: unknown,
  naturalWidth?: number,
  naturalHeight?: number
): number | null {
  const h = Number(height)
  if (Number.isFinite(h) && h > 0) return h
  if (naturalWidth && naturalHeight && naturalWidth > 0 && naturalHeight > 0) {
    return Math.round((width * naturalHeight) / naturalWidth)
  }
  return null
}

/** Texte lu par les lecteurs d'écran pour une case : « Position 4 : morceau 7 » ou « Position 4 : <texte> ». */
export function cellLabel(position: number, piece: number, text?: string): string {
  const content = text !== undefined && text !== '' ? text : `morceau ${piece + 1}`
  return `Position ${position + 1} : ${content}`
}
