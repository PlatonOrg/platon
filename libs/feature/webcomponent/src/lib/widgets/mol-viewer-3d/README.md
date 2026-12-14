# wc-mol-viewer-3d: developer notes

The user documentation is `mol-viewer-3d.md`, published in the docs site. This file keeps what matters for
maintaining the component.

## Libraries

- **3Dmol.js** (BSD-3) draws the molecule. Its version is pinned in `package.json`: the component reaches two
  of its private fields (below), to check when upgrading. Its own types are used, no local declaration.
- **OpenChemLib** (BSD-3), already used by `wc-molecule-editor`, turns a SMILES or a flat MOLfile into a 3D
  geometry with its `ConformerGenerator`. The loader and the reading of SMILES and MOLfiles are shared in
  `shared/chemistry/openchemlib.ts`.

## 3Dmol constraints

- All the views of a page draw through one shared WebGL context (an `OffscreenCanvas` copied into each
  canvas), so a removed view holds no context of its own.
- A view watches its container with a `ResizeObserver` and an `IntersectionObserver` and follows its size by
  itself. 3Dmol never releases them: the component disconnects them through the private fields `divwatcher`
  and `intwatcher` when it is removed.
- `spin()` starts a 25 ms timer that only stops when its canvas is detached and the shared context is lost,
  which does not happen while other views live: the component calls `spin(false)` when it is removed.
- Each view also adds a `resize` listener on `window` and `mouseup`/`touchend` listeners on `document.body`,
  bound inline: they cannot be removed, and keep a removed view in memory until the page is reloaded.
- `backgroundAlpha: 0` makes the view transparent, so the background of its box follows the theme.

## Conformer data

The conformer generator needs data files (`resources.json` of OpenChemLib, about 470 kB gzipped). The build
of the web app copies the file to `/assets/vendors/openchemlib/` (`apps/web/project.json`), and the component
registers it once, on the first SMILES or flat MOLfile shown. A fixed seed gives a molecule the same
geometry at every display. The generation runs on the main thread: a few milliseconds for a small molecule,
about half a second for aspirin.
