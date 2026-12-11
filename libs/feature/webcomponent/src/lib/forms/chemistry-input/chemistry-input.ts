import { defineWebComponent, IWebComponent, WebComponentTypes } from '../../web-component'

export interface chemistryInputState extends IWebComponent {
  value: string
  mode: 'formula' | 'equation'
  placeholder: string
  css: string
  previewCss: string
  helpers: boolean
  disabled: boolean
}

export const chemistryInputComponentDefinition = defineWebComponent({
  type: WebComponentTypes.form,
  name: 'ChemistryInput',
  selector: 'wc-chemistry-input',
  description:
    "Champ de saisie d'une formule ou d'une équation chimique en texte brut (H2O, SO4^2-, CH4 + 2O2 -> CO2 + 2H2O). Affiche un aperçu avec indices et charges et signale une saisie mal formée pendant la frappe, sans bloquer l'envoi, la correction reste celle du grader.",
  schema: {
    $schema: 'http://json-schema.org/draft-07/schema',
    type: 'object',
    title: 'ChemistryInput',
    properties: {
      value: {
        type: 'string',
        default: '',
        description: "La saisie de l'élève, en texte brut.",
      },
      mode: {
        type: 'string',
        default: 'formula',
        enum: ['formula', 'equation'],
        description: 'Saisie attendue : une formule (une espèce) ou une équation complète.',
      },
      placeholder: {
        type: 'string',
        default: '',
        description: 'Le texte indicatif du champ de saisie.',
      },
      helpers: {
        type: 'boolean',
        default: true,
        description: 'Afficher les boutons qui insèrent la notation (^, _g, ->...) à la position du curseur.',
      },
      disabled: {
        type: 'boolean',
        default: false,
        description: 'Désactiver le champ de saisie ?',
      },
      css: {
        type: 'string',
        default: '',
        description: 'CSS pour la zone de saisie. Voir API CSS.',
      },
      previewCss: {
        type: 'string',
        default: '',
        description: 'CSS pour la prévisualisation. Voir API CSS.',
      },
    },
  },
  showcase: {
    mode: 'equation',
    value: 'CH4 + 2O2 -> CO2 + 2H2O',
  },
  playgrounds: {
    'Formule d’un ion': 'ion.ple',
    'Équilibrer une équation': 'equation.ple',
  },
})
