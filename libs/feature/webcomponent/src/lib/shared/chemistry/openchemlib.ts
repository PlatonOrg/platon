import type { Molecule } from 'openchemlib'
import { MemoizedPromise } from '@platon/core/common'

/** The OpenChemLib module: its types only, the code is loaded on demand. */
export type OpenChemLib = typeof import('openchemlib')

/**
 * Loads OpenChemLib (about 340 kB gzipped) the first time a component needs it: a dynamic import puts the library
 * in its own chunk, out of the main bundle and out of the chunk of the component. The bundler
 * keeps a loaded chunk, and tries a failed one again: the next calls download nothing.
 */
export function loadOpenChemLib(): Promise<OpenChemLib> {
  return import(/* webpackChunkName: "openchemlib" */ 'openchemlib')
}

/** Where the build of the app copies the data files of OpenChemLib (`apps/web/project.json`). */
const RESOURCES_URL = '/assets/vendors/openchemlib/resources.json'

let resources: MemoizedPromise<void> | undefined

/**
 * Registers the data files of OpenChemLib (about 470 kB gzipped: bond lengths, torsion angles), which its 3D
 * conformer generator needs, the first time a molecule is shown in 3D. `registerFromUrl` downloads them on every
 * call: the views of a page share one download, and a failed one is tried again by the next view.
 */
export function loadOpenChemLibResources(ocl: OpenChemLib): Promise<void> {
  resources ??= new MemoizedPromise(() => ocl.Resources.registerFromUrl(RESOURCES_URL), { retryOnError: true })
  return resources.execute()
}

/** A MOLfile spans several lines and ends with `M  END`; a SMILES is a single word. */
export function isMolfile(text: string): boolean {
  return /\r?\n/.test(text.trim()) || /M {2}END/.test(text)
}

/**
 * Reads a molecule written in SMILES or in MOLfile.
 * @returns the molecule, or `undefined` for an empty text.
 * @throws an `Error` with a French message when the text is not a molecule.
 */
export function parseMolecule(ocl: OpenChemLib, text: string): Molecule | undefined {
  if (!text.trim()) return undefined
  if (isMolfile(text)) {
    if (!/M {2}END/.test(text)) {
      throw new Error('Le MOLfile est incomplet : la ligne « M  END » manque.')
    }
    try {
      return ocl.Molecule.fromMolfile(text)
    } catch {
      throw new Error("Le MOLfile n'a pas pu être lu.")
    }
  }
  try {
    return ocl.Molecule.fromSmiles(text.trim())
  } catch {
    throw new Error(`Le SMILES « ${text.trim()} » n'est pas valide.`)
  }
}
