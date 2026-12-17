# wc-molecule-editor: developer notes

The user documentation is `molecule-editor.md`, published in the docs site. This file keeps what matters
for maintaining the component.

## Choice of the drawing library

Compared before writing the component, to draw a molecule in an exercise and grade it in Python:

| Library                   | License              | Deciding points                                                                                                        |
| ------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| **OpenChemLib JS**        | BSD-3                | maintained, one ES module of about 340 kB gzipped, editor without a framework, read-only mode, SMILES, MOLfile, idcode |
| Ketcher                   | Apache-2.0           | very complete, but React, MUI and the Indigo engine in WebAssembly: several megabytes                                  |
| JSME                      | BSD                  | not released since April 2024, a GWT bundle loaded by a `<script>` tag                                                 |
| Kekule.js                 | MIT                  | very heavy, little activity                                                                                            |
| ChemDoodle Web Components | GPL v3 or commercial | used by the Moodle plugin qtype_molsimilarity, but the GPL would impose its license on PLaTon, released as CeCILL-B    |

MolView (molview.org) is not a library: its code is no longer free, and its iframe embedding only shows a 3D
view, without giving back the drawn molecule.

Ketcher is the alternative to reconsider if teachers need reactions, templates or a richer toolbar, at the
cost of its weight.

## OpenChemLib constraints

- `CanvasEditor` sizes its toolbar and its drawing in fixed pixels and has no zoom option. The component
  enlarges its stage with a CSS `transform: scale()`: the editor reads pointer positions with `offsetX` and
  its size with a `ResizeObserver`, both in the untransformed coordinates, so clicks stay on target. The
  bitmap is slightly upscaled.
- Read-only is an option of the constructor: the editor is created again when `disabled` changes.
- Its own undo goes back one step only and its "clear all" empties the drawing. The component keeps its own
  history of MOLfiles (`molecule-editor.history.ts`) and takes over these two buttons: a capture listener on the
  stage finds them by position (`TOOLBAR` in the component, the grid of OpenChemLib 9.26: 2 columns of 17
  buttons of 21 px after a 2 px margin), stops their press before the editor and runs the undo or the restart
  on click. The version is pinned exactly in `package.json` so that an upgrade is a deliberate change: Dependabot
  proposes each release, and its pull request is the moment to check that grid in a browser, since the specs use a
  fake editor and cannot see it. Ctrl+Z and Ctrl+Y are caught the same way. The editor
  fires one change per gesture, so each action is one step.
- The editor writes its labels in English, such as "this enantiomer" under a chiral molecule, with no
  option to translate them.
- The package is ES modules only: Jest transpiles it with `@swc/jest` (see `jest.config.ts` of the library).

## Grading on the server

The component sends `idcode` (canonical, compared without any library), `smiles`, `formula` and the MOLfile
in `value`. `isFilled` is false for an empty drawing and for the molecule given by the exercise (same
`idcode`), so that a grader refuses an answer the learner has not started. RDKit, once in the sandbox image
(`PlatonOrg/sandbox-image`), lets a grader read the MOLfile, look for substructures and score by similarity.
