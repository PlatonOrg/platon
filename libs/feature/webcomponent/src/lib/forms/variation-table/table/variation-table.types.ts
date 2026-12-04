export type TableauRowType = 'x' | 'sign' | 'variation'

/** Case « point » : une valeur, ou deux valeurs de part et d'autre d'une double barre (ligne de variations). */
export type TableauPoint = string | string[]

export interface TableauRow {
  /** Nature de la ligne. La première ligne est toujours la ligne `x`. */
  type: TableauRowType
  /** Intitulé de la ligne, en LaTeX : `x`, `f'(x)`, `f(x)`... */
  label: string
  /** Une case par valeur de x. */
  points: TableauPoint[]
  /** Une case par intervalle entre deux valeurs de x consécutives. */
  intervals: string[]
  /** `true` : ligne figée ; liste d'identifiants (`p0`, `i1`...) : cases figées. */
  locked?: boolean | string[]
}

/** Niveau d'une valeur dans une ligne de variations : 0 en haut, 1 au milieu, 2 en bas. */
export type TableauLevel = 0 | 1 | 2

export interface TableauArrow {
  x1: string
  y1: string
  x2: string
  y2: string
}

export const SIGNS = ['', '+', '-']
export const MARKS = ['', '0', '||']
export const ARROWS = ['', 'up', 'down', 'const']
