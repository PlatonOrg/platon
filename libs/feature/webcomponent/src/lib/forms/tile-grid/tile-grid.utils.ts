/**
 * Logique pure de la grille à colorier (sans Angular ni DOM), partagée par la vue, le composant et les tests.
 * Une grille est un tableau `rows × cols` d'indices de couleur (0 = case vide).
 */

export type Grid = number[][]

/** Position d'une case : [ligne, colonne], numérotées à partir de 0. */
export type CellPos = [number, number]

export interface TileRules {
  /** Cases non modifiables. */
  fixed: Set<string>
  /** Nombre maximal de cases non vides (0 = illimité). */
  maxSelected: number
}

export const DEFAULT_COLORS = ['transparent', 'var(--brand-color-primary, #1976d2)']

const mod = (n: number, m: number) => ((n % m) + m) % m

/** Entier borné, ou `fallback` si la valeur n'est pas un nombre. */
export function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = Math.round(Number(value))
  if (value === null || value === '' || !Number.isFinite(n)) return fallback
  return Math.max(min, Math.min(max, n))
}

/** Nombre de lignes ou de colonnes, de 1 à 50. */
export function normalizeSize(value: unknown, fallback: number): number {
  return clampInt(value, 1, 50, fallback)
}

/** Palette d'au moins deux couleurs (la première est celle des cases vides). */
export function normalizeColors(colors: unknown): string[] {
  if (!Array.isArray(colors)) return [...DEFAULT_COLORS]
  const list = colors.map((c) => (c == null || c === '' ? 'transparent' : String(c)))
  if (list.length === 0) return [...DEFAULT_COLORS]
  if (list.length === 1) return [list[0], DEFAULT_COLORS[1]]
  return list
}

/**
 * Grille `rows × cols` complétée avec des 0. Les valeurs qui ne sont pas un indice
 * entier de la palette (de 0 à `colorCount - 1`) deviennent 0.
 */
export function normalizeGrid(values: unknown, rows: number, cols: number, colorCount = Infinity): Grid {
  const src = Array.isArray(values) ? values : []
  const grid: Grid = []
  for (let r = 0; r < rows; r++) {
    const line = Array.isArray(src[r]) ? (src[r] as unknown[]) : []
    const row: number[] = []
    for (let c = 0; c < cols; c++) {
      const v = Number(line[c])
      row.push(Number.isInteger(v) && v >= 0 && v < colorCount ? v : 0)
    }
    grid.push(row)
  }
  return grid
}

/** Textes des cases (chaîne vide si absent). */
export function normalizeLabels(labels: unknown, rows: number, cols: number): string[][] {
  const src = Array.isArray(labels) ? labels : []
  const out: string[][] = []
  for (let r = 0; r < rows; r++) {
    const line = Array.isArray(src[r]) ? (src[r] as unknown[]) : []
    const row: string[] = []
    for (let c = 0; c < cols; c++) row.push(line[c] == null ? '' : String(line[c]))
    out.push(row)
  }
  return out
}

/** Clé d'une case, pour les ensembles. */
export const cellKey = (r: number, c: number) => `${r},${c}`

/** Ensemble des cases fixes valides, à partir d'une liste de paires [ligne, colonne]. */
export function fixedSet(fixed: unknown): Set<string> {
  const set = new Set<string>()
  if (!Array.isArray(fixed)) return set
  for (const p of fixed) {
    if (!Array.isArray(p) || p.length < 2) continue
    const r = Number(p[0])
    const c = Number(p[1])
    if (Number.isInteger(r) && Number.isInteger(c)) set.add(cellKey(r, c))
  }
  return set
}

/** Nombre de cases non vides. */
export function countFilled(grid: Grid): number {
  let n = 0
  for (const row of grid) for (const v of row) if (v !== 0) n++
  return n
}

/** Couleur suivante (`direction` = 1) ou précédente (-1) dans le cycle de la palette. */
export function nextColor(current: number, colorCount: number, direction: 1 | -1 = 1): number {
  if (colorCount < 1) return 0
  return mod(current + direction, colorCount)
}

