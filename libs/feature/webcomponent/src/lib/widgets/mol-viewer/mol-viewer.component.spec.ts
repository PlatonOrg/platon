import { Component, EventEmitter, Input, Output } from '@angular/core'
import { ComponentFixture, TestBed } from '@angular/core/testing'
import * as OCL from 'openchemlib'
import { loadOpenChemLib, loadOpenChemLibResources } from '../../shared/chemistry/openchemlib'
import type { MolViewerState } from './mol-viewer'
import { MolViewerComponent } from './mol-viewer.component'
import { load3Dmol, type Dmol } from './mol-viewer.loader'

jest.mock('./mol-viewer.loader', () => ({ load3Dmol: jest.fn() }))
jest.mock('../../shared/chemistry/openchemlib', () => ({
  ...jest.requireActual('../../shared/chemistry/openchemlib'),
  loadOpenChemLib: jest.fn(),
  loadOpenChemLibResources: jest.fn(),
}))

/** `wc-base` (the state editor of the debug mode) is not useful here and depends on Monaco. */
@Component({ selector: 'wc-base', template: '' })
class BaseStubComponent {
  @Input() state: unknown
  @Output() stateChange = new EventEmitter<unknown>()
}

type FakeAtom = { x: number; y: number; z: number; elem?: string }

/** The model 3Dmol returns from `addModel`: it selects and removes atoms of `FakeViewer.atoms`. */
class FakeModel {
  readonly selectedAtoms = jest.fn((selection: { elem?: string }) =>
    FakeViewer.atoms.filter((atom) => !selection.elem || atom.elem === selection.elem)
  )
  readonly removeAtoms = jest.fn((removed: FakeAtom[]) => {
    FakeViewer.atoms = FakeViewer.atoms.filter((atom) => !removed.includes(atom))
  })
}

/** A WebGL context as the probe of the component sees it: it only releases itself. */
function webGLContext(loseContext = jest.fn()) {
  return { getExtension: (name: string) => (name === 'WEBGL_lose_context' ? { loseContext } : null) }
}

/** jsdom has no WebGL: the viewer of 3Dmol is replaced by this one, which notes what it is asked to show. */
class FakeViewer {
  static instances: FakeViewer[] = []
  /** Atoms of the model as 3Dmol would read them. */
  static atoms: FakeAtom[] = []
  readonly models: FakeModel[] = []
  readonly clear = jest.fn()
  readonly addModel = jest.fn((..._args: unknown[]) => {
    const model = new FakeModel()
    this.models.push(model)
    return model
  })
  readonly setStyle = jest.fn()
  readonly zoomTo = jest.fn()
  readonly zoom = jest.fn()
  readonly selectedAtoms = jest.fn(() => FakeViewer.atoms)
  readonly render = jest.fn()
  readonly spin = jest.fn()
  readonly destroy = jest.fn()

  constructor(readonly element: HTMLElement, readonly config: Record<string, unknown>) {
    FakeViewer.instances.push(this)
  }

  /** The molecule of the last model, read back by OpenChemLib. */
  lastMolecule() {
    const [data, format] = this.addModel.mock.lastCall ?? []
    return format === 'mol' ? OCL.Molecule.fromMolfile(data as string) : undefined
  }
}

const PDB_WATER = 'HETATM    1  O   HOH     1       0.000   0.000   0.000  1.00  0.00           O  \nEND\n'

const FLAT_ETHANOL = `
  manual

  3  2  0  0  0  0  0  0  0  0999 V2000
    0.0000    0.0000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0
    0.8660    0.5000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    1.7321    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
  1  2  1  0  0  0  0
  2  3  1  0  0  0  0
M  END
`

