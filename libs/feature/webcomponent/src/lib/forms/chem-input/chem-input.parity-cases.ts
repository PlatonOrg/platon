// Généré par gen_parity_cases.py avec clib.py (la référence du grader) et wims_atomic_masses.json (la table
// de WIMS, mêmes 103 symboles que chem-input.elements.ts). Ne pas modifier à la main : régénérer si clib.py change.
export const PARITY_CASES = {
  formulas: [
    {
      input: 'H2O',
      parse_ok: true,
      parse_result: {
        atoms: {
          H: 2,
          O: 1,
        },
        charge: 0,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'H<sub>2</sub>O',
    },
    {
      input: 'Ca(OH)2',
      parse_ok: true,
      parse_result: {
        atoms: {
          Ca: 1,
          O: 2,
          H: 2,
        },
        charge: 0,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'Ca(OH)<sub>2</sub>',
    },
    {
      input: 'C6H12O6',
      parse_ok: true,
      parse_result: {
        atoms: {
          C: 6,
          H: 12,
          O: 6,
        },
        charge: 0,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'C<sub>6</sub>H<sub>12</sub>O<sub>6</sub>',
    },
    {
      input: 'C6 H12 O6',
      parse_ok: true,
      parse_result: {
        atoms: {
          C: 6,
          H: 12,
          O: 6,
        },
        charge: 0,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'C<sub>6</sub> H<sub>12</sub> O<sub>6</sub>',
    },
    {
      input: 'Fe2(SO4)3',
      parse_ok: true,
      parse_result: {
        atoms: {
          Fe: 2,
          S: 3,
          O: 12,
        },
        charge: 0,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'Fe<sub>2</sub>(SO<sub>4</sub>)<sub>3</sub>',
    },
    {
      input: 'H3O^+',
      parse_ok: true,
      parse_result: {
        atoms: {
          H: 3,
          O: 1,
        },
        charge: 1,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'H<sub>3</sub>O<sup>+</sup>',
    },
    {
      input: 'SO4^2-',
      parse_ok: true,
      parse_result: {
        atoms: {
          S: 1,
          O: 4,
        },
        charge: -2,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'SO<sub>4</sub><sup>2-</sup>',
    },
    {
      input: 'COCl2^++',
      parse_ok: true,
      parse_result: {
        atoms: {
          C: 1,
          O: 1,
          Cl: 2,
        },
        charge: 2,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'COCl<sub>2</sub><sup>2+</sup>',
    },
    {
      input: 'COCl2^2-',
      parse_ok: true,
      parse_result: {
        atoms: {
          C: 1,
          O: 1,
          Cl: 2,
        },
        charge: -2,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'COCl<sub>2</sub><sup>2-</sup>',
    },
    {
      input: 'Fe^3+_aq',
      parse_ok: true,
      parse_result: {
        atoms: {
          Fe: 1,
        },
        charge: 3,
        etat: 'aq',
      },
      validate_ok: true,
      validate_message: '',
      html: 'Fe<sup>3+</sup>',
    },
    {
      input: 'Na+',
      parse_ok: true,
      parse_result: {
        atoms: {
          Na: 1,
        },
        charge: 1,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'Na<sup>+</sup>',
    },
    {
      input: 'Fe+++',
      parse_ok: true,
      parse_result: {
        atoms: {
          Fe: 1,
        },
        charge: 3,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'Fe<sup>3+</sup>',
    },
    {
      input: 'Cl-',
      parse_ok: true,
      parse_result: {
        atoms: {
          Cl: 1,
        },
        charge: -1,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'Cl<sup>-</sup>',
    },
    {
      input: 'SO4--',
      parse_ok: true,
      parse_result: {
        atoms: {
          S: 1,
          O: 4,
        },
        charge: -2,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'SO<sub>4</sub><sup>2-</sup>',
    },
    {
      input: 'NO3-',
      parse_ok: true,
      parse_result: {
        atoms: {
          N: 1,
          O: 3,
        },
        charge: -1,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'NO<sub>3</sub><sup>-</sup>',
    },
    {
      input: 'PO4---',
      parse_ok: true,
      parse_result: {
        atoms: {
          P: 1,
          O: 4,
        },
        charge: -3,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'PO<sub>4</sub><sup>3-</sup>',
    },
    {
      input: 'Fe^2+',
      parse_ok: true,
      parse_result: {
        atoms: {
          Fe: 1,
        },
        charge: 2,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'Fe<sup>2+</sup>',
    },
    {
      input: 'H2_g',
      parse_ok: true,
      parse_result: {
        atoms: {
          H: 2,
        },
        charge: 0,
        etat: 'g',
      },
      validate_ok: true,
      validate_message: '',
      html: 'H<sub>2</sub>',
    },
    {
      input: 'Cu_s',
      parse_ok: true,
      parse_result: {
        atoms: {
          Cu: 1,
        },
        charge: 0,
        etat: 's',
      },
      validate_ok: true,
      validate_message: '',
      html: 'Cu',
    },
    {
      input: 'NH3_g',
      parse_ok: true,
      parse_result: {
        atoms: {
          N: 1,
          H: 3,
        },
        charge: 0,
        etat: 'g',
      },
      validate_ok: true,
      validate_message: '',
      html: 'NH<sub>3</sub>',
    },
    {
      input: 'Fe2+',
      parse_ok: true,
      parse_result: {
        atoms: {
          Fe: 2,
        },
        charge: 1,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'Fe<sub>2</sub><sup>+</sup>',
    },
    {
      input: 'e^-',
      parse_ok: true,
      parse_result: {
        atoms: {},
        charge: -1,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'e<sup>-</sup>',
    },
    {
      input: 'e-',
      parse_ok: true,
      parse_result: {
        atoms: {},
        charge: -1,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'e<sup>-</sup>',
    },
    {
      input: 'e',
      parse_ok: true,
      parse_result: {
        atoms: {},
        charge: -1,
        etat: null,
      },
      validate_ok: true,
      validate_message: '',
      html: 'e',
    },
    {
      input: '',
      parse_ok: false,
      parse_result: {
        error: "formule vide : ''",
      },
      validate_ok: false,
      validate_message: 'saisie vide',
      html: null,
    },
    {
      input: 'Xx2',
      parse_ok: false,
      parse_result: {
        error: "élément inconnu 'Xx' dans la formule 'Xx2'",
      },
      validate_ok: false,
      validate_message: "élément inconnu 'Xx' dans la formule 'Xx2'",
      html: null,
    },
    {
      input: 'Ca(OH',
      parse_ok: false,
      parse_result: {
        error: "parenthèse non fermée : 'Ca(OH'",
      },
      validate_ok: false,
      validate_message: "parenthèse non fermée : 'Ca(OH'",
      html: null,
    },
    {
      input: 'Ca(OH))2',
      parse_ok: false,
      parse_result: {
        error: "parenthèse fermante en trop : 'Ca(OH))2'",
      },
      validate_ok: false,
      validate_message: "parenthèse fermante en trop : 'Ca(OH))2'",
      html: null,
    },
    {
      input: 'H2O)',
      parse_ok: false,
      parse_result: {
        error: "parenthèse fermante en trop : 'H2O)'",
      },
      validate_ok: false,
      validate_message: "parenthèse fermante en trop : 'H2O)'",
      html: null,
    },
  ],
  equations: [
    {
      input: 'H2 + O2 -> H2O',
      validate_ok: true,
      validate_message: '',
      detail: {
        reactants: ['H2', 'O2'],
        products: ['H2O'],
        arrow: '->',
      },
    },
    {
      input: 'CH4 + 2O2 -> CO2 + 2H2O',
      validate_ok: true,
      validate_message: '',
      detail: {
        reactants: ['CH4', 'O2'],
        products: ['CO2', 'H2O'],
        arrow: '->',
      },
    },
    {
      input: 'H2 + 1/2 O2 -> H2O',
      validate_ok: true,
      validate_message: '',
      detail: {
        reactants: ['H2', 'O2'],
        products: ['H2O'],
        arrow: '->',
      },
    },
    {
      input: '2H3O^+ + 2e^- -> H2 + 2H2O',
      validate_ok: true,
      validate_message: '',
      detail: {
        reactants: ['H3O^+', 'e^-'],
        products: ['H2', 'H2O'],
        arrow: '->',
      },
    },
    {
      input: 'Fe + Cu^2+ -> Fe^2+ + Cu',
      validate_ok: true,
      validate_message: '',
      detail: {
        reactants: ['Fe', 'Cu^2+'],
        products: ['Fe^2+', 'Cu'],
        arrow: '->',
      },
    },
    {
      input: 'Na+ + Cl- -> NaCl',
      validate_ok: true,
      validate_message: '',
      detail: {
        reactants: ['Na+', 'Cl-'],
        products: ['NaCl'],
        arrow: '->',
      },
    },
    {
      input: 'Fe -> Fe^2+ + 2e-',
      validate_ok: true,
      validate_message: '',
      detail: {
        reactants: ['Fe'],
        products: ['Fe^2+', 'e-'],
        arrow: '->',
      },
    },
    {
      input: 'Ag^+ + 1/2 SO4^2- -> 1/2 Ag2(SO4)',
      validate_ok: true,
      validate_message: '',
      detail: {
        reactants: ['Ag^+', 'SO4^2-'],
        products: ['Ag2(SO4)'],
        arrow: '->',
      },
    },
    {
      input: '2H2_g + O2_g -> 2H2O',
      validate_ok: true,
      validate_message: '',
      detail: {
        reactants: ['H2_g', 'O2_g'],
        products: ['H2O'],
        arrow: '->',
      },
    },
    {
      input: 'H2 + O2',
      validate_ok: false,
      validate_message: "pas de flèche (-> ou <->) dans 'H2 + O2'",
      detail: null,
    },
    {
      input: 'H2 + O2 -> H2Ox',
      validate_ok: false,
      validate_message: "élément inconnu 'Ox' dans la formule 'H2Ox'",
      detail: null,
    },
  ],
}
