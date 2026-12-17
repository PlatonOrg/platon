import {
  AfterViewInit,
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
import type { CanvasEditor, Molecule, OnChangeEvent } from 'openchemlib'
import { BaseModule } from '../../shared/components/base/base.module'
import { WebComponent, WebComponentHooks } from '../../web-component'
import { WebComponentChangeDetectorService } from '../../web-component-change-detector.service'
import { MoleculeEditorComponentDefinition, type MoleculeEditorState } from './molecule-editor'
import { MoleculeHistory } from './molecule-editor.history'
import { loadOpenChemLib, parseMolecule, type OpenChemLib } from '../../shared/chemistry/openchemlib'
import {
  describeMolecule,
  formulaParts,
  FormulaPart,
  MoleculeDescription,
  moleculeLabel,
} from './molecule-editor.utils'

let nextId = 0

/**
 * The toolbar of OpenChemLib (9.26): a grid of 2 columns of 17 square buttons, after a margin, in CSS pixels of
 * the editor. Its first row holds « clear all » and « undo ». To check when upgrading the library.
 */
const TOOLBAR = { margin: 2, button: 21 }

@Component({
  selector: 'wc-molecule-editor',
  templateUrl: 'molecule-editor.component.html',
  styleUrls: ['molecule-editor.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BaseModule],
})
@WebComponent(MoleculeEditorComponentDefinition)
export class MoleculeEditorComponent implements AfterViewInit, OnDestroy, WebComponentHooks<MoleculeEditorState> {
  readonly injector = inject(Injector)
  private readonly changeDetector = inject(WebComponentChangeDetectorService)
  private readonly cdr = inject(ChangeDetectorRef)

  @Input() state!: MoleculeEditorState
  @Output() stateChange = new EventEmitter<MoleculeEditorState>()

  @ViewChild('canvas', { static: true }) canvas!: ElementRef<HTMLElement>

  protected readonly messageId = `molecule-editor-message-${nextId++}`
  protected readonly helpId = `molecule-editor-help-${nextId++}`
  protected readonly keyboardHelpId = `molecule-editor-keyboard-help-${nextId++}`
  protected status: 'loading' | 'ready' | 'error' = 'loading'
  protected message = ''
  protected smilesText = ''
  protected formula: FormulaPart[] = []
  /** The name of the drawing when it is read-only. */
  protected label = moleculeLabel({ formula: '', smiles: '' })
  private readonly history = new MoleculeHistory()

  private ocl?: OpenChemLib
  private editor?: CanvasEditor
  private editorReadOnly = false
  private destroyed = false
  /** The `value` shown by the editor: another value, given by the exercise, is loaded into it. */
  private shownValue?: string
  /** The idcode of the molecule given by the exercise: an answer with the same one is not filled. */
  private startIdcode = ''

  async ngAfterViewInit(): Promise<void> {
    // caught before the editor of OpenChemLib, whose own undo only goes back one step
    const stage = this.canvas.nativeElement
    stage.addEventListener('keydown', (event) => this.onKey(event), { capture: true })
    stage.addEventListener('pointerdown', (event) => this.onToolbar(event), { capture: true })
    stage.addEventListener('click', (event) => this.onToolbar(event), { capture: true })
    try {
      this.ocl = await loadOpenChemLib()
    } catch (error) {
      console.error(error)
      this.status = 'error'
      this.cdr.markForCheck()
      return
    }
    if (this.destroyed) return
    this.status = 'ready'
    this.sync()
    this.cdr.markForCheck()
  }

  onChangeState(): void {
    this.sync()
  }

  ngOnDestroy(): void {
    this.destroyed = true
    this.destroyEditor()
  }

  /** The SMILES field: a valid SMILES replaces the drawing, an invalid one is explained and changes nothing. */
  protected async onText(text: string): Promise<void> {
    if (!this.ocl || !this.editor || this.state.disabled) return
    if (text.trim() === this.smilesText) {
      // back to the molecule shown: the error about another text no longer applies
      this.message = ''
      this.cdr.markForCheck()
      return
    }
    let molecule: Molecule | undefined
    try {
      molecule = parseMolecule(this.ocl, text)
    } catch (error) {
      this.message = (error as Error).message
      this.cdr.markForCheck()
      return
    }
    this.message = ''
    molecule ??= new this.ocl.Molecule(0, 0)
    this.editor.setMolecule(molecule)
    await this.answer(molecule)
  }

  private undo(): void {
    this.restore(this.history.undo())
  }

  private redo(): void {
    this.restore(this.history.redo())
  }

  /** Back to the molecule given by the exercise (or to an empty drawing), as a step the learner can undo. */
  private restart(): void {
    if (this.history.canRestart) this.restore(this.history.restart())
  }

  /** Creates the editor (again when `disabled` changes: read-only is an option of its creation) and loads `value`. */
  private sync(): void {
    if (!this.ocl || this.destroyed) return
    const readOnly = !!this.state.disabled
    if (this.editor && this.editorReadOnly !== readOnly) {
      this.destroyEditor()
    }
    const value = this.state.value ?? ''
    if (!this.editor) {
      const stage = this.canvas.nativeElement
      // the editor centers the molecule on the size it measures when created: measured while enlarged, the
      // molecule would land off center, so the stage is enlarged only once the editor exists
      stage.classList.remove('scaled')
      this.editor = new this.ocl.CanvasEditor(stage, { readOnly })
      stage.classList.add('scaled')
      this.editorReadOnly = readOnly
      this.editor.setOnChangeListener((event) => this.onEditorChange(event))
      // created again for `disabled`: the drawing shown so far comes back, its history goes on
      if (value === this.shownValue) {
        this.editor.setMolecule(this.read(value) ?? new this.ocl.Molecule(0, 0))
        return
      }
    }
    if (value !== this.shownValue) {
      this.load(value)
    }
  }

  /**
   * Shows a molecule given by the exercise: the derived formats follow, the answer is not filled. The first value
   * the component shows can be the answer of the learner, shown again with the page: the molecule of the exercise
   * is then the one `start` kept.
   */
  private load(value: string): void {
    const ocl = this.ocl as OpenChemLib
    let molecule: Molecule | undefined
    try {
      molecule = parseMolecule(ocl, value)
      this.message = ''
    } catch (error) {
      this.message = `La molécule donnée par l'exercice n'a pas pu être lue. ${(error as Error).message}`
    }
    this.editor?.setMolecule(molecule ?? new ocl.Molecule(0, 0))
    const first = this.shownValue === undefined
    this.shownValue = value
    const description = describeMolecule(molecule)
    const start = this.state.start
    if (first && start !== undefined && start !== value) {
      const given = describeMolecule(this.read(start))
      this.startIdcode = given.idcode
      this.history.reset(given.molfile)
      this.history.record(description.molfile)
    } else {
      this.startIdcode = description.idcode
      this.history.reset(description.molfile)
      this.state.start = value
    }
    this.show(description)
    this.state.smiles = description.smiles
    this.state.idcode = description.idcode
    this.state.formula = description.formula
  }

  /** The molecule of `text`, or `undefined` for an empty or unreadable text, already explained by `load`. */
  private read(text: string): Molecule | undefined {
    try {
      return parseMolecule(this.ocl as OpenChemLib, text)
    } catch {
      return undefined
    }
  }

  private onEditorChange(event: OnChangeEvent): void {
    if (event.type !== 'molecule' || !event.isUserEvent || !this.editor) return
    this.message = ''
    void this.answer(this.editor.getMolecule())
  }

  /** Shows a drawing of the history again, and answers it. */
  private restore(entry: string | undefined): void {
    if (entry === undefined || !this.ocl || !this.editor || this.state.disabled) return
    const molecule = entry ? this.ocl.Molecule.fromMolfile(entry) : new this.ocl.Molecule(0, 0)
    this.message = ''
    this.editor.setMolecule(molecule)
    void this.answer(molecule, false)
  }

  /**
   * The « undo » and « clear all » buttons of the toolbar of OpenChemLib act on the history of the component:
   * undo goes back as far as the learner wants, clear all gives the starting molecule back. Their press never
   * reaches the editor, their click runs the action.
   */
  private onToolbar(event: MouseEvent): void {
    if (this.state.disabled) return
    const action = this.toolbarAction(event)
    if (!action) return
    event.preventDefault()
    event.stopPropagation()
    if (event.type !== 'click') return
    if (action === 'undo') this.undo()
    else this.restart()
  }

  private toolbarAction(event: MouseEvent): 'undo' | 'restart' | undefined {
    // the toolbar is the canvas at the root of the shadow tree of the editor, the drawing is in a div
    const target = event.composedPath()[0]
    if (!(target instanceof HTMLCanvasElement) || !(target.parentNode instanceof ShadowRoot)) return undefined
    const rect = target.getBoundingClientRect()
    // the stage is enlarged: the position on screen is brought back to the pixels of the editor
    const scale = target.offsetWidth ? rect.width / target.offsetWidth : 1
    const x = (event.clientX - rect.left) / scale - TOOLBAR.margin
    const y = (event.clientY - rect.top) / scale - TOOLBAR.margin
    if (y < 0 || y >= TOOLBAR.button || x < 0 || x >= 2 * TOOLBAR.button) return undefined
    return x < TOOLBAR.button ? 'restart' : 'undo'
  }

  /** Ctrl+Z (Cmd+Z) undoes, Ctrl+Y or Ctrl+Shift+Z redoes, in the history of the component. */
  private onKey(event: KeyboardEvent): void {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || this.state.disabled) return
    const key = event.key.toLowerCase()
    if (key === 'z' && !event.shiftKey) this.undo()
    else if (key === 'y' || (key === 'z' && event.shiftKey)) this.redo()
    else return
    event.preventDefault()
    event.stopPropagation()
  }

  /**
   * Writes the molecule of the learner in the state at once: the player reads it as soon as they submit.
   * `record` adds it to the history, unless it comes from the history. The molecule given by the exercise, left
   * as is or given back, is not an answer: it leaves the answer not filled.
   */
  private async answer(molecule: Molecule, record = true): Promise<void> {
    const description = describeMolecule(molecule)
    if (record) this.history.record(description.molfile)
    this.show(description)
    this.shownValue = description.molfile
    await this.changeDetector.ignore(this, () => {
      this.state.value = description.molfile
      this.state.smiles = description.smiles
      this.state.idcode = description.idcode
      this.state.formula = description.formula
      this.state.isFilled = description.atoms > 0 && description.idcode !== this.startIdcode
    })
  }

  private show(description: MoleculeDescription): void {
    this.smilesText = description.smiles
    this.formula = formulaParts(description.formula)
    this.label = moleculeLabel(description)
    this.cdr.markForCheck()
  }

  private destroyEditor(): void {
    if (this.editor && !this.editor.isDestroyed) {
      this.editor.removeOnChangeListener()
      this.editor.destroy()
    }
    this.editor = undefined
  }
}
