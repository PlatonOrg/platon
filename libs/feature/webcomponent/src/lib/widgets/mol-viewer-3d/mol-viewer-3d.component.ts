import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  Injector,
  Input,
  OnDestroy,
  OnInit,
  ViewChild,
  inject,
} from '@angular/core'
import type { GLViewer } from '3dmol'
import { BaseModule } from '../../shared/components/base/base.module'
import { loadOpenChemLib, loadOpenChemLibResources, parseMolecule } from '../../shared/chemistry/openchemlib'
import { WebComponent, WebComponentHooks } from '../../web-component'
import { MolViewer3dComponentDefinition, type MolViewer3dState } from './mol-viewer-3d'
import { load3Dmol } from './mol-viewer-3d.loader'

/** Seed of the conformer generator: the same molecule always gets the same geometry. */
const CONFORMER_SEED = 42

const LOAD_ERROR = "La vue 3D n'a pas pu se charger. Vérifiez la connexion, puis rechargez la page."

/** A model ready for 3Dmol, or `undefined` for an empty molecule. */
type Model = { data: string; format: string } | undefined

/** The observers 3Dmol puts on its container and never releases: the view stops them when it is removed. */
interface WatchedViewer {
  divwatcher?: { disconnect(): void }
  intwatcher?: { disconnect(): void }
}

/** An error whose French message is shown as it is. */
class ViewError extends Error {}

/** Waits for a library: a failure (network) becomes the message that asks to reload. */
async function library<T>(loading: Promise<T>): Promise<T> {
  try {
    return await loading
  } catch {
    throw new ViewError(LOAD_ERROR)
  }
}

function styleSpec(style: MolViewer3dState['style']): Record<string, unknown> {
  if (style === 'stick') return { stick: { radius: 0.15 } }
  if (style === 'sphere') return { sphere: {} }
  return { stick: { radius: 0.15 }, sphere: { scale: 0.25 } }
}

function prefersReducedMotion(): boolean {
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

@Component({
  selector: 'wc-mol-viewer-3d',
  templateUrl: 'mol-viewer-3d.component.html',
  styleUrls: ['mol-viewer-3d.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BaseModule],
})
@WebComponent(MolViewer3dComponentDefinition)
export class MolViewer3dComponent implements OnInit, OnDestroy, WebComponentHooks<MolViewer3dState> {
  readonly injector = inject(Injector)
  private readonly cdr = inject(ChangeDetectorRef)

  @Input() state!: MolViewer3dState

  @ViewChild('canvas', { static: true }) canvas!: ElementRef<HTMLDivElement>

  protected error = ''
  protected loading = false

  private viewer?: GLViewer
  private destroyed = false
  // `onChangeState` can fire as soon as `state` is assigned, before the view exists
  private viewReady = false
  /** Number of the last drawing asked: an earlier one that ends later is dropped. */
  private drawing = 0

  ngOnInit(): void {
    this.viewReady = true
    void this.draw()
  }

  onChangeState(): void {
    if (this.viewReady) void this.draw()
  }

  ngOnDestroy(): void {
    this.destroyed = true
    if (!this.viewer) return
    // 3Dmol shares one WebGL context between its views, but its rotation timer and its observers would keep
    // running on a detached view
    this.viewer.spin(false)
    const watched = this.viewer as unknown as WatchedViewer
    watched.divwatcher?.disconnect()
    watched.intwatcher?.disconnect()
    this.viewer = undefined
  }

  private async draw(): Promise<void> {
    const drawing = ++this.drawing
    const value = this.state.value ?? ''
    if (!value.trim()) {
      this.show(undefined)
      return
    }

    this.loading = true
    this.cdr.markForCheck()
    try {
      const [dmol, model] = await Promise.all([library(load3Dmol()), this.model(value)])
      if (this.destroyed || drawing !== this.drawing) return
      this.viewer ??= dmol.createViewer(this.canvas.nativeElement, { backgroundColor: 'white', backgroundAlpha: 0 })
      this.show(model)
    } catch (error) {
      if (this.destroyed || drawing !== this.drawing) return
      this.show(undefined, error instanceof ViewError ? error.message : LOAD_ERROR)
    }
  }

  /** Reads `value` as a model for 3Dmol, computing a 3D geometry for a SMILES or a flat MOLfile. */
  private async model(value: string): Promise<Model> {
    const format = this.state.format || 'smiles'
    if (format === 'pdb' || format === 'xyz') return { data: value, format }

    const ocl = await library(loadOpenChemLib())
    let molecule
    try {
      molecule = parseMolecule(ocl, value)
    } catch (error) {
      throw new ViewError((error as Error).message)
    }
    if (!molecule?.getAllAtoms()) return undefined
    if (molecule.is3D()) return { data: value, format: 'mol' }

    await library(loadOpenChemLibResources(ocl))
    const conformer = new ocl.ConformerGenerator(CONFORMER_SEED).getOneConformerAsMolecule(molecule)
    if (!conformer) throw new ViewError("La géométrie 3D de cette molécule n'a pas pu être calculée.")
    return { data: conformer.toMolfile(), format: 'mol' }
  }

  /** Shows `model`, or empties the view, with an optional error. */
  private show(model: Model, error = ''): void {
    this.loading = false
    this.error = error
    const viewer = this.viewer
    if (viewer) {
      viewer.clear()
      if (model) {
        viewer.addModel(model.data, model.format)
        viewer.setStyle({}, styleSpec(this.state.style))
        viewer.zoomTo()
      }
      viewer.render()
      viewer.spin(model && this.state.spin && !prefersReducedMotion() ? 'y' : false)
    }
    this.cdr.markForCheck()
  }
}
