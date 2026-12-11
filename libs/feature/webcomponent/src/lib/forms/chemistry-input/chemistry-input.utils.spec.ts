import { PARITY_CASES } from './chemistry-input.parity-cases'
import {
  ChemFormulaError,
  ChemPart,
  equationParts,
  formulaParts,
  parseEquation,
  parseFormula,
  toHtml,
  validateEquation,
  validateFormula,
} from './chemistry-input.utils'

/** A preview written on one line: `_x` for a subscript, `^x` for a superscript, `[x]` for a state. */
const show = (parts: ChemPart[]) =>
  parts
    .map(({ text, kind }) =>
      kind === 'sub' ? `_${text}` : kind === 'sup' ? `^${text}` : kind === 'state' ? `[${text}]` : text
    )
    .join('')

describe('parity with clib.py (the grader)', () => {
  describe.each(PARITY_CASES.formulas)('formula $input', (c) => {
    it('accepts or refuses like clib.py', () => {
      let result: unknown
      let ok = true
      try {
        const { atoms, charge, etat } = parseFormula(c.input)
        result = { atoms, charge, etat }
      } catch (error) {
        if (!(error instanceof ChemFormulaError)) throw error
        ok = false
      }
      expect(ok).toBe(c.parse_ok)
      if (ok) expect(result).toEqual(c.parse_result)

      const validation = validateFormula(c.input)
      expect(validation.ok).toBe(c.validate_ok)
      // the messages are worded differently in Python: only their presence is compared
      expect(validation.message.length > 0).toBe(c.validate_message.length > 0)
    })

    if (c.parse_ok) {
      it('renders the same HTML', () => {
        expect(toHtml(c.input)).toBe(c.html)
      })
    }
  })

  describe.each(PARITY_CASES.equations)('equation $input', (c) => {
    it('accepts or refuses like clib.py', () => {
      const validation = validateEquation(c.input)
      expect(validation.ok).toBe(c.validate_ok)
      if (c.detail) {
        const { reactants, products, arrow } = parseEquation(c.input)
        expect({ reactants, products, arrow }).toEqual(c.detail)
      }
    })
  })
})

describe('validation while typing', () => {
  it('explains why an input is refused', () => {
    expect(validateFormula('Xx2').message).toContain('élément inconnu "Xx"')
    expect(validateFormula('Ca(OH').message).toContain('parenthèse non fermée')
    expect(validateEquation('H2 + O2').message).toContain('pas de flèche')
  })

  it('never throws', () => {
    for (const text of ['', '   ', '(', ')', '^', '_', '->', '2', 'h2o', 'H2O)(']) {
      expect(() => validateFormula(text)).not.toThrow()
      expect(() => validateEquation(text)).not.toThrow()
    }
  })

  it('refuses a lowercase letter at the start of a symbol', () => {
    expect(validateFormula('h2o').ok).toBe(false)
  })
})

describe('preview', () => {
  it.each([
    ['H2O', 'H_2O'],
    ['Ca(OH)2', 'Ca(OH)_2'],
    ['SO4^2-', 'SO_4^2−'],
    ['SO4--', 'SO_4^2−'],
    ['Na+', 'Na^+'],
    ['Fe^3+_aq', 'Fe^3+[(aq)]'],
    ['H2_g', 'H_2[(g)]'],
    ['e-', 'e^−'],
  ])('%s', (input, expected) => {
    expect(show(formulaParts(input))).toBe(expected)
  })

  it('shows an incomplete input', () => {
    expect(show(formulaParts('SO4^'))).toBe('SO_4^')
    expect(formulaParts('')).toEqual([])
  })

  it.each([
    ['CH4 + 2O2 -> CO2 + 2H2O', 'CH_4 + 2O_2 → CO_2 + 2H_2O'],
    ['H2 + 1/2 O2 -> H2O', 'H_2 + 1/2O_2 → H_2O'],
    ['Fe + Cu^2+ <-> Fe^2+ + Cu', 'Fe + Cu^2+ ⇌ Fe^2+ + Cu'],
    ['Na+ + Cl- = NaCl', 'Na^+ + Cl^− → NaCl'],
    ['2H2 + O2', '2H_2 + O_2'],
  ])('equation %s', (input, expected) => {
    expect(show(equationParts(input))).toBe(expected)
  })
})
