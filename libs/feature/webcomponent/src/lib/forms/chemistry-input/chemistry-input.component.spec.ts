import { Component, EventEmitter, Input, Output } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import { chemistryInputState } from './chemistry-input'
import { chemistryInputComponent, VALIDATION_DELAY } from './chemistry-input.component'
import { CssPipeModule } from '../../shared/pipes/css.pipe'
import { CommonModule } from '@angular/common'

/** `wc-base` (the state editor of the debug mode) is not useful here and depends on Monaco. */
@Component({ selector: 'wc-base', template: '' })
class BaseStubComponent {
  @Input() state: unknown
  @Output() stateChange = new EventEmitter<unknown>()
}

describe('chemistryInputComponent', () => {
  let fixture: ComponentFixture<chemistryInputComponent>

  async function setup(state: Partial<chemistryInputState> = {}) {
    await TestBed.configureTestingModule({ imports: [chemistryInputComponent] })
      .overrideComponent(chemistryInputComponent, {
        set: { imports: [BaseStubComponent, CssPipeModule, CommonModule] },
      })
      .compileComponents()
    fixture = TestBed.createComponent(chemistryInputComponent)
    // the setter of the web component only replaces the given properties: the others keep their default
    fixture.componentInstance.state = state as chemistryInputState
    fixture.detectChanges()
    await fixture.whenStable()
  }

  const state = () => fixture.componentInstance.state
  const query = <T extends Element>(selector: string) => fixture.nativeElement.querySelector(selector) as T | null
  const input = () => query<HTMLInputElement>('input') as HTMLInputElement
  const preview = () => query<HTMLElement>('.preview') as HTMLElement
  const message = () => (query<HTMLElement>('.message') as HTMLElement).textContent?.trim()
  const helper = (text: string) =>
    Array.from(fixture.nativeElement.querySelectorAll('.helpers button') as NodeListOf<HTMLButtonElement>).find(
      (button) => button.textContent?.trim() === text
    ) as HTMLButtonElement

  async function type(value: string) {
    input().value = value
    input().dispatchEvent(new Event('input'))
    await fixture.whenStable()
  }

  async function waitValidation() {
    await new Promise((resolve) => setTimeout(resolve, VALIDATION_DELAY + 50))
    fixture.detectChanges()
  }

  it('writes the input in the state at once', async () => {
    await setup()
    await type('H2O')
    // the player reads the state when the learner clicks « Valider »: the value must already be there
    expect(state().value).toBe('H2O')
    expect(state().isFilled).toBe(true)
  })

  it('is not filled by blanks', async () => {
    await setup()
    await type('   ')
    expect(state().isFilled).toBe(false)
  })

  it('previews subscripts and charges while typing', async () => {
    await setup()
    await type('SO4^2-')
    fixture.detectChanges()
    expect(preview().textContent?.replace(/\s/g, '')).toBe('SO42−')
    expect(preview().querySelector('sub')?.textContent).toBe('4')
    expect(preview().querySelector('sup')?.textContent).toBe('2−')
  })

  it('shows the input as text, never as HTML', async () => {
    await setup()
    await type('<img src=x>')
    fixture.detectChanges()
    expect(preview().querySelector('img')).toBeNull()
    expect(preview().textContent).toContain('<img src=x>')
  })

  it('explains a malformed formula after a short delay, without blocking the answer', async () => {
    await setup()
    await type('Ca(OH')
    fixture.detectChanges()
    expect(message()).toBe('')
    await waitValidation()
    expect(message()).toBe('Parenthèse non fermée : "Ca(OH".')
    expect(state().value).toBe('Ca(OH')
  })

  it('confirms a well written equation', async () => {
    await setup({ mode: 'equation' })
    await type('CH4 + 2O2 -> CO2 + 2H2O')
    await waitValidation()
    expect(message()).toBe('Équation bien écrite.')
    expect(preview().textContent?.replace(/\s+/g, ' ').trim()).toBe('CH4 + 2O2 → CO2 + 2H2O')
  })

  it('validates the value given by the exercise without waiting', async () => {
    await setup({ value: 'Xx2' })
    expect(message()).toBe('Élément inconnu "Xx" dans la formule "Xx2".')
  })

  it('inserts a notation at the position of the cursor', async () => {
    await setup({ mode: 'equation' })
    await type('H2  O2')
    input().setSelectionRange(2, 4)
    helper('+').click()
    await fixture.whenStable()
    expect(state().value).toBe('H2 + O2')
    expect(input().selectionStart).toBe(5)
  })

  it('offers the arrows only for an equation', async () => {
    await setup({ mode: 'formula' })
    expect(helper('->')).toBeUndefined()
    expect(helper('_aq')).toBeDefined()
  })

  it('neither edits nor offers the helpers when disabled', async () => {
    await setup({ disabled: true, value: 'H2O' })

    expect(query('input')).toBeNull()
    expect(query('.helpers')).toBeNull()
    expect(preview().textContent).toContain('H2O')
  })
})
