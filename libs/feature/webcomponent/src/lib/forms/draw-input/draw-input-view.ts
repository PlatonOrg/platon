/**
 * Vue de la zone de dessin (SVG + barre d'outils), sans Angular : le composant lui passe
 * l'état et reçoit les changements de l'apprenant. Peut être testée seule dans un navigateur.
 */
import {
  DrawObject,
  DrawTool,
  Frame,
  Point,
  clean,
  clipLine,
  describeObject,
  formatPoint,
  keyboardStep,
  makeObject,
  minPoints,
  nearestObject,
  normalizeFrame,
  normalizeObjects,
  pointsNeeded,
  snapPoint,
  ticks,
  toFrame,
  toScreen,
  toolName,
  DRAW_TOOLS,
} from './draw-input.utils'

export interface DrawInputViewOptions {
  xmin: number
  xmax: number
  ymin: number
  ymax: number
  width: number
  height: number
  grid: number
  snap: number
  axes: boolean
  background: string
  tools: DrawTool[]
  tool: DrawTool | ''
  objects: DrawObject[]
  fixedObjects: DrawObject[]
  maxObjects: number
  disabled: boolean
}

export interface DrawInputChange {
  objects?: DrawObject[]
  tool?: DrawTool
}

const SVG_NS = 'http://www.w3.org/2000/svg'
let NEXT_ID = 0

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) {
  const el = document.createElementNS(SVG_NS, tag)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v))
  return el
}

function html<K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) {
  const el = document.createElement(tag)
  el.className = cls
  if (text != null) el.textContent = text
  return el
}

const ICONS: Record<DrawTool, string> = {
  point: '•',
  segment: '⎯',
  line: '↔',
  ray: '→',
  arrow: '⇀',
  circle: '○',
  polygon: '⬠',
  polyline: '⌇',
}

export class DrawInputView {
  private readonly id = ++NEXT_ID
  private readonly toolbar: HTMLDivElement
  private readonly toolButtons = new Map<DrawTool, HTMLButtonElement>()
  private readonly eraseButton: HTMLButtonElement
  private readonly undoButton: HTMLButtonElement
  private readonly clearButton: HTMLButtonElement
  private readonly finishButton: HTMLButtonElement
  private readonly root: SVGSVGElement
  private readonly layers: Record<
    'background' | 'grid' | 'axes' | 'fixed' | 'objects' | 'preview' | 'cursor',
    SVGGElement
  >
  private readonly status: HTMLDivElement
  private readonly listeners: (() => void)[] = []

  private options!: DrawInputViewOptions
  private frame!: Frame
  private objects: DrawObject[] = []
  private tool: DrawTool = 'point'
  private pending: Point[] = []
  private hover: Point | null = null
  private cursor: Point | null = null
  private erasing = false

  constructor(
    host: HTMLElement,
    private readonly onChange: (change: DrawInputChange) => void
  ) {
    this.toolbar = html('div', 'wc-draw-input-toolbar')
    this.toolbar.setAttribute('role', 'toolbar')
    this.toolbar.setAttribute('aria-label', 'Outils de dessin')
    for (const tool of DRAW_TOOLS) {
      const b = this.button(`${ICONS[tool]} ${toolName(tool)}`, `Outil ${toolName(tool)}`, () => this.selectTool(tool))
      b.classList.add('tool')
      this.toolButtons.set(tool, b)
    }
    this.finishButton = this.button('Terminer', 'Terminer le tracé en cours', () => this.finish())
    this.undoButton = this.button('↶ Annuler', 'Annuler le dernier tracé', () => this.undo())
    this.eraseButton = this.button('⌫ Gomme', 'Gomme : cliquer sur un objet pour le supprimer', () =>
      this.toggleEraser()
    )
    this.clearButton = this.button('Tout effacer', 'Effacer tous les tracés', () => this.clearAll())
    host.appendChild(this.toolbar)

    this.root = svg('svg', { class: 'wc-draw-input-svg', tabindex: 0, role: 'application' })
    const defs = svg('defs')
    const marker = svg('marker', {
      id: this.markerId,
      viewBox: '0 0 10 10',
      refX: 9,
      refY: 5,
      markerWidth: 8,
      markerHeight: 8,
      orient: 'auto-start-reverse',
    })
    marker.appendChild(svg('path', { d: 'M 0 0 L 10 5 L 0 10 z', class: 'wc-draw-input-arrowhead' }))
    defs.appendChild(marker)
    this.root.appendChild(defs)
    this.layers = {
      background: this.layer('background'),
      grid: this.layer('grid'),
      axes: this.layer('axes'),
      fixed: this.layer('fixed'),
      objects: this.layer('objects'),
      preview: this.layer('preview'),
      cursor: this.layer('cursor'),
    }
    host.appendChild(this.root)

    this.status = html('div', 'wc-draw-input-status')
    this.status.setAttribute('aria-live', 'polite')
    host.appendChild(this.status)

    this.listen(this.root, 'pointerdown', (e) => this.onPointerDown(e as PointerEvent))
    this.listen(this.root, 'pointermove', (e) => this.onPointerMove(e as PointerEvent))
    this.listen(this.root, 'pointerleave', () => {
      this.hover = null
      this.drawPreview()
    })
    this.listen(this.root, 'keydown', (e) => this.onKeyDown(e as KeyboardEvent))
    this.listen(this.root, 'contextmenu', (e) => e.preventDefault())
  }

