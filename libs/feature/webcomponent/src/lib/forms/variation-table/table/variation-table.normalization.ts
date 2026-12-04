import { TableauRow, TableauRowType, TableauPoint, MARKS, SIGNS, ARROWS } from './variation-table.types'
import { str, fit, pick } from './variation-table.utils'

const SIGN_ALIASES: Record<string, string> = { '−': '-', '–': '-', plus: '+', moins: '-' }
const ARROW_ALIASES: Record<string, string> = {
  '↗': 'up',
  '↘': 'down',
  '→': 'const',
  nearrow: 'up',
  searrow: 'down',
  rightarrow: 'const',
  '\\nearrow': 'up',
  '\\searrow': 'down',
  '\\rightarrow': 'const',
  '+': 'up',
  '-': 'down',
}

function normalizeLocked(locked: unknown): boolean | string[] {
  if (locked === true) return true
  if (!Array.isArray(locked)) return false
  return locked.map(str).filter((id) => /^[pi]\d+$/.test(id))
}

/**
 * Met un tableau au bon format : première ligne `x`, au moins deux valeurs de x, autant de cases
 * dans chaque ligne, valeurs inconnues remplacées par une case vide.
 */
export function normalizeRows(rows: unknown, minPoints = 2): TableauRow[] {
  const input = (Array.isArray(rows) ? rows : []).filter((r) => r && typeof r === 'object') as Partial<TableauRow>[]
  if (!input.length || input[0].type !== 'x') {
    input.unshift({ type: 'x', label: 'x', points: [] })
  }
  const k0 = Math.max(2, Array.isArray(input[0].points) ? input[0].points.length : 0)
  const n = Math.max(k0, minPoints)
  return input.map((row, k) => {
    const type: TableauRowType = k === 0 ? 'x' : row.type === 'variation' ? 'variation' : 'sign'
    // valeurs manquantes (minPoints) : ajoutées avant la dernière valeur, qui reste la borne de droite
    const given = fit(row.points as TableauPoint[], k0, () => '' as TableauPoint)
    given.splice(k0 - 1, 0, ...Array.from({ length: n - k0 }, () => '' as TableauPoint))
    const points = given.map((p, i) => {
      if (type === 'sign') return pick(p, MARKS)
      if (type === 'variation' && Array.isArray(p) && i > 0 && i < n - 1) return [str(p[0]), str(p[1])]
      return Array.isArray(p) ? str(p[0]) : str(p)
    })
    const intervals = fit(row.intervals, k0 - 1, () => '')
      .concat(Array.from({ length: n - k0 }, () => ''))
      .map((v) =>
        type === 'sign' ? pick(v, SIGNS, SIGN_ALIASES) : type === 'variation' ? pick(v, ARROWS, ARROW_ALIASES) : ''
      )
    return {
      type,
      label: str(row.label) || (type === 'x' ? 'x' : ''),
      points,
      intervals,
      locked: shiftedLocks(normalizeLocked(row.locked), k0 - 1, n - k0),
    }
  })
}

function shiftedLocks(locked: boolean | string[], from: number, delta: number): boolean | string[] {
  if (!Array.isArray(locked) || !delta) return locked
  return locked.map((id) => (id[0] === 'p' && Number(id.slice(1)) >= from ? 'p' + (Number(id.slice(1)) + delta) : id))
}

/** Le tableau est-il déjà au format de normalizeRows (sinon, l'afficher tel quel ferait échouer le rendu) ? */
export function isNormalized(rows: unknown, minPoints = 2): rows is TableauRow[] {
  if (!Array.isArray(rows) || !rows.length || rows[0]?.type !== 'x') return false
  const n = Array.isArray(rows[0].points) ? rows[0].points.length : 0
  return (
    n >= Math.max(2, minPoints) &&
    rows.every(
      (row) =>
        row &&
        typeof row.label === 'string' &&
        Array.isArray(row.points) &&
        row.points.length === n &&
        Array.isArray(row.intervals) &&
        row.intervals.length === n - 1
    )
  )
}
