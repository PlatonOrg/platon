/**
 * Vue de la grille à colorier, sans Angular : le composant lui passe l'état et reçoit
 * les changements de l'apprenant. Peut être testée seule dans un navigateur.
 */
import {
  CellPos,
  Grid,
  TileRules,
  cellAriaLabel,
  cellKey,
  clampInt,
  countFilled,
  cycleCell,
  fixedSet,
  keyboardNavigate,
  normalizeColors,
  normalizeGrid,
  normalizeLabels,
  normalizeSize,
  setCell,
  textToneFor,
} from './tile-grid.utils'

export interface TileGridViewOptions {
  rows: number
  cols: number
  values: number[][]
  colors: string[]
  labels: string[][]
  fixed: [number, number][]
  maxSelected: number
  cellSize: number
  disabled: boolean
}

export interface TileGridPatch {
  values: number[][]
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, attrs: Record<string, string> = {}) {
  const e = document.createElement(tag)
  e.className = className
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
  return e
}

export class TileGridView {
  private readonly root: HTMLDivElement
  private readonly status: HTMLDivElement
  private cells: HTMLDivElement[][] = []
  private rows = 0
  private cols = 0
  private grid: Grid = []
  private colors: string[] = []
  private labels: string[][] = []
  private rules: TileRules = { fixed: new Set(), maxSelected: 0 }
  private cellSize = 40
  private disabled = false
  private focusPos: CellPos = [0, 0]
  /** Couleur appliquée pendant un glisser, ou `null` hors glisser. */
  private paintColor: number | null = null
  private paintPointer: number | null = null
  private readonly listeners: (() => void)[] = []
  private resizeObserver?: ResizeObserver
  private availableWidth = 0