  /** Met la vue à jour d'après l'état. Le tracé en cours est conservé si l'outil ne change pas. */
  render(options: DrawInputViewOptions): void {
    const previousTool = this.tool
    this.options = options
    this.frame = normalizeFrame(options)
    this.objects = normalizeObjects(options.objects)
    const tools = (Array.isArray(options.tools) ? options.tools : []).filter((t) => DRAW_TOOLS.includes(t))
    const allowed = tools.length ? tools : (['point'] as DrawTool[])
    this.tool = options.tool && allowed.includes(options.tool) ? options.tool : allowed[0]
    if (this.tool !== previousTool || options.disabled) this.pending = []
    if (options.disabled || !this.objects.length) this.erasing = false

    const { width, height } = this.frame
    this.root.setAttribute('viewBox', `0 0 ${width} ${height}`)
    this.root.setAttribute('width', String(width))
    this.root.setAttribute('height', String(height))
    this.root.setAttribute('tabindex', options.disabled ? '-1' : '0')
    this.root.setAttribute('aria-disabled', String(!!options.disabled))
    this.root.setAttribute(
      'aria-label',
      `Zone de dessin, outil ${toolName(this.tool)}. Flèches pour déplacer le curseur, Entrée pour placer un point, ` +
        'Échap pour annuler le tracé en cours, Suppr pour annuler le dernier tracé.'
    )
    this.root.classList.toggle('disabled', !!options.disabled)
    this.root.classList.toggle('erasing', this.erasing)

    this.toolButtons.forEach((b, tool) => {
      b.hidden = !allowed.includes(tool) || allowed.length < 2
      b.setAttribute('aria-pressed', String(tool === this.tool && !this.erasing))
      b.disabled = !!options.disabled
    })
    this.eraseButton.setAttribute('aria-pressed', String(this.erasing))
    for (const b of [this.eraseButton, this.undoButton, this.clearButton]) {
      b.disabled = !!options.disabled || !this.objects.length
    }
    this.toolbar.hidden = !!options.disabled && !this.objects.length

    this.drawBackground()
    this.drawGrid()
    this.drawObjects(this.layers.fixed, normalizeObjects(options.fixedObjects), true)
    this.drawObjects(this.layers.objects, this.objects, false)
    this.drawPreview()
  }

  destroy(): void {
    this.listeners.forEach((off) => off())
    this.toolbar.remove()
    this.root.remove()
    this.status.remove()
  }

  // ---------------------------------------------------------------- construction

  private get markerId() {
    return `wc-draw-input-arrow-${this.id}`
  }

  private layer(name: string): SVGGElement {
    const g = svg('g', { class: `wc-draw-input-${name}` })
    this.root.appendChild(g)
    return g
  }

  private button(label: string, title: string, action: () => void): HTMLButtonElement {
    const b = html('button', 'wc-draw-input-button', label)
    b.type = 'button'
    b.title = title
    b.setAttribute('aria-label', title)
    this.listen(b, 'click', () => action())
    this.toolbar.appendChild(b)
    return b
  }

  private listen(target: EventTarget, type: string, handler: (e: Event) => void) {
    target.addEventListener(type, handler)
    this.listeners.push(() => target.removeEventListener(type, handler))
  }

  // ---------------------------------------------------------------- dessin

  private drawBackground() {
    const g = this.layers.background
    g.replaceChildren()
    g.appendChild(
      svg('rect', { x: 0, y: 0, width: this.frame.width, height: this.frame.height, class: 'wc-draw-input-paper' })
    )
    if (this.options.background) {
      const img = svg('image', {
        x: 0,
        y: 0,
        width: this.frame.width,
        height: this.frame.height,
        preserveAspectRatio: 'none',
      })
      img.setAttribute('href', this.options.background)
      g.appendChild(img)
    }
  }

