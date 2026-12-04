/**
 * Vue du puzzle, sans Angular : le composant lui passe l'état et reçoit les changements de l'apprenant.
 * Le DOM est créé à la main ; la vue peut être testée seule dans un navigateur.
 *
 * Interactions : glisser-déposer d'un morceau sur un autre (souris, doigt, stylet, via les pointer events),
 * clic-clic (le premier clic sélectionne, le second échange), clavier (flèches, Espace / Entrée, Échap).
 */
import {
  backgroundFor,
  cellLabel,
  isSolved,
  moveFocus,
  normalizeOrder,
  normalizeSize,
  puzzleHeight,
  swap,
} from './puzzle.utils'

export interface PuzzleViewOptions {
  rows: number
  cols: number
  imageUrl: string
  pieces: string[]
  order: number[]
  showNumbers: boolean
  width: number
  height: number
  disabled: boolean
}

export interface PuzzleViewPatch {
  order: number[]
}

/** Distance (px) au-delà de laquelle un appui devient un glisser plutôt qu'un clic. */
const DRAG_THRESHOLD = 6

interface DragState {
  pointerId: number
  from: number
  startX: number
  startY: number
  dragging: boolean
  over: number | null
}

export class PuzzleView {
  private readonly root: HTMLDivElement
  private readonly status: HTMLDivElement
  private cells: HTMLDivElement[] = []
  private options!: PuzzleViewOptions
  private rows = 3
  private cols = 3
  private order: number[] = []
  private focusIndex = 0
  private selected: number | null = null
  private drag: DragState | null = null
  private image?: { url: string; width: number; height: number; loading?: HTMLImageElement }
  private readonly listeners: (() => void)[] = []

  constructor(
    host: HTMLElement,
    private readonly onChange: (patch: PuzzleViewPatch) => void
  ) {
    this.root = document.createElement('div')
    this.root.className = 'wc-puzzle-grid'
    this.root.setAttribute('role', 'grid')
    this.root.setAttribute('aria-label', 'Puzzle : échangez les morceaux pour les remettre en place')
    host.appendChild(this.root)

    // annonces pour les lecteurs d'écran (sélection, échange)
    this.status = document.createElement('div')
    this.status.className = 'wc-puzzle-status'
    this.status.setAttribute('aria-live', 'polite')
    host.appendChild(this.status)

    this.listen(this.root, 'pointerdown', (e) => this.onPointerDown(e as PointerEvent))
    this.listen(this.root, 'pointermove', (e) => this.onPointerMove(e as PointerEvent))
    this.listen(this.root, 'pointerup', (e) => this.onPointerUp(e as PointerEvent))
    this.listen(this.root, 'pointercancel', (e) => this.cancelDrag(e as PointerEvent))
    this.listen(this.root, 'keydown', (e) => this.onKeyDown(e as KeyboardEvent))
    this.listen(this.root, 'dragstart', (e) => e.preventDefault())
  }

  /** Met la vue à jour d'après l'état. */
  render(options: PuzzleViewOptions): void {
    this.options = options
    this.rows = normalizeSize(options.rows)
    this.cols = normalizeSize(options.cols)
    const n = this.rows * this.cols
    this.order = normalizeOrder(options.order, n)
    if (this.focusIndex >= n) this.focusIndex = 0
    if (this.selected !== null && (this.selected >= n || !this.interactive)) this.selected = null
    if (!this.interactive) this.abortDrag()

    if (this.cells.length !== n || this.builtRows !== this.rows) this.buildCells(n)
    this.layout()
    this.updateCells()
  }

  destroy(): void {
    this.listeners.forEach((off) => off())
    this.root.remove()
    this.status.remove()
  }

  private get interactive(): boolean {
    return !!this.options && !this.options.disabled
  }

  private get imageUrl(): string {
    return typeof this.options.imageUrl === 'string' ? this.options.imageUrl.trim() : ''
  }

  private listen(target: EventTarget, type: string, handler: (e: Event) => void) {
    target.addEventListener(type, handler)
    this.listeners.push(() => target.removeEventListener(type, handler))
  }

  /** Nombre de lignes de la grille construite (reconstruite si 2×3 devient 3×2). */
  private builtRows = 0

