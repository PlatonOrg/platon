import { ARROW_RE, TERM_SEP_RE } from './chemistry-input.regex'
import { stripState, stripCharge } from './chemistry-input.parser'
import { ChemPart } from './chemistry-input.types'

/**HTML render with subscript/exponent — slib(chemistry/brut2html ...). */
export function toHtml(formula: string): string {
  const [afterState] = stripState(formula.trim())
  const [base, charge] = stripCharge(afterState)
  let html = base.replace(/(\d+)/g, '<sub>$1</sub>')
  if (charge) {
    const sign = charge > 0 ? '+' : '-'
    const n = Math.abs(charge)
    html += `<sup>${n !== 1 ? n : ''}${sign}</sup>`
  }
  return html
}

const STATE_LABELS: Record<string, string> = { g: '(g)', l: '(l)', s: '(s)' }

/**
 *Preview of a formula, split into chunks/parts to render without HTML (student input is never interpreted as HTML).
  Never throws: incomplete input also has a preview
 */
export function formulaParts(formula: string): ChemPart[] {
  const [afterState, etat] = stripState((formula ?? '').trim())
  const [base, charge] = stripCharge(afterState)
  const parts: ChemPart[] = []
  for (const piece of base.split(/(\d+)/)) {
    if (piece) parts.push({ text: piece, kind: /^\d+$/.test(piece) ? 'sub' : 'text' })
  }
  if (charge) {
    const n = Math.abs(charge)
    parts.push({ text: `${n !== 1 ? n : ''}${charge > 0 ? '+' : '−'}`, kind: 'sup' })
  }
  if (etat) {
    parts.push({ text: STATE_LABELS[etat] ?? `(${etat})`, kind: 'state' })
  }
  return parts
}

/** equation preview : coefficients in plain text, formulas as formulaParts, typographic arrow. */
export function equationParts(text: string): ChemPart[] {
  const m = ARROW_RE.exec(text ?? '')
  const sides = m ? [text.slice(0, m.index), text.slice(m.index + m[0].length)] : [text ?? '']
  const parts: ChemPart[] = []
  sides.forEach((side, index) => {
    if (index === 1) parts.push({ text: m?.[0] === '<->' ? ' ⇌ ' : ' → ', kind: 'text' })
    const terms = side
      .trim()
      .split(TERM_SEP_RE)
      .filter((term) => term.trim())
    terms.forEach((term, i) => {
      if (i > 0) parts.push({ text: ' + ', kind: 'text' })
      const coeff = /^(\d+(?:\/\d+)?)\s*(.*)$/.exec(term.trim())
      if (coeff && coeff[2]) {
        parts.push({ text: coeff[1], kind: 'text' })
        parts.push(...formulaParts(coeff[2]))
      } else {
        parts.push(...formulaParts(term))
      }
    })
  })
  return parts
}
