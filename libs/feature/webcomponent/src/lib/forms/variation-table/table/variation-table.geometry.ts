import { TableauLevel, TableauArrow, TableauRow } from './variation-table.types'
import { isSplit } from './variation-table.utils'

const LEVEL_Y = ['17%', '50%', '83%']

function levelFromArrows(left: string | undefined, right: string | undefined): TableauLevel {
  const up = (a?: string) => a === 'up'
  const down = (a?: string) => a === 'down'
  if (up(left) && down(right)) return 0
  if (down(left) && up(right)) return 2
  if ((up(left) && up(right)) || (down(left) && down(right))) return 1
  if (up(left) || down(right)) return 0
  if (down(left) || up(right)) return 2
  return 1
}

/**
 * Niveau (0 : haut, 1 : milieu, 2 : bas) de la valeur du point `index` d'une ligne de variations,
 * déduit des flèches voisines. Pour une case coupée, `side` choisit la valeur de gauche (0) ou de droite (1).
 */
export function pointLevel(row: TableauRow, index: number, side = 0): TableauLevel {
  const left = index > 0 ? row.intervals[index - 1] : undefined
  const right = index < row.points.length - 1 ? row.intervals[index] : undefined
  if (isSplit(row.points[index])) {
    return side === 0 ? levelFromArrows(left, undefined) : levelFromArrows(undefined, right)
  }
  return levelFromArrows(left, right)
}

/**
 * Segment de la flèche de l'intervalle `index` (coordonnées en % de la case), ou `null` si la flèche
 * n'est pas encore choisie. La flèche relie la valeur de gauche à celle de droite.
 */
export function arrowGeometry(row: TableauRow, index: number): TableauArrow | null {
  const arrow = row.intervals[index]
  if (!arrow) return null
  const y1: number = pointLevel(row, index, 1)
  const y2: number = pointLevel(row, index + 1, 0)
  if (arrow === 'const') {
    const level = y1 === y2 ? y1 : 1
    return {
      x1: '10%',
      y1: LEVEL_Y[level],
      x2: '90%',
      y2: LEVEL_Y[level],
    }
  }

  if (arrow === 'up') {
    return {
      x1: '10%',
      y1: LEVEL_Y[2],
      x2: '90%',
      y2: LEVEL_Y[0],
    }
  }
  return { x1: '10%', y1: LEVEL_Y[0], x2: '90%', y2: LEVEL_Y[2] } // arrow down
}
