import { TableauRow, SIGNS, MARKS, ARROWS } from './variation-table.types'
import { isLocked, isSplit, shiftLocks, str } from './variation-table.utils'

export function nextSign(value: string): string {
  return SIGNS[(SIGNS.indexOf(value) + 1) % SIGNS.length]
}

export function nextMark(value: string, forbidden = true): string {
  const cycle = forbidden ? MARKS : ['', '0']
  return cycle[(cycle.indexOf(value) + 1) % cycle.length] ?? ''
}

export function nextArrow(value: string): string {
  return ARROWS[(ARROWS.indexOf(value) + 1) % ARROWS.length]
}

/** La valeur de x d'indice `index` est-elle marquée comme interdite (double barre dans les lignes de variations) ? */
export function isColumnSplit(rows: TableauRow[], index: number): boolean {
  const variations = rows.filter((row) => row.type === 'variation')
  return variations.length > 0 && variations.every((row) => isSplit(row.points[index]))
}

/** Peut-on marquer (ou démarquer) la valeur de x d'indice `index` comme interdite ? Jamais une borne. */
export function canToggleColumn(rows: TableauRow[], index: number): boolean {
  const n = rows[0]?.points.length ?? 0
  return index > 0 && index < n - 1 && rows.some((row) => row.type === 'variation' && !isLocked(row, 'p', index))
}

/**
 * Marque (ou démarque) la valeur de x d'indice `index` comme interdite : double barre dans les
 * lignes de variations et `||` dans les lignes de signes (cases non figées seulement).
 */
export function toggleColumnSplit(rows: TableauRow[], index: number): void {
  const split = !isColumnSplit(rows, index)
  rows.forEach((row) => {
    if (isLocked(row, 'p', index)) return
    if (row.type === 'variation' && isSplit(row.points[index]) !== split) toggleSplit(row, index)
    if (row.type === 'sign') {
      // une marque déjà choisie (0 d'un facteur, par exemple) est conservée
      if (split && row.points[index] === '') row.points[index] = '||'
      else if (!split && row.points[index] === '||') row.points[index] = ''
    }
  })
}

/** Coupe (ou recolle) la case `index` d'une ligne de variations par une double barre. */
export function toggleSplit(row: TableauRow, index: number): void {
  const p = row.points[index]
  row.points[index] = isSplit(p) ? str(p[0]) : [str(p), '']
}

/** Écrit la valeur `text` dans la case `index` (côté `side` si elle est coupée). */
export function setPointText(row: TableauRow, index: number, side: number, text: string): void {
  const p = row.points[index]
  if (isSplit(p)) {
    const copy = [str(p[0]), str(p[1])]
    copy[side] = text
    row.points[index] = copy
  } else {
    row.points[index] = text
  }
}

/** Peut-on ajouter une valeur de x entre les points `index` et `index + 1` ? */
export function canInsert(rows: TableauRow[], index: number, maxPoints: number): boolean {
  const n = rows[0]?.points.length ?? 0
  return (
    index >= 0 && index < n - 1 && n < maxPoints && rows.every((row) => !isLocked(row, 'i', index) || row.type === 'x')
  )
}

/**
 * Ajoute une valeur de x entre les points `index` et `index + 1`. L'intervalle coupé garde son
 * signe (ou sa flèche) de part et d'autre de la nouvelle valeur.
 */
export function insertPoint(rows: TableauRow[], index: number): void {
  rows.forEach((row) => {
    row.points.splice(index + 1, 0, '')
    row.intervals.splice(index + 1, 0, row.type === 'x' ? '' : row.intervals[index] ?? '')
    shiftLocks(row, index, 1)
  })
}

/** Peut-on supprimer la valeur de x d'indice `index` (jamais une borne) ? */
export function canRemove(rows: TableauRow[], index: number, minPoints: number): boolean {
  const n = rows[0]?.points.length ?? 0
  return (
    index > 0 &&
    index < n - 1 &&
    n > Math.max(2, minPoints) &&
    rows.every((row) => !isLocked(row, 'p', index) && !isLocked(row, 'i', index - 1) && !isLocked(row, 'i', index))
  )
}

/** Supprime la valeur de x d'indice `index` : les deux intervalles voisins fusionnent (celui de gauche reste). */
export function removePoint(rows: TableauRow[], index: number): void {
  rows.forEach((row) => {
    row.points.splice(index, 1)
    row.intervals.splice(index, 1)
    shiftLocks(row, index, -1, ['p' + index, 'i' + index])
  })
}
