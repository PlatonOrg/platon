import { defineWebComponent, IWebComponent, WebComponentTypes } from '../../web-component'

export interface PuzzleState extends IWebComponent {
  rows: number
  cols: number
  imageUrl: string
  pieces: string[]
  order: number[]
  showNumbers: boolean
  width: number
  height: number
  disabled: boolean
}

export const PuzzleComponentDefinition = defineWebComponent({
  type: WebComponentTypes.form,
  name: 'Puzzle',
  selector: 'wc-puzzle',
  description:
    "Puzzle à reconstituer en échangeant les morceaux deux à deux, à la souris, au doigt ou au clavier. Les morceaux sont les parties d'une image découpée en grille, ou des étiquettes de texte (étapes d'une démonstration, termes d'un tableau...) à remettre à leur place.",
  schema: {
    $schema: 'http://json-schema.org/draft-07/schema',
    type: 'object',
    properties: {
      rows: {
        type: 'number',
        default: 3,
        description: 'Le nombre de lignes de la grille (de 1 à 12).',
      },
      cols: {
        type: 'number',
        default: 3,
        description: 'Le nombre de colonnes de la grille (de 1 à 12).',
      },
      imageUrl: {
        type: 'string',
        default: '',
        description:
          "L'adresse de l'image à découper. Si elle est donnée, chaque morceau montre la portion correspondante de l'image et `pieces` est ignoré.",
      },
      pieces: {
        type: 'array',
        default: [],
        items: { type: 'string' },
        description:
          "Le texte de chaque morceau (puzzle de textes), dans l'ordre correct, ligne par ligne. Le texte est affiché tel quel (pas de HTML).",
      },
      order: {
        type: 'array',
        default: [],
        items: { type: 'number' },
        description:
          'La disposition actuelle : `order[position]` est le numéro (à partir de 0) du morceau placé à cette position. Vide, les morceaux sont à leur place ; un tableau invalide est réparé. Le puzzle est résolu quand `order` vaut `[0, 1, 2, ...]`.',
      },
      showNumbers: {
        type: 'boolean',
        default: false,
        description: 'Afficher le numéro de chaque morceau dans un coin (aide).',
      },
      width: {
        type: 'number',
        default: 360,
        description: 'La largeur du puzzle en pixels.',
      },
      height: {
        type: 'number',
        default: 0,
        description:
          "La hauteur du puzzle en pixels. 0 : déduite du rapport d'aspect de l'image une fois chargée, ou automatique pour un puzzle de textes.",
      },
      disabled: {
        type: 'boolean',
        default: false,
        description: 'Une valeur indiquant si le puzzle est désactivé.',
      },
    },
  },
  showcase: {
    rows: 2,
    cols: 3,
    pieces: ['A', 'B', 'C', 'D', 'E', 'F'],
    order: [4, 0, 5, 2, 1, 3],
    showNumbers: true,
  },
  playgrounds: {
    'Remettre une démonstration dans l’ordre': 'demonstration.ple',
  },
})
