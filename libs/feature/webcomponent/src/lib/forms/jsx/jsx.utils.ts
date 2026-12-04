/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Lecture des objets d'une figure JSXGraph (sans Angular), partagée par le composant et ses tests.
 */

/** Description d'un objet nommé de la figure, lisible par le grader. */
export interface JsxObject {
  /** Type JSXGraph de l'objet (`segment`, `line`, `arrow`, `circle`, `polygon`, `curve`, `slider`...). */
  type: string
  /** Points de définition : extrémités, centre, sommets, ou points échantillonnés d'une courbe. */
  points?: [number, number][]
  /** Rayon d'un cercle. */
  radius?: number
  /** Valeur d'un curseur, d'un angle ou d'un secteur. */
  value?: number
  /** Pour une droite : demi-droite (`ray`), droite (`line`) ou segment (`segment`) d'après ses prolongements. */
  extent?: 'segment' | 'ray' | 'line'
}

/** Nombre maximal de points échantillonnés pour une courbe. */
export const JSX_CURVE_SAMPLES = 50

const POINT_TYPES = ['point', 'glider', 'intersection', 'midpoint', 'otherintersection', 'mirrorpoint', 'reflection']
const LINE_TYPES = ['line', 'segment', 'arrow', 'tangent', 'normal', 'parallel', 'perpendicular', 'bisector']
const CURVE_TYPES = ['curve', 'functiongraph', 'plot', 'spline', 'cardinalspline', 'implicitcurve']
const VALUE_TYPES = ['slider', 'angle', 'sector', 'nonreflexangle', 'reflexangle']

const round = (v: number) => (Number.isFinite(v) ? Math.round(v * 1e9) / 1e9 : v)
const coords = (p: any): [number, number] => [round(p.X()), round(p.Y())]

/** Second point d'une droite ; un point à l'infini (droite parallèle) est remplacé par p1 + direction. */
function secondPoint(p1: any, p2: any): [number, number] {
  if (p2?.coords?.usrCoords?.[0] === 0) {
    return [round(p1.X() + p2.X()), round(p1.Y() + p2.Y())]
  }
  return coords(p2)
}

function lineExtent(o: any): 'segment' | 'ray' | 'line' {
  const first = !!o.visProp?.straightfirst
  const last = !!o.visProp?.straightlast
  if (first && last) return 'line'
  if (first || last) return 'ray'
  return 'segment'
}

function sampleCurve(o: any, max: number): [number, number][] {
  const xs: number[] = o.dataX || []
  const ys: number[] = o.dataY || []
  let pts: [number, number][] = []
  if (xs.length && xs.length === ys.length) {
    pts = xs.map((x, i) => [x, ys[i]] as [number, number])
  } else if (o.points?.length) {
    pts = o.points.map((c: any) => [c.usrCoords[1], c.usrCoords[2]] as [number, number])
  }
  pts = pts.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
  if (pts.length <= max) return pts.map(([x, y]) => [round(x), round(y)])
  const step = (pts.length - 1) / (max - 1)
  const out: [number, number][] = []
  for (let i = 0; i < max; i++) {
    const [x, y] = pts[Math.round(i * step)]
    out.push([round(x), round(y)])
  }
  return out
}

/**
 * Décrit un élément JSXGraph, ou renvoie `null` s'il n'est pas décrit
 * (point : déjà dans `points` ; texte, grille, image...).
 */
export function describeElement(o: any, samples = JSX_CURVE_SAMPLES): JsxObject | null {
  const type: string = String(o?.elType || '').toLowerCase()
  if (!type || POINT_TYPES.includes(type)) return null
  // côtés d'un polygone : déjà décrits par le polygone (sommets)
  if (o.parentPolygon) return null
  try {
    if (LINE_TYPES.includes(type) && o.point1 && o.point2) {
      return { type, points: [coords(o.point1), secondPoint(o.point1, o.point2)], extent: lineExtent(o) }
    }
    if (type === 'circle' || type === 'circumcircle' || type === 'incircle') {
      return { type, points: [coords(o.center)], radius: round(o.Radius()) }
    }
    if (type === 'polygon' || type === 'regularpolygon' || type === 'polygonalchain') {
      const vertices: any[] = (o.vertices || []).slice()
      // JSXGraph répète le premier sommet à la fin d'un polygone fermé
      if (vertices.length > 1 && vertices[0] === vertices[vertices.length - 1]) vertices.pop()
      return { type, points: vertices.map(coords) }
    }
    if (CURVE_TYPES.includes(type)) {
      return { type, points: sampleCurve(o, samples) }
    }
    if (VALUE_TYPES.includes(type) && typeof o.Value === 'function') {
      return { type, value: round(o.Value()) }
    }
  } catch {
    return null
  }
  return null
}

/**
 * Décrit tous les objets nommés de la figure (hors points, axes et côtés de polygones).
 * Si plusieurs objets portent le même nom (JSXGraph nomme aussi automatiquement les objets
 * sans nom : a, b...), c'est le dernier créé qui l'emporte.
 */
export function describeBoard(board: any, samples = JSX_CURVE_SAMPLES): Record<string, JsxObject> {
  const result: Record<string, JsxObject> = {}
  const list: any[] = (board?.objectsList || []).slice().reverse()
  for (const o of list) {
    const name = typeof o?.name === 'string' ? o.name.trim() : ''
    if (!name || name in result) continue
    const d = describeElement(o, samples)
    if (d) result[name] = d
  }
  return result
}
