export const ELECTRON = 'e'

// WIMS physical state suffix : H2_g, Fe^3+_aq, Cu_s, NH3_g...
export const STATE_RE = /_(g|s|l|aq\d*)$/i

// Charge with '^' : "^2-", "^+", "^++"... (see clib.py : _CHARGE_RE)
export const CHARGE_RE = /\^(?<rep>[+]+|-+)$|\^(?<sign>[+-])(?<n>\d*)$|\^(?<n2>\d*)(?<sign2>[+-])$/

// Bare charge, without '^' : "Na+", "Fe+++", "Cl-", "SO4--". The magnitude comes
// ONLY from the number of repeated signs, never from a precding digit
// (it belongs to the index of the previous atom : "SO4--" = S, O4, charge
// -2, not 4 fois charged -1). A charge digit must be written with '^'
// ("Fe^2+"), never bare ("Fe2+" is read "2 atomes of Fe", charge +1).
export const BARE_CHARGE_RE = /([+-])\1*$/

export const TOKEN_RE = /(?<open>\()|(?<close>\)(?<mult>\d*))|(?<elem>[A-Z][a-z]?)(?<count>\d*)/g

export const TERM_SEP_RE = /\s+\+\s+/

export const ARROW_RE = /<->|->|=/

export const LEAD_COEFF_RE = /^(\d+(?:\/\d+)?)\s*(.+)$/
