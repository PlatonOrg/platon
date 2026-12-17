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
import type { AtomSpec, AtomStyleSpec, GLViewer } from '3dmol'
import { BaseModule } from '../../shared/components/base/base.module'
import { loadOpenChemLib, loadOpenChemLibResources, parseMolecule } from '../../shared/chemistry/openchemlib'
import { WebComponent, WebComponentHooks } from '../../web-component'
import { MolViewerComponentDefinition, type MolViewerState } from './mol-viewer'
import { load3Dmol } from './mol-viewer.loader'

/** Seed of the conformer generator: the same molecule always gets the same geometry. */
const CONFORMER_SEED = 42

/** A library or a data file that could not be downloaded. */
const LOAD_ERROR = "La vue 3D n'a pas pu se charger. Vérifiez la connexion, puis rechargez la page."

/** A browser that cannot draw in 3D: WebGL turned off, or no graphics acceleration. */
const WEBGL_ERROR =
  "Votre navigateur ne peut pas afficher la vue 3D. Activez l'accélération graphique (WebGL) dans ses réglages, ou essayez un autre navigateur."

const GEOMETRY_ERROR = "La géométrie 3D de cette molécule n'a pas pu être calculée."

/** Any other failure: nothing the person can fix, so no advice. */
const DISPLAY_ERROR = "La molécule n'a pas pu être affichée."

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

const STICK_RADIUS = 0.15

/** How a style draws the molecule: its 3Dmol style, and the share of its van der Waals radius an atom takes. */
interface Style {
  spec: AtomStyleSpec
  sphereScale: number
}

const STYLES: Record<MolViewerState['style'], Style> = {
  stick: { spec: { stick: { radius: STICK_RADIUS } }, sphereScale: 0 },
  ballstick: { spec: { stick: { radius: STICK_RADIUS }, sphere: { scale: 0.25 } }, sphereScale: 0.25 },
  sphere: { spec: { sphere: {} }, sphereScale: 1 },
}

/** The style asked, or ballstick for a value that is not a style. */
function styleOf(style: string | undefined): Style {
  return style && Object.hasOwn(STYLES, style) ? STYLES[style as MolViewerState['style']] : STYLES.ballstick
}

/** Radius 3Dmol gives an element missing from its table. */
const DEFAULT_VDW_RADIUS = 1.5

/** Smallest framing radius, in angstroms: a lone atom still fills the view without filling all of it. */
const MIN_FRAME_RADIUS = 1

/** Room left around the molecule, as a share of its framed radius. */
const FRAME_MARGIN = 1.1

/**
 * Frames the molecule so that it stays whole whatever way it is turned, with a small margin.
 * `zoomTo` fits the sphere that holds the atom centres (at least `minimumZoomToDistance` in radius) to the height of
 * the view, but leaves the drawn radius of the atoms out: the view is zoomed back by the share they take, and by
 * the width of a view narrower than it is tall.
 */
function frame(viewer: GLViewer, atoms: AtomSpec[], drawnRadius: (atom: AtomSpec) => number, box: HTMLElement): void {
  viewer.zoomTo()
  const position = (atom: AtomSpec) => [atom.x ?? 0, atom.y ?? 0, atom.z ?? 0]
  const low = [Infinity, Infinity, Infinity]
  const high = [-Infinity, -Infinity, -Infinity]
  for (const atom of atoms) {
    position(atom).forEach((coordinate, axis) => {
      low[axis] = Math.min(low[axis], coordinate)
      high[axis] = Math.max(high[axis], coordinate)
    })
  }
  // `zoomTo` measures from the middle of the bounding box
  const middle = low.map((coordinate, axis) => (coordinate + high[axis]) / 2)
  let framed = MIN_FRAME_RADIUS
  let reach = MIN_FRAME_RADIUS
  for (const atom of atoms) {
    const distance = Math.hypot(...position(atom).map((coordinate, axis) => coordinate - middle[axis]))
    framed = Math.max(framed, distance)
    reach = Math.max(reach, distance + drawnRadius(atom))
  }
  const { clientWidth: width, clientHeight: height } = box
  const narrowing = width && height ? Math.min(1, width / height) : 1
  viewer.zoom((framed / (reach * FRAME_MARGIN)) * narrowing)
}

