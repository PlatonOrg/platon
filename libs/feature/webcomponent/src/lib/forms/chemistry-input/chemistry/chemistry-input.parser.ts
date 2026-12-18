import { CHEMICAL_ELEMENTS } from './chemistry-input.elements'
import {
  ARROW_RE,
  BARE_CHARGE_RE,
  CHARGE_RE,
  ELECTRON,
  LEAD_COEFF_RE,
  STATE_RE,
  TERM_SEP_RE,
  TOKEN_RE,
} from './chemistry-input.regex'
import { ChemFormulaError } from './chemistry-input.errors'
import { ParsedFormula, ParsedEquation } from './chemistry-input.types'

export function stripState(formula: string): [string, string | null] {
  const m = STATE_RE.exec(formula)
  if (!m) return [formula, null]
  return [formula.slice(0, m.index), m[1].toLowerCase()]
}

export function stripCharge(formula: string): [string, number] {
  const m = CHARGE_RE.exec(formula)
  if (m && m.groups) {
    const base = formula.slice(0, m.index)
    const { rep, sign, n, n2, sign2 } = m.groups
    if (rep) {
      return [base, rep[0] === '+' ? rep.length : -rep.length]
    }
    const s = sign ?? sign2
    const nStr = n || n2 || '1'
    const magnitude = nStr ? parseInt(nStr, 10) : 1
    return [base, s === '+' ? magnitude : -magnitude]
  }
  const m2 = BARE_CHARGE_RE.exec(formula)
  if (m2) {
    const sign = m2[1]
    const magnitude = formula.length - m2.index
    return [formula.slice(0, m2.index), sign === '+' ? magnitude : -magnitude]
  }
  return [formula, 0]
}

/**
 * Analyze chimical formula ("H2O", "Ca(OH)2", "H3O^+", "SO4--",
 * "Fe^3+_aq"...). Throw ChemFormulaError if a token is not recognized.
 * `knownElements` : set of valid symbol(by default, the WIMS table used by clib.py).
 */
export function parseFormula(formula: string, knownElements: ReadonlySet<string> = CHEMICAL_ELEMENTS): ParsedFormula {
  if (formula == null) {
    throw new ChemFormulaError('formule vide')
  }
  formula = formula.trim()
  if (formula === 'e^-' || formula === 'e-' || formula === ELECTRON) {
    return { atoms: {}, charge: -1, etat: null }
  }
  const [afterState, etat] = stripState(formula)
  const [afterCharge, charge] = stripCharge(afterState)
  const compact = afterCharge.replace(/ /g, '')
  if (!compact) {
    throw new ChemFormulaError(`formule vide : ${JSON.stringify(formula)}`)
  }

  const stack: Array<Record<string, number>> = [{}]
  let pos = 0
  TOKEN_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = TOKEN_RE.exec(compact)) !== null) {
    if (m.index !== pos) {
      throw new ChemFormulaError(
        `caractère inattendu dans la formule ${JSON.stringify(formula)} ` +
          `à la position ${pos} : ${JSON.stringify(compact[pos] ?? '')}`
      )
    }
    pos = m.index + m[0].length
    const { open, close, mult: multiplier, elem, count } = m.groups ?? {}
    if (open) {
      stack.push({})
    } else if (close !== undefined) {
      if (stack.length === 1) {
        throw new ChemFormulaError(`parenthèse fermante en trop : ${JSON.stringify(formula)}`)
      }
      const mult = multiplier ? parseInt(multiplier, 10) : 1
      const top = stack.pop() ?? {}
      const parent = stack[stack.length - 1]
      for (const [el, n] of Object.entries(top)) {
        parent[el] = (parent[el] ?? 0) + n * mult
      }
    } else {
      if (!knownElements.has(elem)) {
        throw new ChemFormulaError(`élément inconnu ${JSON.stringify(elem)} dans la formule ${JSON.stringify(formula)}`)
      }
      const top = stack[stack.length - 1]
      top[elem] = (top[elem] ?? 0) + (count ? parseInt(count, 10) : 1)
    }
  }
  if (pos !== compact.length) {
    throw new ChemFormulaError(`fin de formule inattendue : ${JSON.stringify(formula)}`)
  }
  if (stack.length !== 1) {
    throw new ChemFormulaError(`parenthèse non fermée : ${JSON.stringify(formula)}`)
  }
  return { atoms: stack[0], charge, etat }
}

/** Analyze 'CH4 + 2O2 -> CO2 + 2H2O' ou '2H3O^+ + 2e^- <-> H2 + 2H2O'. */
export function parseEquation(text: string): ParsedEquation {
  const m = ARROW_RE.exec(text)
  if (!m) {
    throw new ChemFormulaError(`pas de flèche (-> ou <->) dans ${JSON.stringify(text)}`)
  }
  const left = text.slice(0, m.index)
  const right = text.slice(m.index + m[0].length)
  const arrow = m[0] === '<->' ? '<->' : '->'
  return { reactants: splitTerms(left), products: splitTerms(right), arrow }
}

function splitTerms(side: string): string[] {
  return side
    .trim()
    .split(TERM_SEP_RE)
    .map((raw) => raw.trim())
    .filter((raw) => raw.length > 0)
    .map((raw) => {
      const m = LEAD_COEFF_RE.exec(raw)
      return m ? m[2].trim() : raw
    })
}
