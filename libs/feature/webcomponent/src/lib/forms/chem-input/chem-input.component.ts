import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Injector,
  Input,
  OnDestroy,
  Output,
  ViewChild,
  inject,
} from '@angular/core'
import { CssPipeModule } from '../../shared/pipes/css.pipe'
import { BaseModule } from '../../shared/components/base/base.module'
import { WebComponent, WebComponentHooks } from '../../web-component'
import { WebComponentChangeDetectorService } from '../../web-component-change-detector.service'
import { ChemInputComponentDefinition, type ChemInputState } from './chem-input'
import { ChemPart, equationParts, formulaParts, validateEquation, validateFormula } from './chem-input.utils'

/** Delay before the message under the field follows the typing, so that it does not flicker at each key. */
export const VALIDATION_DELAY = 200

let nextId = 0

interface Helper {
  insert: string
  label: string
}

const FORMULA_HELPERS: Helper[] = [
  { insert: '^', label: 'charge (^)' },
  { insert: '_g', label: 'gaz (_g)' },
  { insert: '_l', label: 'liquide (_l)' },
  { insert: '_s', label: 'solide (_s)' },
  { insert: '_aq', label: 'aqueux (_aq)' },
]

const EQUATION_HELPERS: Helper[] = [
  { insert: ' + ', label: 'plus (+)' },
  { insert: ' -> ', label: 'flèche (->)' },
  { insert: ' <-> ', label: 'équilibre (<->)' },
  ...FORMULA_HELPERS,
]

@Component({
  selector: 'wc-chem-input',
  templateUrl: 'chem-input.component.html',
  styleUrls: ['chem-input.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BaseModule, CssPipeModule],
})
@WebComponent(ChemInputComponentDefinition)
export class ChemInputComponent implements OnDestroy, WebComponentHooks<ChemInputState> {
  readonly injector = inject(Injector)
  private readonly changeDetector = inject(WebComponentChangeDetectorService)
  private readonly cdr = inject(ChangeDetectorRef)

  @Input() state!: ChemInputState
  @Output() stateChange = new EventEmitter<ChemInputState>()

  @ViewChild('field', { static: true }) field!: ElementRef<HTMLInputElement>

  protected readonly messageId = `wc-chem-input-message-${nextId++}`
  protected text = ''
  protected parts: ChemPart[] = []
  protected message = ''
  protected valid = false

  private timer?: ReturnType<typeof setTimeout>

  protected get helpers(): Helper[] {
    return this.state.mode === 'equation' ? EQUATION_HELPERS : FORMULA_HELPERS
  }

  onChangeState() {
    const value = this.state.value ?? ''
    if (value !== this.text) {
      this.text = value
      this.preview()
      this.validate()
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.timer)
  }

  protected async onInput(value: string): Promise<void> {
    this.text = value
    this.preview()
    // the value is written at once: the player reads the state as soon as the learner submits
    await this.changeDetector.ignore(this, () => {
      this.state.isFilled = !!value.trim()
      this.state.value = value
    })
    clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      this.validate()
      this.cdr.markForCheck()
    }, VALIDATION_DELAY)
  }

  /** Inserts a piece of notation at the position of the cursor, and puts the cursor after it. */
  protected async insert(helper: Helper): Promise<void> {
    if (this.state.disabled) return
    const input = this.field.nativeElement
    const start = input.selectionStart ?? this.text.length
    const end = input.selectionEnd ?? start
    const value = this.text.slice(0, start) + helper.insert + this.text.slice(end)
    input.value = value
    input.focus()
    input.setSelectionRange(start + helper.insert.length, start + helper.insert.length)
    await this.onInput(value)
  }

  private preview(): void {
    this.parts = this.state.mode === 'equation' ? equationParts(this.text) : formulaParts(this.text)
  }

  private validate(): void {
    if (!this.text.trim()) {
      this.message = ''
      this.valid = false
      return
    }
    const { ok, message } = this.state.mode === 'equation' ? validateEquation(this.text) : validateFormula(this.text)
    this.valid = ok
    this.message = ok
      ? this.state.mode === 'equation'
        ? 'Équation bien écrite.'
        : 'Formule bien écrite.'
      : message.charAt(0).toUpperCase() + message.slice(1) + '.'
  }
}
