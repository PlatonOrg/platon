import { Component, EventEmitter, Input, Output } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import * as OCL from 'openchemlib'
import type { CanvasEditorOptions, Molecule, OnChangeListenerCallback } from 'openchemlib'
import type { MoleculeEditorState } from './molecule-editor'
import { MoleculeEditorComponent } from './molecule-editor.component'
import { loadOpenChemLib } from '../../shared/chemistry/openchemlib'

jest.mock('../../shared/chemistry/openchemlib', () => ({
  ...jest.requireActual('../../shared/chemistry/openchemlib'),
  loadOpenChemLib: jest.fn(),
}))

/** `wc-base` (the state editor of the debug mode) is not useful here and depends on Monaco. */
@Component({ selector: 'wc-base', template: '' })
class BaseStubComponent {
  @Input() state: unknown
  @Output() stateChange = new EventEmitter<unknown>()
}

/**
 * jsdom has no canvas: the editor of OpenChemLib is replaced by this one, which keeps what it is given. Like the
 * real one, it puts its toolbar, a canvas, at the root of a shadow tree, and notes the pointer events it receives.
 */
class FakeCanvasEditor {
  static instances: FakeCanvasEditor[] = []
  molecule: Molecule = new OCL.Molecule(0, 0)
  listener?: OnChangeListenerCallback
  isDestroyed = false
  /** Whether its element was enlarged when the editor measured it, at its creation. */
  readonly createdScaled: boolean
  readonly toolbar = document.createElement('canvas')
  readonly toolbarEvents: string[] = []
  private readonly host = document.createElement('div')

  constructor(readonly element: HTMLElement, readonly options: CanvasEditorOptions = {}) {
    FakeCanvasEditor.instances.push(this)
    this.createdScaled = element.classList.contains('scaled')
    this.host.attachShadow({ mode: 'open' }).append(this.toolbar)
    element.append(this.host)
    for (const type of ['pointerdown', 'click']) {
      this.toolbar.addEventListener(type, () => this.toolbarEvents.push(type))
    }
  }

  setMolecule(molecule: Molecule) {
    this.molecule = molecule
  }
  getMolecule() {
    return this.molecule
  }
  setOnChangeListener(listener: OnChangeListenerCallback) {
    this.listener = listener
  }
  removeOnChangeListener() {
    this.listener = undefined
  }
  destroy() {
    this.isDestroyed = true
    this.host.remove()
  }

  /** What the editor does when the learner draws: it changes its molecule, then tells its listener. */
  draw(smiles: string, isUserEvent = true) {
    this.molecule = OCL.Molecule.fromSmiles(smiles)
    this.listener?.({ type: 'molecule', isUserEvent })
  }
}