  private buildCells(n: number) {
    this.builtRows = this.rows
    this.root.textContent = ''
    this.cells = []
    for (let r = 0; r < this.rows; r++) {
      const row = document.createElement('div')
      row.className = 'wc-puzzle-row'
      row.setAttribute('role', 'row')
      for (let c = 0; c < this.cols; c++) {
        const cell = document.createElement('div')
        cell.className = 'wc-puzzle-cell'
        cell.setAttribute('role', 'gridcell')
        cell.dataset['pos'] = String(r * this.cols + c)
        const text = document.createElement('span')
        text.className = 'wc-puzzle-text'
        const number = document.createElement('span')
        number.className = 'wc-puzzle-number'
        number.setAttribute('aria-hidden', 'true')
        cell.append(text, number)
        row.appendChild(cell)
        this.cells.push(cell)
      }
      this.root.appendChild(row)
    }
    this.selected = null
    if (this.focusIndex >= n) this.focusIndex = 0
  }

  /** Dimensions de la grille ; en mode image, la hauteur suit le rapport d'aspect de l'image. */
  private layout() {
    const o = this.options
    const width = Number(o.width) > 0 ? Number(o.width) : 360
    const url = this.imageUrl
    const isImage = url !== ''
    const style = this.root.style
    style.gridTemplateColumns = `repeat(${this.cols}, 1fr)`
    style.gridTemplateRows = `repeat(${this.rows}, 1fr)`
    style.width = `${width}px`
    this.root.classList.toggle('image', isImage)
    this.root.classList.toggle('text', !isImage)

    if (isImage) {
      this.loadImage(url)
      const natural = this.image && this.image.url === url ? this.image : undefined
      // avant le chargement de l'image : des morceaux carrés
      const height = puzzleHeight(width, o.height, natural?.width, natural?.height) ?? (width * this.rows) / this.cols
      style.height = ''
      style.aspectRatio = `${width} / ${height}`
    } else {
      const height = puzzleHeight(width, o.height)
      style.aspectRatio = ''
      style.height = height ? `${height}px` : ''
    }
  }

  private loadImage(url: string) {
    if (this.image?.url === url) return
    const img = new Image()
    this.image = { url, width: 0, height: 0, loading: img }
    img.onload = () => {
      if (this.image?.url !== url) return
      this.image = { url, width: img.naturalWidth, height: img.naturalHeight }
      if (this.options) this.layout()
    }
    img.onerror = () => {
      if (this.image?.url === url) this.image = { url, width: 0, height: 0 }
    }
    img.src = url
  }

  private updateCells() {
    const o = this.options
    const url = this.imageUrl
    const pieces = Array.isArray(o.pieces) ? o.pieces : []
    const solved = isSolved(this.order)
    this.root.classList.toggle('solved', solved)
    this.root.classList.toggle('disabled', !this.interactive)
    this.root.classList.toggle('show-numbers', !!o.showNumbers)
    this.root.setAttribute('aria-disabled', String(!this.interactive))

    this.cells.forEach((cell, pos) => {
      const piece = this.order[pos]
      const text = url ? '' : pieces[piece] == null ? '' : String(pieces[piece])
      const textEl = cell.firstChild as HTMLSpanElement
      const numberEl = cell.lastChild as HTMLSpanElement
      textEl.textContent = text // texte brut : aucun HTML n'est interprété
      numberEl.textContent = String(piece + 1)
      cell.dataset['piece'] = String(piece)
      if (url) {
        const bg = backgroundFor(piece, this.rows, this.cols)
        cell.style.backgroundImage = `url(${JSON.stringify(url)})`
        cell.style.backgroundSize = bg.size
        cell.style.backgroundPosition = bg.position
      } else {
        cell.style.backgroundImage = ''
        cell.style.backgroundSize = ''
        cell.style.backgroundPosition = ''
      }
      cell.setAttribute('aria-label', cellLabel(pos, piece, text))
      cell.setAttribute('aria-selected', String(this.selected === pos))
      cell.classList.toggle('selected', this.selected === pos)
      cell.tabIndex = this.interactive && pos === this.focusIndex ? 0 : -1
    })
  }

  private cellAt(target: EventTarget | Element | null): number | null {
    const el = target instanceof Element ? target.closest('.wc-puzzle-cell') : null
    if (!el || !this.root.contains(el)) return null
    const pos = Number((el as HTMLElement).dataset['pos'])
    return Number.isInteger(pos) && pos < this.cells.length ? pos : null
  }

  /** Déplace le focus (roving tabindex) ; `visible: false` pour la souris ou le doigt (pas d'anneau de focus). */
  private focusCell(pos: number, visible = true) {
    this.focusIndex = pos
    this.cells.forEach((c, i) => (c.tabIndex = this.interactive && i === pos ? 0 : -1))
    // focusVisible est récent (Chrome 122, Firefox 104) : ignoré ailleurs
    this.cells[pos]?.focus({ preventScroll: true, focusVisible: visible } as FocusOptions)
  }

