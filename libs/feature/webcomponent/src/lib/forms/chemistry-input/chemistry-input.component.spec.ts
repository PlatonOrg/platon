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
    fixture.detectChanges()
  }

  const state = () => fixture.componentInstance.state
  const query = <T extends Element>(selector: string) => fixture.nativeElement.querySelector(selector) as T | null
  const input = () => query<HTMLInputElement>('input') as HTMLInputElement
  const preview = () => query<HTMLElement>('.preview') as HTMLElement
  const message = () => (query<HTMLElement>('.message') as HTMLElement).textContent?.trim()
  const helpers = () =>
    Array.from(fixture.nativeElement.querySelectorAll('.helpers button') as NodeListOf<HTMLButtonElement>)

  const helper = (text: string) => helpers().find((button) => button.textContent?.trim() === text)

  async function type(value: string) {
    const field = input()
    if (!field) {
      throw new Error('The input field is not available.')
    }

    field.value = value
    field.dispatchEvent(new Event('input'))
    await fixture.whenStable()
    fixture.detectChanges()
  }

  async function waitValidation() {
    await new Promise((resolve) => setTimeout(resolve, VALIDATION_DELAY + 50))
    fixture.detectChanges()
  }

  async function updateState(value: Partial<chemistryInputState>) {
    fixture.componentInstance.state = value as chemistryInputState
    fixture.detectChanges()
    await fixture.whenStable()
    fixture.detectChanges()
  }

  describe('input and preview', () => {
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
      expect(preview()?.textContent?.replace(/\s/g, '')).toBe('SO42−')
      expect(preview()?.querySelector('sub')?.textContent).toBe('4')
      expect(preview()?.querySelector('sup')?.textContent).toBe('2−')
    })

    it('shows the input as text, never as HTML', async () => {
      await setup()
      await type('<img src=x>')
      expect(preview()?.querySelector('img')).toBeNull()
      expect(preview()?.textContent).toContain('<img src=x>')
    })
  })

  describe('validation', () => {
    it('explains a malformed formula after a short delay, without blocking the answer', async () => {
      await setup()
      await type('Ca(OH')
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
      expect(preview()?.textContent?.replace(/\s+/g, ' ').trim()).toBe('CH4 + 2O2 → CO2 + 2H2O')
    })

    it('validates the value given by the exercise without waiting', async () => {
      await setup({ value: 'Xx2' })
      expect(message()).toBe('Élément inconnu "Xx" dans la formule "Xx2".')
    })
  })

  describe('helpers visibility', () => {
    it('offers the formula helpers', async () => {
      await setup({ mode: 'formula' })
      const labels = helpers().map((button) => button.textContent?.trim())
      expect(labels).toEqual(expect.arrayContaining(['^', '_g', '_l', '_s', '_aq']))
      expect(helper('->')).toBeUndefined()
      expect(helper('<->')).toBeUndefined()
    })

    it('offers the equation helpers', async () => {
      await setup({ mode: 'equation' })
      const labels = helpers().map((button) => button.textContent?.trim())
      expect(labels).toEqual(expect.arrayContaining(['^', '+', '->', '<->', '_g', '_l', '_s', '_aq']))
    })

    it('does not offer helpers when helpers is false', async () => {
      await setup({ helpers: false })
      expect(query('.helpers')).toBeNull()
    })

    it('updates the helpers when the mode changes', async () => {
      await setup({ mode: 'formula' })
      expect(helper('->')).toBeUndefined()
      expect(helper('_aq')).toBeDefined()
      await updateState({ mode: 'equation' })
      expect(helper('->')).toBeDefined()
      expect(helper('<->')).toBeDefined()
    })
  })

  describe('helper insertion', () => {
    it('inserts a notation at the position of the cursor', async () => {
      await setup({ mode: 'equation' })
      await type('H2  O2')
      input()!.setSelectionRange(2, 4)
      helper('+')!.click()
      await fixture.whenStable()
      fixture.detectChanges()
      expect(state().value).toBe('H2 + O2')
      expect(input()?.selectionStart).toBe(5)
    })

    it('inserts a notation at the beginning of the input', async () => {
      await setup({ mode: 'equation' })
      await type('H2O')
      input()!.setSelectionRange(0, 0)
      helper('+')!.click()
      expect(state().value).toBe(' + H2O')
      expect(input()?.selectionStart).toBe(3)
    })

    it('inserts a notation at the end of the input', async () => {
      await setup({ mode: 'equation' })
      await type('H2O')
      input()!.setSelectionRange(3, 3)
      helper('+')!.click()
      expect(state().value).toBe('H2O + ')
      expect(input()?.selectionStart).toBe(6)
    })

    it('replaces the selected text with the notation', async () => {
      await setup({ mode: 'equation' })
      await type('H2O + O2')
      input()!.setSelectionRange(4, 8) // select "+ O2"
      helper('->')!.click()
      expect(state().value).toBe('H2O  -> ')
      expect(input()?.selectionStart).toBe(8)
    })

    it('updates the filled state after inserting a notation', async () => {
      await setup({ mode: 'equation' })
      await type('H2O')
      input()!.setSelectionRange(3, 3)
      helper('+')!.click()
      expect(state().value).toBe('H2O + ')
      expect(state().isFilled).toBe(true)
    })

    it('updates the preview after inserting a notation', async () => {
      await setup({ mode: 'equation' })
      await type('H2O  O2')
      input()!.setSelectionRange(4, 5)
      helper('+')!.click()
      expect(preview()?.textContent).toContain('+')
    })

    it('does not insert helpers when they are disabled', async () => {
      await setup({ helpers: false, value: 'H2O' })
      expect(query('.helpers')).toBeNull()
    })
  })

  describe('focus and mouse interactions', () => {
    it('restores focus to the input after clicking a helper', async () => {
      await setup({ mode: 'equation' })
      await type('H2O')
      helper('+')!.click()
      expect(document.activeElement).toBe(input())
    })

    it('prevents the default mousedown behavior on helper buttons', async () => {
      await setup({ mode: 'equation' })
      const button = helper('+')!
      const event = new MouseEvent('mousedown', {
        bubbles: true,
        cancelable: true,
      })
      button.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(true)
    })
  })

  describe('dynamic disabled state', () => {
    it('does not offer helpers when disabled', async () => {
      await setup({ mode: 'equation', disabled: true, value: 'H2O' })
      expect(query('.helpers')).toBeNull()
    })

    it('removes helpers when the component becomes disabled', async () => {
      await setup({ mode: 'equation' })
      expect(helper('+')).toBeDefined()
      await updateState({ disabled: true })
      expect(query('.helpers')).toBeNull()
    })

    it('restores helpers when the component is enabled again', async () => {
      await setup({ mode: 'equation', disabled: true })
      await updateState({ disabled: false })
      expect(helper('+')).toBeDefined()
    })
  })

  describe('disabled rendering', () => {
    it('does not render an editable input or helpers when disabled', async () => {
      await setup({ disabled: true, value: 'H2O' })
      // The disabled template displays the preview instead of the input.
      expect(input()).toBeNull()
      expect(query('.helpers')).toBeNull()
      expect(preview()?.textContent).toContain('H2O')
    })
  })
})
