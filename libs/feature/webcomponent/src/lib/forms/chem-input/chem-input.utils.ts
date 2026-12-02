/**
 * Public entry point for the pure (non-Angular) logic of `wc-chem-input`.
 *
 * Exposes parsing, validation, and preview features for chemical formulas
 * and equations defined in the `chemistry/` folder.
 *
 * The grammar is aligned with `clib.py` (based on `chemeq.cc/.y/.l`).
 * This logic provides immediate feedback to the student while typing;
 * `clib.py` remains the single source of truth for grading.
 *
 * Compatibility between the two implementations is verified by parity
 * tests (`chem-input.utils.spec.ts`).
 */

export * from './chemistry/chem-input.types'
export * from './chemistry/chem-input.errors'

export * from './chemistry/chem-input.parser'
export * from './chemistry/chem-input.validator'
export * from './chemistry/chem-input.renderer'
