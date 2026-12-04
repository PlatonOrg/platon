/**
 * Logique pure du tracé (sans Angular ni DOM) : repère, aimantation, objets, distances.
 * Les coordonnées « repère » sont celles de l'exercice ; les coordonnées « écran » sont
 * en pixels dans la zone de dessin (y vers le bas).
 */

export type DrawTool = 'point' | 'segment' | 'line' | 'ray' | 'arrow' | 'circle' | 'polygon' | 'polyline'
export type Point = [number, number]

export interface DrawObject {
  type: DrawTool
  /** Points de définition dans le repère : extrémités, centre puis point du cercle, sommets. */
  points: Point[]
  /** Rayon d'un cercle (dans le repère), calculé à partir des deux points. */
  radius?: number
}

export interface Frame {
  xmin: number
  xmax: number
  ymin: number
  ymax: number
  width: number
  height: number
}

export const DRAW_TOOLS: DrawTool[] = ['point', 'segment', 'line', 'ray', 'arrow', 'circle', 'polygon', 'polyline']

/** Nombre de points d'un objet (0 = variable : polygone ou ligne brisée). */
export function pointsNeeded(tool: DrawTool): number {
  if (tool === 'point') return 1
  if (tool === 'polygon' || tool === 'polyline') return 0
  return 2
}

/** Nombre minimal de points pour terminer un polygone ou une ligne brisée. */
export function minPoints(tool: DrawTool): number {
  if (tool === 'polygon') return 3
  if (tool === 'polyline') return 2
  return pointsNeeded(tool)
}

const finite = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

/** Repère valide : bornes ordonnées et non vides, dimensions positives. */
export function normalizeFrame(f: Partial<Frame>): Frame {
  let xmin = finite(f.xmin, -10)
  let xmax = finite(f.xmax, 10)
  let ymin = finite(f.ymin, -10)
  let ymax = finite(f.ymax, 10)
  if (xmin > xmax) [xmin, xmax] = [xmax, xmin]
  if (ymin > ymax) [ymin, ymax] = [ymax, ymin]
  if (xmax - xmin < 1e-9) xmax = xmin + 1
  if (ymax - ymin < 1e-9) ymax = ymin + 1
  const width = finite(f.width, 400) > 0 ? finite(f.width, 400) : 400
  // hauteur 0 : même échelle sur les deux axes
  const h = finite(f.height, 0)
  const height = h > 0 ? h : Math.round((width * (ymax - ymin)) / (xmax - xmin))
  return { xmin, xmax, ymin, ymax, width, height: Math.max(20, Math.min(height, 4 * width)) }
}

export function toScreen(f: Frame, p: Point): Point {
  return [((p[0] - f.xmin) / (f.xmax - f.xmin)) * f.width, ((f.ymax - p[1]) / (f.ymax - f.ymin)) * f.height]
}

export function toFrame(f: Frame, s: Point): Point {
  return [f.xmin + (s[0] / f.width) * (f.xmax - f.xmin), f.ymax - (s[1] / f.height) * (f.ymax - f.ymin)]
}

/** Arrondi d'affichage (évite 0.30000000000000004). */
export function clean(v: number): number {
  return Math.round(v * 1e9) / 1e9 || 0 // pas de -0
}

/** Aimante un point sur la grille de pas `snap` (0 : pas d'aimantation) et le garde dans le repère. */
export function snapPoint(f: Frame, p: Point, snap: number): Point {
  // la grille d'aimantation part toujours de 0, comme le quadrillage ; on reste sur
  // un multiple de `snap` intérieur au repère quand l'arrondi tomberait dehors
  const fit = (v: number, min: number, max: number) => {
    if (!(snap > 0)) return Math.min(max, Math.max(min, v))
    let s = Math.round(v / snap) * snap
    if (s < min - 1e-9) s = Math.ceil(min / snap - 1e-9) * snap
    if (s > max + 1e-9) s = Math.floor(max / snap + 1e-9) * snap
    // aucun multiple de snap dans le repère : on garde le point borné
    if (s < min - 1e-9 || s > max + 1e-9) return Math.min(max, Math.max(min, v))
    return s
  }
  return [clean(fit(p[0], f.xmin, f.xmax)), clean(fit(p[1], f.ymin, f.ymax))]
}

const dist = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Construit l'objet final (calcule le rayon d'un cercle) ; `null` s'il est dégénéré. */
export function makeObject(type: DrawTool, points: Point[]): DrawObject | null {
  let pts = points.map((p) => [clean(p[0]), clean(p[1])] as Point)
  if (type === 'polygon' || type === 'polyline') {
    // sommets consécutifs confondus, et sommet de fermeture d'un polygone
    pts = pts.filter((p, i) => i === 0 || dist(p, pts[i - 1]) > 1e-9)
    if (type === 'polygon' && pts.length > 1 && dist(pts[0], pts[pts.length - 1]) <= 1e-9) pts.pop()
  }
  if (pts.length < minPoints(type)) return null
  if (pointsNeeded(type) > 0 && pts.length !== pointsNeeded(type)) return null
  if (type !== 'point' && type !== 'polygon' && type !== 'polyline' && dist(pts[0], pts[1]) < 1e-9) return null
  if (type === 'circle') return { type, points: pts, radius: clean(dist(pts[0], pts[1])) }
  return { type, points: pts }
}