  private drawGrid() {
    const f = this.frame
    const grid = this.layers.grid
    const axes = this.layers.axes
    grid.replaceChildren()
    axes.replaceChildren()
    const step = Number(this.options.grid) || 0
    for (const x of ticks(f.xmin, f.xmax, step)) {
      const [sx] = toScreen(f, [x, 0])
      grid.appendChild(svg('line', { x1: sx, y1: 0, x2: sx, y2: f.height }))
    }
    for (const y of ticks(f.ymin, f.ymax, step)) {
      const [, sy] = toScreen(f, [0, y])
      grid.appendChild(svg('line', { x1: 0, y1: sy, x2: f.width, y2: sy }))
    }
    if (this.options.axes === false) return
    const [ox, oy] = toScreen(f, [0, 0])
    const showX = f.ymin <= 0 && f.ymax >= 0
    const showY = f.xmin <= 0 && f.xmax >= 0
    if (showX) axes.appendChild(svg('line', { x1: 0, y1: oy, x2: f.width, y2: oy, class: 'axis' }))
    if (showY) axes.appendChild(svg('line', { x1: ox, y1: 0, x2: ox, y2: f.height, class: 'axis' }))
    // graduations : au plus une quinzaine d'étiquettes par axe
    const labelStep = step > 0 ? step : niceStep(f.xmax - f.xmin)
    const ly = showX ? oy : f.height
    for (const x of ticks(f.xmin, f.xmax, labelStep, 15)) {
      const [sx] = toScreen(f, [x, 0])
      if ((x === 0 && showY) || sx < 8 || sx > f.width - 8) continue
      axes.appendChild(svg('line', { x1: sx, y1: ly - 3, x2: sx, y2: ly + 3, class: 'tick' }))
      const t = svg('text', { x: sx, y: Math.min(f.height - 2, ly + 14), 'text-anchor': 'middle', class: 'label' })
      t.textContent = formatNumber(x)
      axes.appendChild(t)
    }
    const lx = showY ? ox : 0
    for (const y of ticks(f.ymin, f.ymax, step > 0 ? step : niceStep(f.ymax - f.ymin), 15)) {
      const [, sy] = toScreen(f, [0, y])
      if ((y === 0 && showX) || sy < 8 || sy > f.height - 8) continue
      axes.appendChild(svg('line', { x1: lx - 3, y1: sy, x2: lx + 3, y2: sy, class: 'tick' }))
      const t = svg('text', {
        x: Math.max(2, lx - 5),
        y: sy + 4,
        'text-anchor': lx - 5 < 10 ? 'start' : 'end',
        class: 'label',
      })
      t.textContent = formatNumber(y)
      axes.appendChild(t)
    }
    if (showX && showY) {
      const t = svg('text', { x: ox - 5, y: oy + 14, 'text-anchor': 'end', class: 'label' })
      t.textContent = '0'
      axes.appendChild(t)
    }
  }

  private drawObjects(g: SVGGElement, objects: DrawObject[], fixed: boolean) {
    g.replaceChildren()
    objects.forEach((o, i) => {
      const el = this.shape(o, fixed ? 'fixed' : 'user')
      if (!el) return
      el.setAttribute('data-index', String(i))
      const title = svg('title')
      title.textContent = describeObject(o)
      el.appendChild(title)
      g.appendChild(el)
    })
  }