describe('MoleculeEditorComponent', () => {
  let fixture: ComponentFixture<MoleculeEditorComponent>
  const load = loadOpenChemLib as jest.MockedFunction<typeof loadOpenChemLib>

  beforeEach(() => {
    FakeCanvasEditor.instances = []
    load.mockResolvedValue({ ...OCL, CanvasEditor: FakeCanvasEditor } as unknown as typeof OCL)
  })

  async function stable() {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges()
      await fixture.whenStable()
    }
    fixture.detectChanges()
  }

  async function setup(state: Partial<MoleculeEditorState> = {}) {
    await TestBed.configureTestingModule({ imports: [MoleculeEditorComponent] })
      .overrideComponent(MoleculeEditorComponent, {
        set: { imports: [BaseStubComponent] },
      })
      .compileComponents()
    fixture = TestBed.createComponent(MoleculeEditorComponent)
    // the setter of the web component only replaces the given properties: the others keep their default
    fixture.componentInstance.state = state as MoleculeEditorState
    await stable()
  }

  async function updateState(value: Partial<MoleculeEditorState>) {
    fixture.componentInstance.state = value as MoleculeEditorState
    await stable()
  }

  const state = () => fixture.componentInstance.state
  const editor = () => FakeCanvasEditor.instances[FakeCanvasEditor.instances.length - 1]
  const query = <T extends Element>(selector: string) => fixture.nativeElement.querySelector(selector) as T | null
  const field = () => query<HTMLInputElement>('.smiles input') as HTMLInputElement
  const text = (selector: string) => query(selector)?.textContent?.replace(/\s+/g, ' ').trim()

  async function typeSmiles(value: string) {
    field().value = value
    field().dispatchEvent(new Event('change'))
    await stable()
  }

  describe('loading', () => {
    it('says the editor is loading until the library arrives', async () => {
      let resolve!: (ocl: typeof OCL) => void
      load.mockReturnValue(new Promise((r) => (resolve = r)))
      await setup()
      expect(text('.status')).toBe("Chargement de l'éditeur de molécules…")
      expect(field().disabled).toBe(true)

      resolve({ ...OCL, CanvasEditor: FakeCanvasEditor } as unknown as typeof OCL)
      await stable()
      expect(query('.status')).toBeNull()
      expect(field().disabled).toBe(false)
    })

    it('draws in its own element, editable', async () => {
      await setup()
      expect(FakeCanvasEditor.instances).toHaveLength(1)
      expect(editor().element).toBe(query('.stage'))
      expect(editor().createdScaled).toBe(false)
      expect(query('.stage')?.classList).toContain('scaled')
      expect(editor().options.readOnly).toBe(false)
      expect(query('.canvas')?.getAttribute('aria-label')).toBe('Éditeur de molécule')
      expect(text('.guide summary')).toBe('Comment dessiner ?')
    })

    it('tells the learner when the library cannot be loaded', async () => {
      jest.spyOn(console, 'error').mockImplementation(() => undefined)
      load.mockRejectedValue(new Error('ChunkLoadError'))
      await setup()
      expect(text('[role=alert]')).toBe("L'éditeur de molécules n'a pas pu être chargé. Rechargez la page.")
      expect(FakeCanvasEditor.instances).toHaveLength(0)
    })
  })

  describe('molecule given by the exercise', () => {
    it('shows a SMILES and derives the formats a grader compares, without filling the answer', async () => {
      await setup({ value: 'OCC' })
      expect(editor().molecule.toIsomericSmiles()).toBe('CCO')
      expect(state()).toMatchObject({
        value: 'OCC',
        smiles: 'CCO',
        idcode: 'eMHAIh@',
        formula: 'C2H6O',
        isFilled: false,
      })
      expect(field().value).toBe('CCO')
      expect(text('.formula .value')).toBe('C2H6O')
      expect(query('.formula sub')?.textContent).toBe('2')
    })

    it('shows a MOLfile', async () => {
      await setup({ value: OCL.Molecule.fromSmiles('CC(=O)[O-]').toMolfile() })
      expect(editor().molecule.toIsomericSmiles()).toBe('CC([O-])=O')
      expect(state().formula).toBe('C2H3O2^-')
      expect(query('.formula sup')?.textContent).toBe('−')
    })

    it('explains a value it cannot read and shows an empty editor', async () => {
      await setup({ value: 'Xyz' })
      expect(text('.message')).toBe(
        "La molécule donnée par l'exercice n'a pas pu être lue. Le SMILES « Xyz » n'est pas valide."
      )
      expect(editor().molecule.getAllAtoms()).toBe(0)
      expect(state().smiles).toBe('')
    })

    it('shows the new molecule when the exercise changes the value', async () => {
      await setup({ value: 'CCO' })
      await updateState({ value: 'c1ccccc1' })
      expect(editor().molecule.toIsomericSmiles()).toBe('c1ccccc1')
      expect(state().formula).toBe('C6H6')
      expect(FakeCanvasEditor.instances).toHaveLength(1)
    })
  })

  describe('answer', () => {
    it('writes the drawing in the state at once', async () => {
      await setup()
      editor().draw('CC(=O)O')
      await stable()
      // the player reads the state when the learner clicks « Valider »: the answer must already be there
      expect(state().value).toContain('M  END')
      expect(OCL.Molecule.fromMolfile(state().value).getIDCode()).toBe(state().idcode)
      expect(state()).toMatchObject({ smiles: 'CC(O)=O', formula: 'C2H4O2', isFilled: true })
      expect(field().value).toBe('CC(O)=O')
    })

    it('keeps the drawing when the state comes back with the MOLfile it wrote', async () => {
      await setup()
      editor().draw('CCO')
      await stable()
      const drawn = editor().molecule
      await updateState({ value: state().value })
      expect(editor().molecule).toBe(drawn)
    })

    it('is not filled by an empty drawing', async () => {
      await setup({ value: 'CCO' })
      editor().draw('')
      await stable()
      expect(state()).toMatchObject({ value: '', smiles: '', idcode: '', formula: '', isFilled: false })
    })

    it('ignores the changes the editor makes by itself', async () => {
      await setup({ value: 'CCO' })
      editor().draw('CCCC', false)
      await stable()
      expect(state()).toMatchObject({ value: 'CCO', smiles: 'CCO', isFilled: false })
    })
  })

  describe('SMILES field', () => {
    it('is announced by the help of the editor', async () => {
      await setup()
      const ids = query('.canvas')?.getAttribute('aria-describedby')?.split(' ') ?? []
      const help = ids.map((id) => fixture.nativeElement.querySelector(`#${id}`)?.textContent?.trim())
      expect(help).toEqual([
        'Dessinez à la souris ou au doigt : choisissez un outil à gauche, puis cliquez ou touchez la zone de dessin.',
        'Au clavier, saisissez la molécule en SMILES dans le champ, puis validez avec Entrée.',
      ])
    })

    it('draws the molecule typed as a SMILES', async () => {
      await setup()
      await typeSmiles('C[NH3+]')
      expect(editor().molecule.toIsomericSmiles()).toBe('C[NH3+]')
      expect(state()).toMatchObject({ smiles: 'C[NH3+]', formula: 'CH6N^+', isFilled: true })
      expect(state().value).toContain('M  END')
    })

    it('reads a SMILES validated with Enter once', async () => {
      await setup()
      const read = jest.spyOn(OCL.Molecule, 'fromSmiles')
      field().value = 'C1CC'
      // Enter in a text field: the browser sends the key, then commits the change
      field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
      field().dispatchEvent(new Event('change'))
      await stable()
      expect(read).toHaveBeenCalledTimes(1)
      expect(text('.message')).toBe("Le SMILES « C1CC » n'est pas valide.")
      read.mockRestore()
    })

    it('explains an invalid SMILES and keeps the drawing', async () => {
      await setup()
      editor().draw('CCO')
      await stable()
      await typeSmiles('C1CC')
      expect(text('.message')).toBe("Le SMILES « C1CC » n'est pas valide.")
      expect(field().getAttribute('aria-describedby')).toBe(query('.message')?.id)
      expect(state().smiles).toBe('CCO')
      expect(editor().molecule.toIsomericSmiles()).toBe('CCO')
    })

    it('clears the message once the learner types back the SMILES shown', async () => {
      await setup()
      editor().draw('CCO')
      await stable()
      await typeSmiles('C1CC')
      await typeSmiles('CCO')
      expect(text('.message')).toBe('')
      expect(field().getAttribute('aria-describedby')).toBeNull()
    })

    it('clears the message once the learner draws again', async () => {
      await setup()
      await typeSmiles('C1CC')
      editor().draw('CC')
      await stable()
      expect(text('.message')).toBe('')
    })

    it('is hidden when showSmiles is false, and still answered', async () => {
      await setup({ showSmiles: false })
      editor().draw('CCO')
      await stable()
      expect(state().smiles).toBe('CCO')
      expect(query('.smiles')).toBeNull()
      expect(text('.help')).toBe(
        'Dessinez à la souris ou au doigt : choisissez un outil à gauche, puis cliquez ou touchez la zone de dessin.'
      )
    })
  })

  describe('formula', () => {
    it('is hidden when showFormula is false, and still answered', async () => {
      await setup({ value: 'CCO', showFormula: false })
      expect(query('.formula')).toBeNull()
      expect(state().formula).toBe('C2H6O')
    })
  })

  describe('history', () => {
    const shown = () => editor().molecule.toIsomericSmiles()
    /** A click at a point of the toolbar, in pixels of the editor: jsdom lays nothing out, the toolbar is at 0, 0. */
    const clickToolbar = async (x: number, y: number) => {
      for (const type of ['pointerdown', 'click']) {
        editor().toolbar.dispatchEvent(
          new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, composed: true, cancelable: true })
        )
      }
      await stable()
    }
    // the first row of the toolbar: « clear all », then « undo »
    const clearAll = () => clickToolbar(10, 10)
    const undo = () => clickToolbar(30, 10)
    const press = async (key: string, options: KeyboardEventInit = {}) => {
      const event = new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true, ...options })
      query('.stage')?.dispatchEvent(event)
      await stable()
      return event
    }
    const draw = async (...molecules: string[]) => {
      for (const smiles of molecules) {
        editor().draw(smiles)
        await stable()
      }
    }

    it('undoes with the arrow of the toolbar, back to the molecule given by the exercise', async () => {
      await setup({ value: 'C' })
      await draw('CC', 'CCC', 'CCCO')

      await undo()
      await undo()
      expect(shown()).toBe('CC')
      expect(state()).toMatchObject({ smiles: 'CC', formula: 'C2H6', isFilled: true })
      await undo()
      await undo()
      expect(shown()).toBe('C')
      expect(editor().toolbarEvents).toEqual([])
    })

    it('finds the buttons on the enlarged toolbar', async () => {
      await setup({ value: 'C' })
      await draw('CC', 'CCC')
      Object.defineProperty(editor().toolbar, 'offsetWidth', { value: 46 })
      editor().toolbar.getBoundingClientRect = () => ({ left: 0, top: 0, width: 46 * 1.3 } as DOMRect)

      // 26 pixels on screen, 20 in the editor: the cross, not the arrow
      await clickToolbar(26, 10)
      expect(shown()).toBe('C')
      await clickToolbar(30 * 1.3, 10)
      expect(shown()).toBe('CCC')
    })

    it('leaves the other tools to the editor', async () => {
      await setup()
      await draw('CC', 'CCC')
      await clickToolbar(30, 30)
      expect(shown()).toBe('CCC')
      expect(editor().toolbarEvents).toEqual(['pointerdown', 'click'])
    })

    it('undoes back to an empty drawing, which is not filled', async () => {
      await setup()
      await draw('CC')
      await undo()
      expect(editor().molecule.getAllAtoms()).toBe(0)
      expect(state()).toMatchObject({ value: '', smiles: '', isFilled: false })
    })

    it('records a molecule typed as a SMILES', async () => {
      await setup()
      await typeSmiles('CCN')
      await draw('CCNC')
      await undo()
      expect(shown()).toBe('CCN')
      expect(field().value).toBe('CCN')
    })

    it('gives the molecule of the exercise back with the cross of the toolbar, as a step that can be undone', async () => {
      await setup({ value: 'c1ccccc1' })
      await draw('Oc1ccccc1')

      await clearAll()
      expect(shown()).toBe('c1ccccc1')
      await undo()
      expect(shown()).toBe('Oc1ccccc1')
      expect(editor().toolbarEvents).toEqual([])
    })

    it('clears the drawing with the cross when the exercise gives no molecule', async () => {
      await setup()
      await draw('CCO')
      await clearAll()
      expect(state()).toMatchObject({ value: '', smiles: '', isFilled: false })
    })

    it('starts over when the exercise gives another molecule', async () => {
      await setup({ value: 'CCO' })
      await draw('CCOC')
      await updateState({ value: 'c1ccccc1' })
      await undo()
      expect(shown()).toBe('c1ccccc1')
    })

    it('keeps the history and the molecule of the exercise when the editor is created again', async () => {
      await setup({ value: 'C' })
      await draw('CC', 'CCC')
      await updateState({ disabled: true })
      await updateState({ disabled: false })
      expect(shown()).toBe('CCC')
      await undo()
      expect(shown()).toBe('CC')
      await clearAll()
      expect(shown()).toBe('C')
    })

    it('is not filled by the molecule of the exercise, given back by the cross or drawn again', async () => {
      await setup({ value: 'c1ccccc1' })
      await draw('Oc1ccccc1')
      expect(state().isFilled).toBe(true)

      await clearAll()
      expect(state()).toMatchObject({ smiles: 'c1ccccc1', idcode: 'gFp@DiTt@@@', isFilled: false })
      await draw('C1=CC=CC=C1')
      expect(state().isFilled).toBe(false)
    })

    it('is not filled by the molecule of the exercise given back after the page shows the answer', async () => {
      await setup({ value: OCL.Molecule.fromSmiles('Oc1ccccc1').toMolfile(), start: 'c1ccccc1' })
      await clearAll()
      expect(state()).toMatchObject({ smiles: 'c1ccccc1', isFilled: false })
    })

    it('writes the molecule of the exercise in the state, next to the answer', async () => {
      await setup({ value: 'c1ccccc1' })
      await draw('Oc1ccccc1')
      expect(state().start).toBe('c1ccccc1')
    })

    it('finds the molecule of the exercise again when the page shows the answer of the learner', async () => {
      await setup({ value: OCL.Molecule.fromSmiles('Oc1ccccc1').toMolfile(), start: 'c1ccccc1' })
      expect(shown()).toBe('Oc1ccccc1')
      await clearAll()
      expect(shown()).toBe('c1ccccc1')
      await undo()
      await undo()
      expect(shown()).toBe('c1ccccc1')
    })

    it('undoes with Ctrl+Z and redoes with Ctrl+Y or Ctrl+Shift+Z, before the editor sees the keys', async () => {
      await setup()
      await draw('CC', 'CCC')

      const first = await press('z')
      expect(shown()).toBe('CC')
      expect(first.defaultPrevented).toBe(true)
      await press('z', { ctrlKey: false, metaKey: true })
      expect(editor().molecule.getAllAtoms()).toBe(0)
      await press('y')
      expect(shown()).toBe('CC')
      await press('Z', { shiftKey: true })
      expect(shown()).toBe('CCC')
      expect((await press('a')).defaultPrevented).toBe(false)
    })

    it('does nothing read-only', async () => {
      await setup({ value: 'CCO', disabled: true })
      await press('z')
      await undo()
      expect(shown()).toBe('CCO')
    })
  })

  describe('disabled', () => {
    it('shows the molecule read-only, for the correction', async () => {
      await setup({ value: 'CCO', disabled: true })
      expect(editor().options.readOnly).toBe(true)
      expect(field().readOnly).toBe(true)
      expect(query('.help')).toBeNull()
      expect(query('.guide')).toBeNull()
      const canvas = query('.canvas') as HTMLElement
      expect(canvas.getAttribute('role')).toBe('img')
      expect(canvas.getAttribute('aria-label')).toBe('Molécule C2H6O, SMILES CCO')
    })

    it('ignores a SMILES typed in the read-only field', async () => {
      await setup({ value: 'CCO', disabled: true })
      await typeSmiles('CCCC')
      expect(state().smiles).toBe('CCO')
    })

    it('creates the editor again, read-only, with the answer of the learner', async () => {
      await setup()
      editor().draw('CCO')
      await stable()
      const first = editor()
      await updateState({ disabled: true })
      expect(first.isDestroyed).toBe(true)
      expect(editor()).not.toBe(first)
      expect(editor().options.readOnly).toBe(true)
      expect(editor().createdScaled).toBe(false)
      expect(editor().molecule.toIsomericSmiles()).toBe('CCO')
    })
  })

  it('destroys the editor with the component', async () => {
    await setup()
    const instance = editor()
    fixture.destroy()
    expect(instance.isDestroyed).toBe(true)
  })
})