/** Garde les objets valides d'un état venu de l'extérieur (et recalcule les rayons). */
export function normalizeObjects(objects: unknown): DrawObject[] {
  if (!Array.isArray(objects)) return []
  const out: DrawObject[] = []
  for (const o of objects) {
    if (!o || typeof o !== 'object') continue
    const type = (o as DrawObject).type
    const points = (o as DrawObject).points
    if (!DRAW_TOOLS.includes(type) || !Array.isArray(points)) continue
    if (
      !points.every(
        (p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number' && Number.isFinite(v))
      )
    )
      continue
    const made = makeObject(type, points as Point[])
    if (made) out.push(made)
  }
  return out
}

/** Distance (écran) d'un point à un segment [a, b]. */
function distToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l2 = dx * dx + dy * dy
  if (l2 === 0) return dist(p, a)
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2))
  return dist(p, [a[0] + t * dx, a[1] + t * dy])
}

/** Distance (écran) d'un point à une droite ou demi-droite passant par a et b. */
function distToLine(p: Point, a: Point, b: Point, ray: boolean): number {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const l2 = dx * dx + dy * dy
  if (l2 === 0) return dist(p, a)
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2
  if (ray) t = Math.max(0, t)
  return dist(p, [a[0] + t * dx, a[1] + t * dy])
}

/** Distance en pixels d'un point écran à un objet (pour la gomme). */
export function screenDistance(f: Frame, o: DrawObject, s: Point): number {
  const pts = o.points.map((p) => toScreen(f, p))
  switch (o.type) {
    case 'point':
      return dist(s, pts[0])
    case 'segment':
    case 'arrow':
      return distToSegment(s, pts[0], pts[1])
    case 'line':
      return distToLine(s, pts[0], pts[1], false)
    case 'ray':
      return distToLine(s, pts[0], pts[1], true)
    case 'circle': {
      // ellipse à l'écran quand les deux axes n'ont pas la même échelle
      const r = dist(o.points[0], o.points[1])
      const rx = (r / (f.xmax - f.xmin)) * f.width
      const ry = (r / (f.ymax - f.ymin)) * f.height
      if (rx <= 0 || ry <= 0) return dist(s, pts[0])
      const k = Math.hypot((s[0] - pts[0][0]) / rx, (s[1] - pts[0][1]) / ry)
      return Math.abs(k - 1) * Math.min(rx, ry)
    }
    case 'polygon':
    case 'polyline': {
      let best = Infinity
      const n = pts.length
      const last = o.type === 'polygon' ? n : n - 1
      for (let i = 0; i < last; i++) best = Math.min(best, distToSegment(s, pts[i], pts[(i + 1) % n]))
      return best
    }
  }
}

/** Indice de l'objet le plus proche à moins de `tolerance` pixels, ou -1. */
export function nearestObject(f: Frame, objects: DrawObject[], s: Point, tolerance = 10): number {
  let best = -1
  let bestDistance = tolerance
  objects.forEach((o, i) => {
    const d = screenDistance(f, o, s)
    if (d <= bestDistance) {
      best = i
      bestDistance = d
    }
  })
  return best
}

/**
 * Portion visible (écran) de la droite (a, b), ou de la demi-droite d'origine a si `ray`,
 * dans le rectangle [0, width] × [0, height]. `null` si elle ne le traverse pas.
 */
export function clipLine(f: Frame, a: Point, b: Point, ray: boolean): [Point, Point] | null {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  let t0 = ray ? 0 : -Infinity
  let t1 = Infinity
  const edges: [number, number][] = [
    [-dx, a[0]],
    [dx, f.width - a[0]],
    [-dy, a[1]],
    [dy, f.height - a[1]],
  ]
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return null
    } else {
      const r = q / p
      if (p < 0) t0 = Math.max(t0, r)
      else t1 = Math.min(t1, r)
    }
  }
  if (t0 > t1 || !Number.isFinite(t0) || !Number.isFinite(t1)) return null
  return [
    [a[0] + t0 * dx, a[1] + t0 * dy],
    [a[0] + t1 * dx, a[1] + t1 * dy],
  ]
}

/** Graduations multiples de `step` dans [min, max] (au plus `max` valeurs, sinon pas doublé). */
export function ticks(min: number, max: number, step: number, maxCount = 60): number[] {
  if (!(step > 0)) return []
  let s = step
  while ((max - min) / s > maxCount) s *= 2
  const out: number[] = []
  for (let v = Math.ceil(min / s - 1e-9) * s; v <= max + 1e-9; v += s) out.push(clean(v))
  return out
}

/** Déplacement du curseur clavier : un pas (aimantation, sinon grille, sinon 1/20 du repère). */
export function keyboardStep(f: Frame, snap: number, grid: number): [number, number] {
  if (snap > 0) return [snap, snap]
  if (grid > 0) return [grid, grid]
  return [(f.xmax - f.xmin) / 20, (f.ymax - f.ymin) / 20]
}

/** Texte lisible d'un point du repère : « (2 ; -1,5) ». */
export function formatPoint(p: Point): string {
  const fmt = (v: number) => String(clean(v)).replace('.', ',')
  return `(${fmt(p[0])} ; ${fmt(p[1])})`
}

const NAMES: Record<DrawTool, string> = {
  point: 'point',
  segment: 'segment',
  line: 'droite',
  ray: 'demi-droite',
  arrow: 'vecteur',
  circle: 'cercle',
  polygon: 'polygone',
  polyline: 'ligne brisée',
}

/** Nom français d'un outil ou d'un type d'objet. */
export function toolName(tool: DrawTool): string {
  return NAMES[tool]
}

/** Description lisible d'un objet, pour l'accessibilité. */
export function describeObject(o: DrawObject): string {
  if (o.type === 'circle')
    return `cercle de centre ${formatPoint(o.points[0])} et de rayon ${String(o.radius).replace('.', ',')}`
  if (o.type === 'point') return `point ${formatPoint(o.points[0])}`
  return `${toolName(o.type)} ${o.points.map(formatPoint).join(', ')}`
}