/**
 * Whether the browser can open the WebGL context 3Dmol draws with. Asked only after a failure of the view, to tell
 * a browser that cannot draw in 3D from another error. 3Dmol draws through an OffscreenCanvas, which it opens only
 * in WebGL 2, and falls back to WebGL 1 on a page canvas where OffscreenCanvas is missing. The probe releases its
 * context at once: a browser keeps only a few, and drops the oldest past them, which could be the one of the views.
 */
function supportsWebGL(): boolean {
  try {
    let context: WebGLRenderingContext | WebGL2RenderingContext | null
    if (typeof OffscreenCanvas === 'function') {
      context = new OffscreenCanvas(1, 1).getContext('webgl2')
    } else {
      const canvas = document.createElement('canvas')
      context = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    }
    context?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!context
  } catch {
    return false
  }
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
  /** The van der Waals radii of 3Dmol, by element, once the library is loaded. */
  private radii: Record<string, number> = {}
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
    // only a failure of the view itself may come from WebGL; one before it is about the molecule
    let viewing = false
    try {
      const [dmol, model] = await Promise.all([library(load3Dmol()), this.model(value)])
      if (this.destroyed || drawing !== this.drawing) return
      viewing = true
      this.radii = dmol.GLModel.vdwRadii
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
      const message =
        error instanceof ViewError ? error.message : viewing && !supportsWebGL() ? WEBGL_ERROR : DISPLAY_ERROR
      try {
        this.show(undefined, message)
      } catch {
        // a view without a WebGL context fails again as it is emptied: the message is shown all the same
        this.loading = false
        this.error = message
        this.cdr.markForCheck()
      }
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
    let conformer
    try {
      conformer = new ocl.ConformerGenerator(CONFORMER_SEED).getOneConformerAsMolecule(molecule)
    } catch {
      conformer = null
    }
    if (!conformer) throw new ViewError(GEOMETRY_ERROR)
    return { data: conformer.toMolfile(), format: 'mol' }
  }

  /** Shows `model`, or empties the view, with an optional error. */
  private show(model: Model, error = ''): void {
    this.loading = false
    const viewer = this.viewer
    let shown = false
    if (viewer) {
      viewer.clear()
      if (model) {
        const atoms = this.addModel(viewer, model)
        shown = atoms.length > 0
        if (shown) {
          const style = styleOf(this.state.style)
          viewer.setStyle({}, style.spec)
          frame(viewer, atoms, (atom) => this.drawnRadius(atom, style), this.canvas.nativeElement)
        } else {
          error = `Le bloc ${model.format.toUpperCase()} ne contient aucun atome lisible. Vérifiez son contenu et \`format\`.`
        }
      }
      viewer.render()
      viewer.spin(shown && this.state.spin && !prefersReducedMotion() ? 'y' : false)
    }
    this.error = error
    this.cdr.markForCheck()
  }

  /**
   * Adds `model` to the view and returns its atoms: none for a block 3Dmol cannot read.
   * 3Dmol drops the hydrogens of a PDB block by default, keeps those of a MOLfile and of an XYZ block, and its
   * `keepH` option does nothing for XYZ: the model is read whole, then its hydrogens are removed here when they
   * are hidden, so that every format shows the same atoms.
   */
  private addModel(viewer: GLViewer, model: NonNullable<Model>): AtomSpec[] {
    try {
      const added = viewer.addModel(model.data, model.format, { keepH: true })
      if (this.state.showHydrogens === false) {
        const hydrogens = added.selectedAtoms({ elem: 'H' })
        // a molecule made of hydrogens alone (H2) keeps them: hiding them would leave nothing to show
        if (hydrogens.length < added.selectedAtoms({}).length) added.removeAtoms(hydrogens)
      }
      const atoms = viewer.selectedAtoms({})
      if (!atoms.length) viewer.clear()
      return atoms
    } catch {
      viewer.clear()
      return []
    }
  }

  /** Radius `atom` is drawn with in `style`, as 3Dmol computes it. */
  private drawnRadius(atom: AtomSpec, style: Style): number {
    const element = atom.elem ?? ''
    const vdw =
      this.radii[element] ??
      this.radii[element.charAt(0).toUpperCase() + element.slice(1).toLowerCase()] ??
      DEFAULT_VDW_RADIUS
    return Math.max(style.spec.stick ? STICK_RADIUS : 0, style.sphereScale * vdw)
  }

  /** The height of the view: a number counts in pixels. */
  protected get height(): string {
    const height = this.state.height
    return typeof height === 'number' ? `${height}px` : height || '320px'
  }
}