describe('MolViewerComponent', () => {
  let fixture: ComponentFixture<MolViewerComponent>
  const createViewer = jest.fn(
    (element: HTMLElement, config: Record<string, unknown>) => new FakeViewer(element, config)
  )
  const loadLibrary = load3Dmol as jest.MockedFunction<typeof load3Dmol>
  const loadChemistry = loadOpenChemLib as jest.MockedFunction<typeof loadOpenChemLib>
  const loadResources = loadOpenChemLibResources as jest.MockedFunction<typeof loadOpenChemLibResources>

  beforeAll(() => {
    OCL.Resources.registerFromNodejs()
  })

  beforeEach(() => {
    jest.clearAllMocks()
    FakeViewer.instances = []
    FakeViewer.atoms = [{ x: 0, y: 0, z: 0, elem: 'O' }]
    loadLibrary.mockResolvedValue({
      createViewer,
      GLModel: { vdwRadii: { C: 1.7, H: 1.2, K: 2.75 } },
    } as unknown as Dmol)
    loadChemistry.mockResolvedValue(OCL)
    loadResources.mockResolvedValue(undefined)
  })

  /** The drawing awaits native promises, which the zone does not track: a timer lets them all settle. */
  async function stable() {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges()
      await fixture.whenStable()
      await new Promise((resolve) => setTimeout(resolve))
    }
    fixture.detectChanges()
  }

  async function setup(state: Partial<MolViewerState>) {
    await TestBed.configureTestingModule({ imports: [MolViewerComponent] })
      .overrideComponent(MolViewerComponent, { set: { imports: [BaseStubComponent] } })
      .compileComponents()
    fixture = TestBed.createComponent(MolViewerComponent)
    fixture.componentInstance.state = { format: 'smiles', style: 'ballstick', ...state } as MolViewerState
    await stable()
  }

  async function change(state: Partial<MolViewerState>) {
    Object.assign(fixture.componentInstance.state, state)
    fixture.componentInstance.onChangeState()
    await stable()
  }

  const viewer = () => FakeViewer.instances[0]
  const status = () => (fixture.nativeElement as HTMLElement).querySelector('.status')?.textContent?.trim()

  it('loads no library and shows nothing without a molecule', async () => {
    await setup({ value: '' })
    expect(loadLibrary).not.toHaveBeenCalled()
    expect(createViewer).not.toHaveBeenCalled()
    expect(status()).toBeUndefined()
  })

  it('computes the 3D geometry of a SMILES, hydrogens included', async () => {
    await setup({ value: 'CCO' })
    const molecule = viewer().lastMolecule()
    expect(molecule?.is3D()).toBe(true)
    expect(molecule?.getAllAtoms()).toBe(9)
    expect(status()).toBeUndefined()
  })

  it('computes the 3D geometry of a flat MOLfile, such as the drawing of wc-molecule-editor', async () => {
    await setup({ value: FLAT_ETHANOL, format: 'mol' })
    const molecule = viewer().lastMolecule()
    expect(molecule?.is3D()).toBe(true)
    expect(molecule?.getAllAtoms()).toBe(9)
  })

  it('shows a PDB block as it is given, hydrogens included, which 3Dmol drops by default', async () => {
    await setup({ value: PDB_WATER, format: 'pdb' })
    expect(loadChemistry).not.toHaveBeenCalled()
    expect(viewer().addModel).toHaveBeenCalledWith(PDB_WATER, 'pdb', { keepH: true })
    expect(viewer().models[0].removeAtoms).not.toHaveBeenCalled()
  })

  it.each([
    ['smiles', 'O'],
    ['mol', FLAT_ETHANOL],
    ['pdb', PDB_WATER],
    ['xyz', '3\nwater\nO 0 0 0\nH 0.76 0.59 0\nH -0.76 0.59 0\n'],
  ] as const)('hides the hydrogens of a %s value when asked, and frames the rest', async (format, value) => {
    FakeViewer.atoms = [
      { x: 0, y: 0, z: 0, elem: 'C' },
      { x: 4, y: 0, z: 0, elem: 'H' },
    ]
    await setup({ value, format, style: 'stick', showHydrogens: false })
    expect(viewer().addModel).toHaveBeenCalledWith(expect.any(String), expect.any(String), { keepH: true })
    expect(FakeViewer.atoms).toEqual([{ x: 0, y: 0, z: 0, elem: 'C' }])
    // the lone carbon left is framed on the smallest radius, not on the hydrogen 4 angstroms away
    expect(viewer().zoom).toHaveBeenCalledWith(1 / 1.1)
    expect(status()).toBeUndefined()
  })

  it('keeps the hydrogens of a molecule made of hydrogens alone, even when they are hidden', async () => {
    FakeViewer.atoms = [
      { x: 0, y: 0, z: 0, elem: 'H' },
      { x: 0.74, y: 0, z: 0, elem: 'H' },
    ]
    await setup({ value: '[H][H]', showHydrogens: false })
    expect(viewer().models[0].removeAtoms).not.toHaveBeenCalled()
    expect(status()).toBeUndefined()
  })

  it('draws with the chosen style on a transparent background, which lets the theme show', async () => {
    await setup({ value: PDB_WATER, format: 'pdb', style: 'sphere' })
    expect(createViewer).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ backgroundAlpha: 0, autoDestroy: false })
    )
    expect(viewer().setStyle).toHaveBeenCalledWith({}, { sphere: {} })
    expect(viewer().zoomTo).toHaveBeenCalled()
    expect(viewer().render).toHaveBeenCalled()
  })

  it('frames a small molecule closely, keeping the drawn atoms whole', async () => {
    // centres 3 angstroms from the middle of the box, carbon spheres 1.7 angstroms wide: 4.7 angstroms reached
    FakeViewer.atoms = [
      { x: -3, y: 0, z: 0, elem: 'C' },
      { x: 3, y: 0, z: 0, elem: 'C' },
    ]
    await setup({ value: PDB_WATER, format: 'pdb', style: 'sphere' })
    expect(createViewer).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ minimumZoomToDistance: 1 })
    )
    expect(viewer().zoom).toHaveBeenCalledWith(3 / (4.7 * 1.1))
  })

  it('keeps a large atom whole, such as a potassium ion', async () => {
    FakeViewer.atoms = [
      { x: -3, y: 0, z: 0, elem: 'C' },
      { x: 3, y: 0, z: 0, elem: 'K' },
    ]
    await setup({ value: PDB_WATER, format: 'pdb', style: 'ballstick' })
    expect(viewer().zoom).toHaveBeenCalledWith(3 / ((3 + 2.75 * 0.25) * 1.1))
  })

  it('frames a lone atom on the smallest radius', async () => {
    FakeViewer.atoms = [{ x: 4, y: 4, z: 4, elem: 'C' }]
    await setup({ value: PDB_WATER, format: 'pdb', style: 'stick' })
    expect(viewer().zoom).toHaveBeenCalledWith(1 / 1.1)
  })

  it('frames on the width of a view narrower than it is tall', async () => {
    FakeViewer.atoms = [{ x: 0, y: 0, z: 0, elem: 'C' }]
    const width = jest.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(200)
    const height = jest.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(400)
    try {
      await setup({ value: PDB_WATER, format: 'pdb', style: 'stick' })
    } finally {
      width.mockRestore()
      height.mockRestore()
    }
    expect(viewer().zoom).toHaveBeenCalledWith(0.5 / 1.1)
  })

  it('draws an unknown style as balls and sticks, framed like them', async () => {
    FakeViewer.atoms = [{ x: 0, y: 0, z: 0, elem: 'C' }]
    await setup({ value: PDB_WATER, format: 'pdb', style: 'balls' as MolViewerState['style'] })
    expect(viewer().setStyle).toHaveBeenCalledWith({}, { stick: { radius: 0.15 }, sphere: { scale: 0.25 } })
    expect(viewer().zoom).toHaveBeenCalledWith(1 / 1.1)
  })

  it('explains a block that holds no atom 3Dmol can read', async () => {
    FakeViewer.atoms = []
    await setup({ value: 'pas un fichier', format: 'xyz', spin: true })
    expect(status()).toBe('Le bloc XYZ ne contient aucun atome lisible. Vérifiez son contenu et `format`.')
    expect(viewer().zoom).not.toHaveBeenCalled()
    expect(viewer().spin).toHaveBeenLastCalledWith(false)
  })

  it('reads a height given as a number in pixels', async () => {
    await setup({ value: '', height: 300 })
    const box = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[role="img"]')
    expect(box?.style.height).toBe('300px')
  })

  it('names the molecule for a screen reader and under the view', async () => {
    await setup({ value: 'c1ccccc1', label: 'benzène' })
    const host = fixture.nativeElement as HTMLElement
    expect(host.querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('Modèle 3D : benzène')
    expect(host.querySelector('figcaption')?.textContent?.trim()).toBe('benzène')
  })

  it('explains an invalid SMILES, then shows the molecule once it is corrected', async () => {
    await setup({ value: 'Xyz' })
    expect(status()).toBe("Le SMILES « Xyz » n'est pas valide.")

    await change({ value: 'O' })
    expect(status()).toBeUndefined()
    expect(viewer().lastMolecule()?.getAllAtoms()).toBe(3)
  })

  it('says so when the library cannot be loaded', async () => {
    // a native rejected promise, as a failed `import()` gives
    loadLibrary.mockImplementation(async () => {
      throw new Error('offline')
    })
    await setup({ value: 'O' })
    expect(status()).toBe("La vue 3D n'a pas pu se charger. Vérifiez la connexion, puis rechargez la page.")
  })

  describe('in a browser that cannot draw in 3D', () => {
    const WEBGL_ERROR =
      "Votre navigateur ne peut pas afficher la vue 3D. Activez l'accélération graphique (WebGL) dans ses réglages, ou essayez un autre navigateur."
    let getContext: jest.SpyInstance

    beforeEach(() => {
      getContext = jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    })

    afterEach(() => getContext.mockRestore())

    it('says so when 3Dmol cannot create its view', async () => {
      createViewer.mockImplementationOnce(() => {
        throw 'error creating viewer: Error creating WebGL context.'
      })
      await setup({ value: 'O' })
      expect(getContext).toHaveBeenCalledWith('webgl')
      expect(status()).toBe(WEBGL_ERROR)
    })

    it('says so when the view fails as it draws, even if it fails again as it is emptied', async () => {
      createViewer.mockImplementationOnce((element, config) => {
        const viewer = new FakeViewer(element, config)
        viewer.render.mockImplementation(() => {
          throw new TypeError("Cannot read properties of null (reading 'clearColor')")
        })
        return viewer
      })
      await setup({ value: PDB_WATER, format: 'pdb' })
      expect(status()).toBe(WEBGL_ERROR)
    })

    it('says so when only WebGL 1 is available, which 3Dmol cannot draw with', async () => {
      getContext.mockImplementation((kind: string) => (kind === 'webgl' ? webGLContext() : null))
      const offscreen = jest.fn(() => ({ getContext: () => null }))
      Object.assign(globalThis, { OffscreenCanvas: offscreen })
      try {
        createViewer.mockImplementationOnce(() => {
          throw 'error creating viewer: Error creating WebGL context.'
        })
        await setup({ value: 'O' })
      } finally {
        delete (globalThis as { OffscreenCanvas?: unknown }).OffscreenCanvas
      }
      expect(offscreen).toHaveBeenCalled()
      expect(status()).toBe(WEBGL_ERROR)
    })

    it('blames the molecule, not the browser, for a failure before the view draws', async () => {
      loadChemistry.mockResolvedValue({
        ...OCL,
        ConformerGenerator: class {
          getOneConformerAsMolecule() {
            return {
              toMolfile: () => {
                throw new Error('unexpected')
              },
            }
          }
        },
      } as unknown as typeof OCL)
      await setup({ value: 'CCO' })
      expect(getContext).not.toHaveBeenCalled()
      expect(status()).toBe("La molécule n'a pas pu être affichée.")
    })
  })

  it('explains another failure of the view without asking to check the connection', async () => {
    const loseContext = jest.fn()
    const getContext = jest
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(webGLContext(loseContext) as unknown as RenderingContext)
    try {
      createViewer.mockImplementationOnce((element, config) => {
        const viewer = new FakeViewer(element, config)
        viewer.setStyle.mockImplementation(() => {
          throw new Error('unexpected')
        })
        return viewer
      })
      await setup({ value: PDB_WATER, format: 'pdb' })
    } finally {
      getContext.mockRestore()
    }
    expect(status()).toBe("La molécule n'a pas pu être affichée.")
    // the probe releases its context at once: a browser keeps only a few, and drops the oldest past them
    expect(loseContext).toHaveBeenCalledTimes(1)
  })

  it('explains a molecule whose geometry the generator cannot compute', async () => {
    loadChemistry.mockResolvedValue({
      ...OCL,
      ConformerGenerator: class {
        getOneConformerAsMolecule(): never {
          throw new Error('unexpected')
        }
      },
    } as unknown as typeof OCL)
    await setup({ value: 'CCO' })
    expect(status()).toBe("La géométrie 3D de cette molécule n'a pas pu être calculée.")
  })

  it('reuses its viewer when the state changes', async () => {
    await setup({ value: PDB_WATER, format: 'pdb' })
    await change({ style: 'stick' })
    expect(createViewer).toHaveBeenCalledTimes(1)
    expect(viewer().setStyle).toHaveBeenLastCalledWith({}, { stick: { radius: 0.15 } })
  })

  it('keeps the last molecule asked when an earlier one finishes later', async () => {
    let finishChemistry: (ocl: typeof OCL) => void = () => undefined
    loadChemistry.mockReturnValueOnce(new Promise((resolve) => (finishChemistry = resolve)))
    await TestBed.configureTestingModule({ imports: [MolViewerComponent] })
      .overrideComponent(MolViewerComponent, { set: { imports: [BaseStubComponent] } })
      .compileComponents()
    fixture = TestBed.createComponent(MolViewerComponent)
    fixture.componentInstance.state = { value: 'CCO', format: 'smiles' } as MolViewerState
    fixture.detectChanges()

    await change({ value: PDB_WATER, format: 'pdb' })
    finishChemistry(OCL)
    await stable()

    expect(viewer().addModel).toHaveBeenCalledTimes(1)
    expect(viewer().addModel).toHaveBeenLastCalledWith(PDB_WATER, 'pdb', { keepH: true })
  })

  it('spins only when asked to, and never for a user who prefers less motion', async () => {
    await setup({ value: PDB_WATER, format: 'pdb', spin: true })
    expect(viewer().spin).toHaveBeenLastCalledWith('y')

    const matchMedia = jest.fn(() => ({ matches: true } as MediaQueryList))
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia })
    try {
      await change({ style: 'stick' })
      expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)')
      expect(viewer().spin).toHaveBeenLastCalledWith(false)
    } finally {
      delete (window as Partial<Window>).matchMedia
    }
  })

  it('releases its viewer when it is removed, and not before', async () => {
    await setup({ value: PDB_WATER, format: 'pdb', spin: true })
    fixture.destroy()
    expect(viewer().destroy).toHaveBeenCalledTimes(1)
  })
})
