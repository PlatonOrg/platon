# wc-mol-viewer: developer notes

The user documentation is `mol-viewer.md`, published in the docs site. This file keeps what matters for
maintaining the component.

## Libraries

- **3Dmol.js** (BSD-3) draws the molecule, with its own types. Its version is pinned in `package.json`,
  as the other libraries whose behaviour a component relies on.
- **OpenChemLib** (BSD-3), already used by `wc-molecule-editor`, turns a SMILES or a flat MOLfile into a 3D
  geometry with its `ConformerGenerator`. The loader and the reading of SMILES and MOLfiles are shared in
  `shared/chemistry/openchemlib.ts`.

## 3Dmol constraints

- All the views of a page draw through one shared WebGL context (an `OffscreenCanvas` copied into each
  canvas), so a view holds no context of its own.
- A view follows the size of its container by itself, with a `ResizeObserver`.
- `destroy()` (since 3.0) releases the timers (rotation, animations), the listeners on `window` and
  `document.body`, the observers and the graphics resources of a view. The component calls it when it is
  removed.
- 3Dmol also destroys a view by itself, a moment after its container leaves the page. The component turns
  this off (`autoDestroy: false`): a view detached for a moment, while Angular moves its element, would be
  destroyed while the component still uses it.
- 3Dmol drops the hydrogens of a PDB block unless `keepH` is set, keeps those of a MOLfile, and ignores `keepH`
  for XYZ. The component always reads the model with `keepH: true`, then removes its hydrogens itself
  (`GLModel.removeAtoms`) when `showHydrogens` is off, so every format shows the same atoms.
- `backgroundAlpha: 0` makes the view transparent, so the background of its box follows the theme.
- `zoomTo()` fits the sphere that holds the atom centres to the height of the view, never narrower than
  `minimumZoomToDistance` (5 Å by default, which leaves a small molecule tiny), and leaves out the drawn
  radius of the atoms. The component lowers that radius to 1 Å, then zooms back (`frame()`) so that every atom
  stays whole, drawn with the van der Waals radius 3Dmol gives its element (`GLModel.vdwRadii`) and the scale
  of the style, with a 10% margin, and by the width of a view narrower than it is tall.

## Conformer data

The conformer generator needs data files (`resources.json` of OpenChemLib, about 470 kB gzipped). The build
of the web app copies the file to `/assets/vendors/openchemlib/` (`apps/web/project.json`), and the component
registers it once, on the first SMILES or flat MOLfile shown. A fixed seed gives a molecule the same
geometry at every display. The generation runs on the main thread: a few milliseconds for a small molecule,
about half a second for aspirin.