  constructor(
    host: HTMLElement,
    private readonly onChange: (patch: TileGridPatch) => void
  ) {
    this.root = el('div', 'wc-tile-grid-grid', {
      role: 'grid',
      'aria-label': 'Grille à colorier',
      'aria-multiselectable': 'true',
    })
    this.status = el('div', 'wc-tile-grid-status', { role: 'status', 'aria-live': 'polite' })
    host.appendChild(this.root)
    host.appendChild(this.status)

    this.listen(this.root, 'pointerdown', (e) => this.onPointerDown(e as PointerEvent))
    this.listen(this.root, 'pointermove', (e) => this.onPointerMove(e as PointerEvent))
    this.listen(this.root, 'pointerup', (e) => this.onPointerUp(e as PointerEvent))
    this.listen(this.root, 'pointercancel', (e) => this.onPointerUp(e as PointerEvent))
    this.listen(this.root, 'keydown', (e) => this.onKeyDown(e as KeyboardEvent))
    this.listen(this.root, 'focusin', (e) => this.onFocusIn(e as FocusEvent))
    // le clic droit sert à revenir à la couleur précédente
    this.listen(this.root, 'contextmenu', (e) => e.preventDefault())

    // les cases rapetissent pour tenir dans la largeur disponible (pas de défilement :
    // au doigt, glisser sur la grille colorie au lieu de faire défiler)
    const container = host.parentElement
    if (container && typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        const width = Math.floor(container.clientWidth)
        if (width !== this.availableWidth) {
          this.availableWidth = width
          if (this.rows) this.paint()
        }
      })
      this.resizeObserver.observe(container)
    }
  }

  /** Taille des cases : `cellSize`, réduite si la grille dépasse la largeur disponible. */
  private get effectiveCellSize(): number {
    if (this.availableWidth <= 0 || !this.cols) return this.cellSize
    const fit = Math.floor((this.availableWidth - 8) / this.cols) - 1
    return Math.max(12, Math.min(this.cellSize, fit))
  }

  /** Met la vue à jour d'après l'état. */
  render(options: TileGridViewOptions): void {
    const rows = normalizeSize(options.rows, 4)
    const cols = normalizeSize(options.cols, 6)
    this.colors = normalizeColors(options.colors)
    this.grid = normalizeGrid(options.values, rows, cols, this.colors.length)
    this.labels = normalizeLabels(options.labels, rows, cols)
    this.rules = { fixed: fixedSet(options.fixed), maxSelected: clampInt(options.maxSelected, 0, rows * cols, 0) }
    this.cellSize = clampInt(options.cellSize, 12, 200, 40)
    this.disabled = !!options.disabled
    if (rows !== this.rows || cols !== this.cols) this.build(rows, cols)
    this.focusPos = [Math.min(this.focusPos[0], rows - 1), Math.min(this.focusPos[1], cols - 1)]
    this.paint()
  }

  /** Grille normalisée actuellement affichée. */
  get values(): Grid {
    return this.grid.map((row) => [...row])
  }

  destroy(): void {
    this.resizeObserver?.disconnect()
    this.listeners.forEach((off) => off())
    this.root.remove()
    this.status.remove()
  }

  private listen(target: EventTarget, type: string, handler: (e: Event) => void) {
    target.addEventListener(type, handler)
    this.listeners.push(() => target.removeEventListener(type, handler))
  }

  /** Recrée les cases quand les dimensions changent. */
  private build(rows: number, cols: number) {
    this.root.textContent = ''
    this.cells = []
    for (let r = 0; r < rows; r++) {
      const row = el('div', 'wc-tile-grid-row', { role: 'row' })
      const line: HTMLDivElement[] = []
      for (let c = 0; c < cols; c++) {
        const cell = el('div', 'wc-tile-grid-cell', { role: 'gridcell', 'data-row': String(r), 'data-col': String(c) })
        row.appendChild(cell)
        line.push(cell)
      }
      this.root.appendChild(row)
      this.cells.push(line)
    }
    this.rows = rows
    this.cols = cols
    this.root.setAttribute('aria-rowcount', String(rows))
    this.root.setAttribute('aria-colcount', String(cols))
  }

  /** Met à jour l'apparence et les attributs de toutes les cases. */
  private paint() {
    const cellSize = this.effectiveCellSize
    const size = `${cellSize}px`
    this.root.classList.toggle('disabled', this.disabled)
    this.root.setAttribute('aria-disabled', String(this.disabled))
    this.root.style.fontSize = `${Math.max(10, Math.round(cellSize * 0.4))}px`
    const n = this.colors.length
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cell = this.cells[r][c]
        const color = this.grid[r][c]
        const isFixed = this.rules.fixed.has(cellKey(r, c))
        const text = this.labels[r][c]
        cell.style.width = size
        cell.style.height = size
        cell.style.backgroundColor = this.colors[color]
        cell.textContent = text
        cell.dataset['color'] = String(color)
        cell.classList.toggle('filled', color !== 0)
        cell.classList.toggle('fixed', isFixed)
        const focused = r === this.focusPos[0] && c === this.focusPos[1]
        cell.tabIndex = !this.disabled && focused ? 0 : -1
        cell.setAttribute('aria-label', cellAriaLabel(r, c, color, n, isFixed, text))
        cell.setAttribute('aria-selected', String(color !== 0))
        cell.setAttribute('aria-readonly', String(this.disabled || isFixed))
      }
    }
    // texte clair sur fond foncé, foncé sur fond clair ; seconde passe pour ne calculer
    // les styles qu'une fois toutes les couleurs posées (couleurs CSS quelconques, variables...)
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cell = this.cells[r][c]
        cell.classList.remove('tone-light', 'tone-dark')
        if (this.labels[r][c] && this.grid[r][c] !== 0) {
          const tone = textToneFor(getComputedStyle(cell).backgroundColor)
          if (tone) cell.classList.add(`tone-${tone}`)
        }
      }
    }
  }

  private cellFromPoint(x: number, y: number): CellPos | null {
    const target = document.elementFromPoint(x, y)
    return this.cellOf(target)
  }

  private cellOf(target: EventTarget | null): CellPos | null {
    const cell = target instanceof Element ? target.closest('.wc-tile-grid-cell') : null
    if (!cell || !this.root.contains(cell)) return null
    return [Number(cell.getAttribute('data-row')), Number(cell.getAttribute('data-col'))]
  }

  private focusCell(pos: CellPos) {
    const [pr, pc] = this.focusPos
    this.focusPos = pos
    this.cells[pr]?.[pc]?.setAttribute('tabindex', '-1')
    const cell = this.cells[pos[0]][pos[1]]
    if (!this.disabled) {
      cell.tabIndex = 0
      cell.focus({ preventScroll: false })
    }
  }

  private onFocusIn(e: FocusEvent) {
    const pos = this.cellOf(e.target)
    if (pos && (pos[0] !== this.focusPos[0] || pos[1] !== this.focusPos[1])) this.focusCell(pos)
  }

  private onPointerDown(e: PointerEvent) {
    if (this.disabled) return
    const pos = this.cellOf(e.target)
    if (!pos) return
    if (e.button !== 0 && e.button !== 2) return
    e.preventDefault()
    this.focusCell(pos)
    const direction = e.button === 2 || e.shiftKey ? -1 : 1
    const next = cycleCell(this.grid, pos[0], pos[1], direction, this.colors.length, this.rules)
    if (!next) {
      this.refused(pos)
      return
    }
    this.paintColor = next[pos[0]][pos[1]]
    this.paintPointer = e.pointerId
    try {
      this.root.setPointerCapture(e.pointerId)
    } catch {
      /* pointeur synthétique */
    }
    this.commit(next)
  }

  private onPointerMove(e: PointerEvent) {
    if (this.paintColor === null || e.pointerId !== this.paintPointer) return
    e.preventDefault()
    const pos = this.cellFromPoint(e.clientX, e.clientY)
    if (!pos) return
    const next = setCell(this.grid, pos[0], pos[1], this.paintColor, this.rules)
    if (next) this.commit(next)
  }

  private onPointerUp(e: PointerEvent) {
    if (e.pointerId !== this.paintPointer) return
    this.paintColor = null
    this.paintPointer = null
    try {
      this.root.releasePointerCapture(e.pointerId)
    } catch {
      /* déjà relâché */
    }
  }

  private onKeyDown(e: KeyboardEvent) {
    if (this.disabled) return
    const pos = this.cellOf(e.target) ?? this.focusPos
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault()
      const next = cycleCell(this.grid, pos[0], pos[1], e.shiftKey ? -1 : 1, this.colors.length, this.rules)
      if (next) this.commit(next)
      else this.refused(pos)
      return
    }
    const target = keyboardNavigate(pos, e.key, this.rows, this.cols, e.ctrlKey || e.metaKey)
    if (!target) return
    e.preventDefault()
    this.focusCell(target)
  }

  /** Signale un changement refusé (case fixe ou nombre maximal de cases atteint). */
  private refused(pos: CellPos) {
    let message = ''
    if (this.rules.fixed.has(cellKey(pos[0], pos[1]))) message = 'Cette case ne peut pas être modifiée.'
    else if (this.rules.maxSelected > 0 && countFilled(this.grid) >= this.rules.maxSelected)
      message = `Vous ne pouvez pas colorier plus de ${this.rules.maxSelected} case${this.rules.maxSelected > 1 ? 's' : ''}.`
    this.status.textContent = message
  }

  private commit(next: Grid) {
    this.grid = next
    this.status.textContent = ''
    this.paint()
    this.onChange({ values: this.values })
  }
}
