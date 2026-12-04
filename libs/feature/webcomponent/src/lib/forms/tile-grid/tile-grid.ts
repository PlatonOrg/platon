import { defineWebComponent, IWebComponent, WebComponentTypes } from '../../web-component'

export interface TileGridState extends IWebComponent {
  rows: number
  cols: number
  values: number[][]
  colors: string[]
  labels: string[][]
  fixed: [number, number][]
  maxSelected: number
  cellSize: number
  disabled: boolean
}

export const TileGridComponentDefinition = defineWebComponent({
  type: WebComponentTypes.form,
  name: 'TileGrid',
  selector: 'wc-tile-grid',
  description:
    "Grille de cases que l'apprenant colorie d'un clic, d'un toucher, en glissant ou au clavier. Idéale pour représenter une fraction d'une figure, reproduire ou compléter un motif, repérer des cases par leurs coordonnées ou colorier selon une règle (multiples, parité...).",
  schema: {
    $schema: 'http://json-schema.org/draft-07/schema',
    type: 'object',
    properties: {
      rows: {
        type: 'number',
        default: 4,
        description: 'Le nombre de lignes de la grille (de 1 à 50).',
      },
      cols: {
        type: 'number',
        default: 6,
        description: 'Le nombre de colonnes de la grille (de 1 à 50).',
      },
      values: {
        type: 'array',
        default: [],
        items: { type: 'array', items: { type: 'number' } },
        description:
          "La couleur de chaque case, ligne par ligne (`values[ligne][colonne]`) : c'est l'indice de la couleur dans `colors`, 0 pour une case vide. Une grille vide ou incomplète est complétée avec des 0.",
      },
      colors: {
        type: 'array',
        default: ['transparent', 'var(--brand-color-primary, #1976d2)'],
        items: { type: 'string' },
        description:
          'Les couleurs possibles (couleurs CSS). La première est celle des cases vides. Un clic fait passer la case à la couleur suivante, un clic droit ou Maj+clic à la précédente.',
      },
      labels: {
        type: 'array',
        default: [],
        items: { type: 'array', items: { type: 'string' } },
        description: 'Texte facultatif affiché dans chaque case (`labels[ligne][colonne]`), en texte brut.',
      },
      fixed: {
        type: 'array',
        default: [],
        items: { type: 'array', items: { type: 'number' } },
        description:
          "Les cases que l'apprenant ne peut pas modifier, données par des paires `[ligne, colonne]` numérotées à partir de 0.",
      },
      maxSelected: {
        type: 'number',
        default: 0,
        description: 'Le nombre maximal de cases coloriées (0 pour illimité). Au-delà, le clic est refusé.',
      },
      cellSize: {
        type: 'number',
        default: 40,
        description: "La taille d'une case en pixels.",
      },
      disabled: {
        type: 'boolean',
        default: false,
        description: 'Une valeur indiquant si la grille est désactivée.',
      },
    },
  },
  showcase: {
    rows: 3,
    cols: 8,
    values: [
      [1, 1, 1, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0, 0, 0, 2],
    ],
    colors: ['transparent', 'var(--brand-color-primary, #1976d2)', '#e53935'],
    fixed: [[2, 7]],
  },
  playgrounds: {
    'Colorier une fraction d’un rectangle': 'fraction.ple',
  },
})
