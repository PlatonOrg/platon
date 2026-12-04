/**
 * Vue de l'horloge en SVG, sans Angular : le composant lui passe l'état et reçoit
 * les changements de l'apprenant. Peut être testée seule dans un navigateur.
 */
import {
  ClockHand,
  ClockTime,
  angleOf,
  formatTime,
  handAngles,
  keyboardMove,
  minuteFromAngle,
  moveHourHand,
  moveMinuteHand,
  normalizeStep,
  normalizeTime,
} from './clock.utils'

export interface ClockViewOptions extends ClockTime {
  mode: 'set' | 'read'
  step: number
  linked: boolean
  showNumbers: boolean
  size: number
  disabled: boolean
}

const SVG = 'http://www.w3.org/2000/svg'

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) {
  const el = document.createElementNS(SVG, tag)
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v))
  return el
}

export class ClockView {
  private readonly root: SVGSVGElement
  private readonly numbers: SVGGElement
  private readonly hands: Record<ClockHand, SVGGElement>
  private options!: ClockViewOptions
  private dragging: ClockHand | null = null
  private readonly listeners: (() => void)[] = []

  constructor(
    host: HTMLElement,
    private readonly onChange: (time: ClockTime) => void
  ) {
    this.root = svg('svg', { viewBox: '-100 -100 200 200', class: 'wc-clock-svg', role: 'group' })
    this.root.appendChild(svg('circle', { r: 96, class: 'wc-clock-face' }))

    const ticks = svg('g', { class: 'wc-clock-ticks' })
    for (let i = 0; i < 60; i++) {
      const major = i % 5 === 0
      const line = svg('line', {
        x1: 0,
        y1: -92,
        x2: 0,
        y2: major ? -82 : -87,
        class: major ? 'wc-clock-tick major' : 'wc-clock-tick',
        transform: `rotate(${i * 6})`,
      })
      ticks.appendChild(line)
    }
    this.root.appendChild(ticks)

    this.numbers = svg('g', { class: 'wc-clock-numbers', 'aria-hidden': 'true' })
    for (let n = 1; n <= 12; n++) {
      const a = (n * 30 * Math.PI) / 180
      const text = svg('text', {
        x: (70 * Math.sin(a)).toFixed(2),
        y: (-70 * Math.cos(a)).toFixed(2),
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        class: 'wc-clock-number',
      })
      text.textContent = String(n)
      this.numbers.appendChild(text)
    }
    this.root.appendChild(this.numbers)

    this.hands = {
      hour: this.createHand('hour', 50, 'Aiguille des heures'),
      minute: this.createHand('minute', 78, 'Aiguille des minutes'),
    }
    this.root.appendChild(svg('circle', { r: 5, class: 'wc-clock-center' }))
    host.appendChild(this.root)

    this.listen(this.root, 'pointerdown', (e) => this.onPointerDown(e as PointerEvent))
    this.listen(this.root, 'pointermove', (e) => this.onPointerMove(e as PointerEvent))
    this.listen(this.root, 'pointerup', (e) => this.onPointerUp(e as PointerEvent))
    this.listen(this.root, 'pointercancel', (e) => this.onPointerUp(e as PointerEvent))
  }

  /** Met la vue à jour d'après l'état. */
  render(options: ClockViewOptions): void {
    this.options = { ...options, ...normalizeTime(options.hours, options.minutes), step: normalizeStep(options.step) }
    const size = Number(options.size) > 0 ? Number(options.size) : 240
    this.root.setAttribute('width', String(size))
    this.root.setAttribute('height', String(size))
    this.root.classList.toggle('readonly', !this.interactive)
    this.root.setAttribute('aria-label', `Horloge : ${formatTime(this.options)}`)
    this.numbers.style.display = options.showNumbers === false ? 'none' : ''

    const angles = handAngles(this.options, !!options.linked)
    for (const hand of ['hour', 'minute'] as ClockHand[]) {
      const g = this.hands[hand]
      g.setAttribute('transform', `rotate(${angles[hand].toFixed(3)})`)
      g.setAttribute('tabindex', this.interactive ? '0' : '-1')
      g.setAttribute('aria-disabled', String(!this.interactive))
      g.setAttribute('aria-valuenow', String(hand === 'hour' ? this.options.hours : this.options.minutes))
      g.setAttribute('aria-valuetext', formatTime(this.options))
    }
  }