  /** Élément SVG d'un objet (groupe : tracé + points de définition). */
  private shape(o: DrawObject, kind: 'fixed' | 'user' | 'preview'): SVGGElement | null {
    const f = this.frame
    const g = svg('g', { class: `wc-draw-input-object ${kind} ${o.type}` })
    const pts = o.points.map((p) => toScreen(f, p))
    switch (o.type) {
      case 'point':
        break
      case 'segment':
      case 'arrow': {
        const line = svg('line', { x1: pts[0][0], y1: pts[0][1], x2: pts[1][0], y2: pts[1][1], class: 'stroke' })
        if (o.type === 'arrow') line.setAttribute('marker-end', `url(#${this.markerId})`)
        g.appendChild(line)
        break
      }
      case 'line':
      case 'ray': {
        const seg = clipLine(f, pts[0], pts[1], o.type === 'ray')
        if (seg)
          g.appendChild(svg('line', { x1: seg[0][0], y1: seg[0][1], x2: seg[1][0], y2: seg[1][1], class: 'stroke' }))
        break
      }
      case 'circle': {
        const r = Math.hypot(o.points[1][0] - o.points[0][0], o.points[1][1] - o.points[0][1])
        const rx = (r / (f.xmax - f.xmin)) * f.width
        const ry = (r / (f.ymax - f.ymin)) * f.height
        g.appendChild(svg('ellipse', { cx: pts[0][0], cy: pts[0][1], rx, ry, class: 'stroke' }))
        break
      }
      case 'polygon':
      case 'polyline': {
        const attr = pts.map((p) => `${p[0]},${p[1]}`).join(' ')
        g.appendChild(svg(o.type === 'polygon' ? 'polygon' : 'polyline', { points: attr, class: 'stroke' }))
        break
      }
    }
    // points de définition (pour un cercle : le centre seulement)
    const shown = o.type === 'circle' ? pts.slice(0, 1) : pts
    for (const p of shown) {
      g.appendChild(svg('circle', { cx: p[0], cy: p[1], r: o.type === 'point' ? 4.5 : 3, class: 'vertex' }))
    }
    return g
  }

  private drawPreview() {
    const g = this.layers.preview
    g.replaceChildren()
    const cursorLayer = this.layers.cursor
    cursorLayer.replaceChildren()
    const target = this.cursor ?? this.hover
    if (this.pending.length) {
      const pts = this.pending.concat(target ? [target] : [])
      let type: DrawTool = this.tool
      if (pts.length < 2) type = 'point'
      if (this.tool === 'polygon' && pts.length < 3) type = 'polyline'
      const el = this.shape({ type, points: pts }, 'preview')
      if (el) g.appendChild(el)
    }
    if (this.cursor) {
      const [x, y] = toScreen(this.frame, this.cursor)
      cursorLayer.appendChild(svg('line', { x1: x - 9, y1: y, x2: x + 9, y2: y }))
      cursorLayer.appendChild(svg('line', { x1: x, y1: y - 9, x2: x, y2: y + 9 }))
    }
    this.finishButton.hidden = !(
      (this.tool === 'polygon' || this.tool === 'polyline') &&
      this.pending.length >= minPoints(this.tool)
    )
  }

  // ---------------------------------------------------------------- interactions

  private screenPoint(e: PointerEvent): Point {
    const rect = this.root.getBoundingClientRect()
    return [
      ((e.clientX - rect.left) / rect.width) * this.frame.width,
      ((e.clientY - rect.top) / rect.height) * this.frame.height,
    ]
  }

  private framePoint(s: Point): Point {
    return snapPoint(this.frame, toFrame(this.frame, s), Number(this.options.snap) || 0)
  }

  private onPointerMove(e: PointerEvent) {
    if (this.options.disabled) return
    this.hover = this.framePoint(this.screenPoint(e))
    if (this.cursor && e.pointerType !== '') this.cursor = null
    this.drawPreview()
  }

  private onPointerDown(e: PointerEvent) {
    if (this.options.disabled || e.button > 0) return
    e.preventDefault()
    this.root.focus({ preventScroll: true })
    this.cursor = null
    const s = this.screenPoint(e)
    if (this.erasing) {
      this.eraseAt(s)
      return
    }
    this.place(this.framePoint(s), s)
  }

