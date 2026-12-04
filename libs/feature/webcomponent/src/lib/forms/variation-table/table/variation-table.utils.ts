/**
 * Logique du composant wc-variation-table, indépendante d'Angular (testable seule).
 *
 * Un tableau compte n « points » (les valeurs de x, bornes comprises) et n - 1 « intervalles ».
 * Chaque ligne a donc `points` (n cases) et `intervals` (n - 1 cases) :
 *
 * | type        | points                                              | intervals                       |
 * |-------------|-----------------------------------------------------|---------------------------------|
 * | `x`         | valeurs de x (LaTeX)                                | inutilisés                      |
 * | `sign`      | `''`, `'0'` ou `'\|\|'` (valeur interdite)          | `''`, `'+'` ou `'-'`            |
 * | `variation` | valeur (LaTeX) ou `[gauche, droite]` (double barre) | `''`, `'up'`, `'down'`, `'const'` |
 */

import { TableauPoint, TableauRow } from './variation-table.types'

export const str = (v: unknown): string => (v == null ? '' : String(v))

export function pick(value: unknown, allowed: string[], aliases: Record<string, string> = {}): string {
  const v = str(value).trim()
  const w = aliases[v] ?? v
  return allowed.includes(w) ? w : ''
}

export function fit<T>(list: T[] | undefined, length: number, filler: () => T): T[] {
  const out = Array.isArray(list) ? list.slice(0, length) : []
  while (out.length < length) out.push(filler())
  return out
}

/** Une case « point » d'une ligne de variations est-elle coupée par une double barre ? */
export function isSplit(point: TableauPoint | undefined): point is string[] {
  return Array.isArray(point)
}

/** Texte (LaTeX) d'une case, ou de l'un de ses deux côtés (0 : gauche, 1 : droite). */
export function pointText(point: TableauPoint | undefined, side = 0): string {
  return Array.isArray(point) ? str(point[side]) : side === 0 ? str(point) : ''
}

export function shiftLocks(row: TableauRow, from: number, delta: number, drop?: string[]): void {
  if (!Array.isArray(row.locked)) return
  row.locked = row.locked
    .filter((id) => !drop?.includes(id))
    .map((id) => {
      const kind = id[0]
      const k = Number(id.slice(1))
      return k > from ? kind + (k + delta) : id
    })
}

/** Nombre de cases que l'élève doit remplir et qui sont encore vides. */
export function emptyCells(rows: TableauRow[], values = true): number {
  let count = 0
  rows.forEach((row) => {
    row.points.forEach((p, i) => {
      if (isLocked(row, 'p', i)) return
      if (row.type === 'x' && !pointText(p).trim()) count++
      if (row.type === 'variation' && values) {
        if (isSplit(p)) count += [0, 1].filter((s) => !pointText(p, s).trim()).length
        else if (!pointText(p).trim()) count++
      }
    })
    if (row.type !== 'x') row.intervals.forEach((v, i) => (!v && !isLocked(row, 'i', i) ? count++ : 0))
  })
  return count
}

/** Libellé lisible (lecteur d'écran) d'une case. */
export function describeCell(row: TableauRow, kind: 'p' | 'i', index: number): string {
  const what = kind === 'p' ? `valeur n° ${index + 1}` : `intervalle n° ${index + 1}`
  if (row.type === 'sign') {
    const v = kind === 'p' ? row.points[index] : row.intervals[index]
    const name = { '': 'vide', '0': 'zéro', '||': 'valeur interdite', '+': 'positif', '-': 'négatif' }[str(v)] ?? 'vide'
    return `${row.label}, ${what} : ${name}. Cliquer pour changer.`
  }
  if (row.type === 'variation' && kind === 'i') {
    const name =
      { '': 'à choisir', up: 'croissante', down: 'décroissante', const: 'constante' }[row.intervals[index]] ?? ''
    return `${row.label}, ${what} : ${name}. Cliquer pour changer.`
  }
  return `${row.label}, ${what}`
}

/** La case `kind` (`'p'` : point, `'i'` : intervalle) d'indice `index` est-elle figée ? */
export function isLocked(row: TableauRow, kind: 'p' | 'i', index: number): boolean {
  return row.locked === true || (Array.isArray(row.locked) && row.locked.includes(kind + index))
}