  destroy(): void {
    this.listeners.forEach((off) => off())
    this.root.remove()
  }

  private get interactive(): boolean {
    return !!this.options && this.options.mode !== 'read' && !this.options.disabled
  }

  private createHand(hand: ClockHand, length: number, label: string): SVGGElement {
    const g = svg('g', {
      class: `wc-clock-hand ${hand}`,
      role: 'slider',
      'aria-label': label,
      'aria-valuemin': 0,
      'aria-valuemax': hand === 'hour' ? 11 : 59,
      'data-hand': hand,
    })
    g.appendChild(svg('line', { x1: 0, y1: 12, x2: 0, y2: -length, class: 'wc-clock-hand-line' }))
    // zone de saisie plus large que l'aiguille, pour le doigt
    g.appendChild(svg('line', { x1: 0, y1: 0, x2: 0, y2: -length, class: 'wc-clock-hand-hit' }))
    this.listen(g, 'keydown', (e) => this.onKeyDown(hand, e as KeyboardEvent))
    this.root.appendChild(g)
    return g
  }

  private listen(target: EventTarget, type: string, handler: (e: Event) => void) {
    target.addEventListener(type, handler)
    this.listeners.push(() => target.removeEventListener(type, handler))
  }

  /** Angle et distance relative (0 au centre, 1 au bord) d'un événement pointeur. */
  private polar(e: PointerEvent): { angle: number; radius: number } {
    const rect = this.root.getBoundingClientRect()
    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const dx = e.clientX - cx
    const dy = e.clientY - cy
    return { angle: angleOf(dx, dy), radius: Math.hypot(dx, dy) / (rect.width / 2) }
  }

  private onPointerDown(e: PointerEvent) {
    if (!this.interactive) return
    const target = (e.target as Element).closest('[data-hand]')
    let hand = target?.getAttribute('data-hand') as ClockHand | null
    if (!hand) {
      // clic sur le cadran : près du centre l'aiguille des heures, sinon celle des minutes
      hand = this.polar(e).radius < 0.55 ? 'hour' : 'minute'
    }
    this.dragging = hand
    try {
      this.root.setPointerCapture(e.pointerId)
    } catch {
      /* pointeur synthétique */
    }
    this.hands[hand].focus({ preventScroll: true })
    e.preventDefault()
    this.moveTo(e, true)
  }

  private onPointerMove(e: PointerEvent) {
    if (!this.dragging) return
    e.preventDefault()
    this.moveTo(e)
  }

  private onPointerUp(e: PointerEvent) {
    if (!this.dragging) return
    this.dragging = null
    try {
      this.root.releasePointerCapture(e.pointerId)
    } catch {
      /* déjà relâché */
    }
  }

  /** `first` : premier point d'un geste (clic sur le cadran) : on ne déduit pas de passage par midi. */
  private moveTo(e: PointerEvent, first = false) {
    if (!this.dragging) return
    const { angle } = this.polar(e)
    const o = this.options
    const next =
      this.dragging === 'minute'
        ? moveMinuteHand(o, minuteFromAngle(angle, o.step), o.linked && !first)
        : moveHourHand(o, angle, o.linked)
    this.commit(next)
  }

  private onKeyDown(hand: ClockHand, e: KeyboardEvent) {
    if (!this.interactive) return
    const next = keyboardMove(this.options, hand, e.key, this.options.step, this.options.linked)
    if (!next) return
    e.preventDefault()
    this.commit(next)
  }

  private commit(next: ClockTime) {
    if (next.hours === this.options.hours && next.minutes === this.options.minutes) return
    this.options = { ...this.options, ...next }
    this.render(this.options)
    this.onChange(next)
  }
}
