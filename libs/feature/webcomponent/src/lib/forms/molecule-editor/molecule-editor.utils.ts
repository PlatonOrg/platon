import type { Molecule } from 'openchemlib'
import type { OpenChemLib } from './molecule-editor.loader'

/** What the component writes in its state for a molecule. */
export interface MoleculeDescription {
  /** MOLfile V2000, with the 2D coordinates of the drawing. */
  molfile: string
  /** Canonical isomeric SMILES of OpenChemLib. */
  smiles: string
  /** Canonical idcode of OpenChemLib: equal for two drawings of the same molecule. */
  idcode: string
  /** Molecular formula in Hill order (`C2H6O`), with the charge written as `wc-chemistry-input` does (`C2H3O2^-`). */
  formula: string
  /** Number of atoms (implicit hydrogens excluded): 0 for an empty drawing. */
  atoms: number
}

export const EMPTY_DESCRIPTION: MoleculeDescription = { molfile: '', smiles: '', idcode: '', formula: '', atoms: 0 }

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

/** Describes `molecule` in the formats a grader compares; an empty molecule gives empty strings. */
export function describeMolecule(molecule: Molecule | undefined): MoleculeDescription {
  if (!molecule || molecule.getAllAtoms() === 0) return EMPTY_DESCRIPTION
  return {
    molfile: molecule.toMolfile(),
    smiles: molecule.toIsomericSmiles(),
    idcode: molecule.getIDCode(),
    formula: formulaWithCharge(molecule),
    atoms: molecule.getAllAtoms(),
  }
}

/** `getMolecularFormula` leaves the charge out: `C2H3O2` for the acetate ion, written here `C2H3O2^-`. */
function formulaWithCharge(molecule: Molecule): string {
  let charge = 0
  for (let atom = 0; atom < molecule.getAllAtoms(); atom++) {
    charge += molecule.getAtomCharge(atom)
  }
  const formula = molecule.getMolecularFormula().formula
  if (!charge) return formula
  const sign = charge > 0 ? '+' : '-'
  return `${formula}^${Math.abs(charge) > 1 ? Math.abs(charge) : ''}${sign}`
}

/** A piece of a formula to display: the counts in subscript, the charge in superscript. */
export interface FormulaPart {
  kind: 'text' | 'sub' | 'sup'
  text: string
}

/** Cuts a formula written by `describeMolecule` (`C2H3O2^-`) into pieces to display. */
export function formulaParts(formula: string): FormulaPart[] {
  const [body, charge] = formula.split('^')
  const parts: FormulaPart[] = (body.match(/\d+|\D+/g) ?? []).map((text) => ({
    kind: /^\d/.test(text) ? 'sub' : 'text',
    text,
  }))
  if (charge) {
    parts.push({ kind: 'sup', text: charge.replace('-', '\u2212') })
  }
  return parts
}

/** What a screen reader says of a molecule shown read-only: its formula, the charge in words, and its SMILES. */
export function moleculeLabel(description: Pick<MoleculeDescription, 'formula' | 'smiles'>): string {
  if (!description.smiles) return 'Aucune molécule'
  const [body, charge] = description.formula.split('^')
  const formula = charge ? `${body}, charge ${charge.replace('-', '\u2212')}` : body
  return `Molécule ${formula}, SMILES ${description.smiles}`
}