  // --- souris, doigt, stylet ---

  private onPointerDown(e: PointerEvent) {
    if (!this.interactive || this.drag || (e.pointerType === 'mouse' && e.button !== 0)) return
    const pos = this.cellAt(e.target)
    if (pos === null) return
    e.preventDefault()
    this.drag = { pointerId: e.pointerId, from: pos, startX: e.clientX, startY: e.clientY, dragging: false, over: null }
    try {
      this.root.setPointerCapture(e.pointerId)
    } catch {
      /* pointeur synthétique */
    }
    this.focusCell(pos, false)
  }

  private onPointerMove(e: PointerEvent) {
    const d = this.drag
    if (!d || e.pointerId !== d.pointerId) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (!d.dragging) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return
      d.dragging = true
      this.setSelected(null)
      this.cells[d.from].classList.add('dragging')
    }
    e.preventDefault()
    const source = this.cells[d.from]
    source.style.transform = `translate(${dx}px, ${dy}px)`
    // le morceau déplacé laisse passer les pointeurs (pointer-events: none) : on trouve la case dessous
    const over = this.cellAt(document.elementFromPoint(e.clientX, e.clientY))
    const target = over !== null && over !== d.from ? over : null
    if (target !== d.over) {
      if (d.over !== null) this.cells[d.over]?.classList.remove('drop-target')
      if (target !== null) this.cells[target].classList.add('drop-target')
      d.over = target
    }
  }

  private onPointerUp(e: PointerEvent) {
    const d = this.drag
    if (!d || e.pointerId !== d.pointerId) return
    this.abortDrag()
    if (d.dragging) {
      if (d.over !== null) {
        this.commit(swap(this.order, d.from, d.over), d.from, d.over)
        this.focusCell(d.over, false)
      }
    } else {
      this.activate(d.from)
    }
  }

  private cancelDrag(e: PointerEvent) {
    if (this.drag && e.pointerId === this.drag.pointerId) this.abortDrag()
  }

  private abortDrag() {
    const d = this.drag
    if (!d) return
    this.drag = null
    const source = this.cells[d.from]
    if (source) {
      source.classList.remove('dragging')
      source.style.transform = ''
    }
    if (d.over !== null) this.cells[d.over]?.classList.remove('drop-target')
    try {
      this.root.releasePointerCapture(d.pointerId)
    } catch {
      /* déjà relâché */
    }
  }

  // --- clic-clic et clavier ---

  /** Premier appui : sélectionne ; second appui sur une autre case : échange ; re-appui : désélectionne. */
  private activate(pos: number) {
    if (!this.interactive) return
    if (this.selected === null) {
      this.setSelected(pos)
      this.announce(
        `${this.cells[pos].getAttribute('aria-label')} sélectionné. Choisissez la case avec laquelle l'échanger.`
      )
    } else if (this.selected === pos) {
      this.setSelected(null)
      this.announce('Sélection annulée.')
    } else {
      const from = this.selected
      this.selected = null
      this.commit(swap(this.order, from, pos), from, pos)
    }
  }

  private onKeyDown(e: KeyboardEvent) {
    if (!this.interactive) return
    const pos = this.cellAt(e.target)
    if (pos === null) return
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      this.activate(pos)
      return
    }
    if (e.key === 'Escape') {
      if (this.selected !== null) {
        e.preventDefault()
        this.setSelected(null)
        this.announce('Sélection annulée.')
      }
      return
    }
    const next = moveFocus(pos, e.key, this.rows, this.cols, e.ctrlKey || e.metaKey)
    if (next === null) return
    e.preventDefault()
    this.focusCell(next)
  }

  private setSelected(pos: number | null) {
    this.selected = pos
    this.cells.forEach((c, i) => {
      c.classList.toggle('selected', i === pos)
      c.setAttribute('aria-selected', String(i === pos))
    })
  }

  private announce(message: string) {
    this.status.textContent = message
  }

  private commit(next: number[], a: number, b: number) {
    this.selected = null
    this.order = next
    this.options = { ...this.options, order: next }
    this.updateCells()
    this.announce(
      `Échange : ${this.cells[a].getAttribute('aria-label')} ; ${this.cells[b].getAttribute('aria-label')}.`
    )
    this.onChange({ order: next.slice() })
  }
}