/** Indique si la case peut prendre la couleur `color` (case fixe, limite `maxSelected`). */
export function canSetCell(grid: Grid, r: number, c: number, color: number, rules: TileRules): boolean {
  if (r < 0 || r >= grid.length || c < 0 || c >= grid[r].length) return false
  if (rules.fixed.has(cellKey(r, c))) return false
  const current = grid[r][c]
  if (rules.maxSelected > 0 && current === 0 && color !== 0 && countFilled(grid) >= rules.maxSelected) return false
  return true
}

/** Nouvelle grille où la case a la couleur `color`, ou `null` si c'est refusé ou sans effet. */
export function setCell(grid: Grid, r: number, c: number, color: number, rules: TileRules): Grid | null {
  if (!canSetCell(grid, r, c, color, rules)) return null
  if (grid[r][c] === color) return null
  const next = grid.map((row) => [...row])
  next[r][c] = color
  return next
}

/** Fait passer la case à la couleur suivante ou précédente ; `null` si c'est refusé. */
export function cycleCell(
  grid: Grid,
  r: number,
  c: number,
  direction: 1 | -1,
  colorCount: number,
  rules: TileRules
): Grid | null {
  if (r < 0 || r >= grid.length || c < 0 || c >= grid[r].length) return null
  return setCell(grid, r, c, nextColor(grid[r][c], colorCount, direction), rules)
}

/** Déplacement du focus au clavier, ou `null` si la touche n'est pas gérée. */
export function keyboardNavigate(pos: CellPos, key: string, rows: number, cols: number, ctrl = false): CellPos | null {
  const [r, c] = pos
  const clampPos = (nr: number, nc: number): CellPos => [
    Math.max(0, Math.min(rows - 1, nr)),
    Math.max(0, Math.min(cols - 1, nc)),
  ]
  switch (key) {
    case 'ArrowUp':
      return clampPos(r - 1, c)
    case 'ArrowDown':
      return clampPos(r + 1, c)
    case 'ArrowLeft':
      return clampPos(r, c - 1)
    case 'ArrowRight':
      return clampPos(r, c + 1)
    case 'Home':
      return ctrl ? [0, 0] : clampPos(r, 0)
    case 'End':
      return ctrl ? [rows - 1, cols - 1] : clampPos(r, cols - 1)
    case 'PageUp':
      return clampPos(0, c)
    case 'PageDown':
      return clampPos(rows - 1, c)
    default:
      return null
  }
}

/** Texte lu par les lecteurs d'écran : « Ligne 2, colonne 3, coloriée ». */
export function cellAriaLabel(
  r: number,
  c: number,
  color: number,
  colorCount: number,
  isFixed: boolean,
  text = ''
): string {
  let status: string
  if (color === 0) status = 'vide'
  else if (colorCount > 2) status = `couleur ${color}`
  else status = 'coloriée'
  const parts = [`Ligne ${r + 1}`, `colonne ${c + 1}`]
  if (text) parts.push(`« ${text} »`)
  parts.push(status)
  if (isFixed) parts.push('non modifiable')
  return parts.join(', ')
}

/**
 * Couleur de texte lisible sur un fond donné en `rgb(...)`/`rgba(...)` (forme renvoyée par
 * getComputedStyle) : `'light'` sur un fond sombre, `'dark'` sur un fond clair, `null` si
 * le fond est transparent ou illisible.
 */
export function textToneFor(background: string): 'light' | 'dark' | null {
  const m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(background.trim())
  if (!m) return null
  let alpha = m[4] === undefined ? 1 : parseFloat(m[4])
  if (m[4]?.endsWith('%')) alpha /= 100
  if (alpha < 0.5) return null
  const lin = (v: number) => {
    const s = v / 255
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4)
  }
  const L = 0.2126 * lin(+m[1]) + 0.7152 * lin(+m[2]) + 0.0722 * lin(+m[3])
  // contraste avec le blanc meilleur qu'avec le noir
  return 1.05 / (L + 0.05) > (L + 0.05) / 0.05 ? 'light' : 'dark'
}
