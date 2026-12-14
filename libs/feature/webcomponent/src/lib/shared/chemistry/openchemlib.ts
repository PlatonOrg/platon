import type { Molecule } from 'openchemlib'

/** The OpenChemLib module: its types only, the code is loaded on demand. */
export type OpenChemLib = typeof import('openchemlib')

let loading: Promise<OpenChemLib> | undefined

/**
 * Loads OpenChemLib (about 340 kB gzipped) the first time an editor needs it: a dynamic import puts the library
 * in its own chunk, out of the main bundle and out of the chunk of the component.
 */
export function loadOpenChemLib(): Promise<OpenChemLib> {
  loading ??= import(/* webpackChunkName: "openchemlib" */ 'openchemlib').catch((error) => {
    // a failed load (network) is tried again by the next editor
    loading = undefined
    throw error
  })
  return loading
}

/** Where the build of the app copies the data files of OpenChemLib (`apps/web/project.json`). */
const RESOURCES_URL = '/assets/vendors/openchemlib/resources.json'

let registering: Promise<void> | undefined

/**
 * Registers the data files of OpenChemLib (about 470 kB gzipped: bond lengths, torsion angles), which its 3D
 * conformer generator needs, the first time a molecule is shown in 3D.
 */
export function loadOpenChemLibResources(ocl: OpenChemLib): Promise<void> {
  registering ??= ocl.Resources.registerFromUrl(RESOURCES_URL).catch((error) => {
    registering = undefined
    throw error
  })
  return registering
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
