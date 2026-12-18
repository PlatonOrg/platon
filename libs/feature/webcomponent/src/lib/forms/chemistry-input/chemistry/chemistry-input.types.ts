export interface ParsedFormula {
  atoms: Record<string, number>
  charge: number
  etat: string | null
}

export interface Validation {
  ok: boolean
  message: string
}

export interface ParsedEquation {
  reactants: string[] // formulas only, coefficient were removed (display only)
  products: string[]
  arrow: '->' | '<->'
}

/** Piece of an input preview: normal text, index, superscript (load), or physical state. */
export interface ChemPart {
  text: string
  kind: 'text' | 'sub' | 'sup' | 'state'
}
