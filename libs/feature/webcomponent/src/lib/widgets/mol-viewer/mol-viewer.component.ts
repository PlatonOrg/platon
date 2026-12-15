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
import { MolViewerComponentDefinition, type MolViewerState } from './mol-viewer'
import { load3Dmol } from './mol-viewer.loader'

/** Seed of the conformer generator: the same molecule always gets the same geometry. */
const CONFORMER_SEED = 42

const LOAD_ERROR = "La vue 3D n'a pas pu se charger. Vérifiez la connexion, puis rechargez la page."

/** A model ready for 3Dmol, or `undefined` for an empty molecule. */
type Model = { data: string; format: string } | undefined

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

function styleSpec(style: MolViewerState['style']): Record<string, unknown> {
  if (style === 'stick') return { stick: { radius: 0.15 } }
  if (style === 'sphere') return { sphere: {} }
  return { stick: { radius: 0.15 }, sphere: { scale: 0.25 } }
}

/** Smallest framing radius, in angstroms: a lone atom still fills the view without filling all of it. */
const MIN_FRAME_RADIUS = 1

/** Largest radius an atom is drawn with in each style, in angstroms (iodine), so the framing keeps it whole. */
const ATOM_RADIUS: Record<MolViewerState['style'], number> = { stick: 0.15, ballstick: 0.5, sphere: 2 }

/** Room left around the molecule, as a share of its framed radius. */
const FRAME_MARGIN = 1.1

/**
 * Frames the molecule so that it stays whole whatever way it is turned, with a small margin.
 * `zoomTo` fits the sphere that holds the atom centres, at least `minimumZoomToDistance` wide, but leaves the
 * drawn radius of the atoms out: the view is zoomed back by the share they take.
 */
function frame(viewer: GLViewer, style: MolViewerState['style']): void {
  viewer.zoomTo()
  const atoms = viewer.selectedAtoms({})
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (const atom of atoms) {
    const position = [atom.x ?? 0, atom.y ?? 0, atom.z ?? 0]
    position.forEach((coordinate, axis) => {
      low[axis] = Math.min(low[axis], coordinate)
      high[axis] = Math.max(high[axis], coordinate)
    })
  }
  // `zoomTo` measures from the middle of the bounding box
  const middle = low.map((coordinate, axis) => (coordinate + high[axis]) / 2)
  let radius = MIN_FRAME_RADIUS
  for (const atom of atoms) {
    radius = Math.max(
      radius,
      Math.hypot((atom.x ?? 0) - middle[0], (atom.y ?? 0) - middle[1], (atom.z ?? 0) - middle[2])
    )
  }
  viewer.zoom(radius / ((radius + ATOM_RADIUS[style || 'ballstick']) * FRAME_MARGIN))
}

function prefersReducedMotion(): boolean {
  return !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
}

@Component({
  selector: 'wc-mol-viewer',
  templateUrl: 'mol-viewer.component.html',
  styleUrls: ['mol-viewer.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BaseModule],
})
@WebComponent(MolViewerComponentDefinition)
export class MolViewerComponent implements OnInit, OnDestroy, WebComponentHooks<MolViewerState> {
  readonly injector = inject(Injector)
  private readonly cdr = inject(ChangeDetectorRef)

  @Input() state!: MolViewerState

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
    // releases the timers, listeners, observers and graphics resources of the view
    this.viewer?.destroy()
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
      // the component destroys the view itself: 3Dmol would also destroy it when its container is detached,
      // even for a moment while Angular moves the element
      this.viewer ??= dmol.createViewer(this.canvas.nativeElement, {
        backgroundColor: 'white',
        backgroundAlpha: 0,
        autoDestroy: false,
        minimumZoomToDistance: MIN_FRAME_RADIUS,
      })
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
        frame(viewer, this.state.style)
      }
      viewer.render()
      viewer.spin(model && this.state.spin && !prefersReducedMotion() ? 'y' : false)
    }
    this.cdr.markForCheck()
  }
}