  private onKeyDown(e: KeyboardEvent) {
    if (this.options.disabled) return
    const f = this.frame
    const [sx, sy] = keyboardStep(f, Number(this.options.snap) || 0, Number(this.options.grid) || 0)
    const k = e.shiftKey ? 5 : 1
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-sx * k, 0],
      ArrowRight: [sx * k, 0],
      ArrowUp: [0, sy * k],
      ArrowDown: [0, -sy * k],
    }
    if (e.key in moves) {
      e.preventDefault()
      const start = this.cursor ?? this.hover ?? snapPoint(f, [(f.xmin + f.xmax) / 2, (f.ymin + f.ymax) / 2], sx)
      const [dx, dy] = moves[e.key]
      const p: Point = [
        clean(Math.min(f.xmax, Math.max(f.xmin, start[0] + dx))),
        clean(Math.min(f.ymax, Math.max(f.ymin, start[1] + dy))),
      ]
      this.cursor = p
      this.announce(`Curseur ${formatPoint(p)}`)
      this.drawPreview()
      return
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      const p = this.cursor ?? this.hover
      if (!p) {
        this.announce('Utilisez les flèches pour placer le curseur.')
        return
      }
      const s = toScreen(f, p)
      if (this.erasing) this.eraseAt(s)
      else this.place(p, s)
      return
    }
    if (e.key === 'Escape') {
      if (this.pending.length || this.erasing) {
        e.preventDefault()
        this.pending = []
        this.erasing = false
        this.render(this.options)
        this.announce('Tracé en cours annulé.')
      }
      return
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault()
      if (this.pending.length) {
        this.pending.pop()
        this.drawPreview()
      } else {
        this.undo()
      }
    }
  }

  /** Ajoute un point au tracé en cours, et crée l'objet quand il est complet. */
  private place(p: Point, s: Point) {
    const max = Number(this.options.maxObjects) || 0
    if (max > 0 && this.objects.length >= max) {
      this.announce(`Nombre maximal d'objets atteint (${max}).`)
      return
    }
    const tool = this.tool
    const needed = pointsNeeded(tool)
    if (needed === 0) {
      // polygone : on ferme en revenant sur le premier sommet ; ligne brisée : en recliquant le dernier
      const first = this.pending[0]
      const last = this.pending[this.pending.length - 1]
      // proche d'un sommet : à moins de 10 px du clic, ou même point une fois aimanté
      const near = (q: Point | undefined) => {
        if (!q) return false
        if (q[0] === p[0] && q[1] === p[1]) return true
        const sq = toScreen(this.frame, q)
        return Math.hypot(sq[0] - s[0], sq[1] - s[1]) <= 10
      }
      if (tool === 'polygon' && this.pending.length >= 3 && near(first)) return this.finish()
      if (tool === 'polyline' && this.pending.length >= 2 && near(last)) return this.finish()
      if (near(last)) return // double clic sur le même sommet
      this.pending = this.pending.concat([p])
      this.announce(`Sommet ${this.pending.length} : ${formatPoint(p)}`)
      this.drawPreview()
      return
    }
    const pts = this.pending.concat([p])
    if (pts.length < needed) {
      this.pending = pts
      this.announce(`Premier point ${formatPoint(p)}. Placez le second point.`)
      this.drawPreview()
      return
    }
    this.pending = []
    const o = makeObject(tool, pts)
    if (!o) {
      this.announce('Les deux points sont confondus : tracé annulé.')
      this.drawPreview()
      return
    }
    this.commit(this.objects.concat([o]), `${describeObject(o)} tracé.`)
  }

  private finish() {
    const o = makeObject(this.tool, this.pending)
    this.pending = []
    if (!o) {
      this.drawPreview()
      return
    }
    this.commit(this.objects.concat([o]), `${describeObject(o)} tracé.`)
  }

  private eraseAt(s: Point) {
    const i = nearestObject(this.frame, this.objects, s)
    if (i < 0) {
      this.announce('Aucun objet à cet endroit.')
      return
    }
    const removed = this.objects[i]
    const next = this.objects.slice(0, i).concat(this.objects.slice(i + 1))
    if (!next.length) this.erasing = false
    this.commit(next, `${describeObject(removed)} supprimé.`)
  }

  private undo() {
    if (this.options.disabled) return
    if (this.pending.length) {
      this.pending = []
      this.drawPreview()
      return
    }
    if (!this.objects.length) return
    const removed = this.objects[this.objects.length - 1]
    this.commit(this.objects.slice(0, -1), `${describeObject(removed)} annulé.`)
  }

  private clearAll() {
    if (this.options.disabled || !this.objects.length) return
    this.pending = []
    this.erasing = false
    this.commit([], 'Tous les tracés sont effacés.')
  }

  private toggleEraser() {
    if (this.options.disabled) return
    this.erasing = !this.erasing
    this.pending = []
    this.render(this.options)
    this.announce(this.erasing ? 'Gomme : touchez un objet pour le supprimer.' : `Outil ${toolName(this.tool)}.`)
  }

  private selectTool(tool: DrawTool) {
    if (this.options.disabled) return
    this.erasing = false
    this.pending = []
    this.options = { ...this.options, tool }
    this.render(this.options)
    this.announce(`Outil ${toolName(tool)}.`)
    this.onChange({ tool })
  }

  private commit(objects: DrawObject[], message: string) {
    this.objects = objects
    this.options = { ...this.options, objects }
    this.render(this.options)
    this.announce(message)
    this.onChange({ objects })
  }

  private announce(message: string) {
    this.status.textContent = message
  }
}

function formatNumber(v: number): string {
  return String(clean(v)).replace('.', ',').replace('-', '−')
}

function niceStep(range: number): number {
  const raw = range / 10
  const p = Math.pow(10, Math.floor(Math.log10(raw)))
  const m = raw / p
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p
}
