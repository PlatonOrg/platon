import { CHEMICAL_ELEMENTS } from './chemistry-input.elements'
import { ChemFormulaError } from './chemistry-input.errors'
import { parseEquation, parseFormula } from './chemistry-input.parser'
import { Validation } from './chemistry-input.types'

/**
 * Validates formula input (a single species), never throwing — for immediate feedback to the student while typing,
 * before final grading (which remains handled server-side by clib.py).
 */
export function validateFormula(text: string, knownElements: ReadonlySet<string> = CHEMICAL_ELEMENTS): Validation {
  const t = (text ?? '').trim()
  if (!t) return { ok: false, message: 'saisie vide' }
  try {
    parseFormula(t, knownElements)
  } catch (e) {
    if (e instanceof ChemFormulaError) return { ok: false, message: e.message }
    throw e
  }
  return { ok: true, message: '' }
}

/** Validates a full equation input, formula by formula. */
export function validateEquation(text: string, knownElements: ReadonlySet<string> = CHEMICAL_ELEMENTS): Validation {
  const t = (text ?? '').trim()
  if (!t) return { ok: false, message: 'saisie vide' }
  try {
    const eq = parseEquation(t)
    for (const formula of [...eq.reactants, ...eq.products]) {
      parseFormula(formula, knownElements)
    }
  } catch (e) {
    if (e instanceof ChemFormulaError) return { ok: false, message: e.message }
    throw e
  }
  return { ok: true, message: '' }
}
