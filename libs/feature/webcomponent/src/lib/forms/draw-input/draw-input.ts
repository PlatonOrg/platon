import { defineWebComponent, IWebComponent, WebComponentTypes } from '../../web-component'
import type { DrawObject, DrawTool } from './draw-input.utils'

export type { DrawObject, DrawTool } from './draw-input.utils'

export interface DrawInputState extends IWebComponent {
  xmin: number
  xmax: number
  ymin: number
  ymax: number
  width: number
  height: number
  grid: number
  snap: number
  axes: boolean
  background: string
  tools: DrawTool[]
  tool: DrawTool | ''
  objects: DrawObject[]
  fixedObjects: DrawObject[]
  maxObjects: number
  disabled: boolean
}

export const DrawInputComponentDefinition = defineWebComponent({
  type: WebComponentTypes.form,
  name: 'DrawInput',
  selector: 'wc-draw-input',
  description:
    "Zone de dessin repérée où l'apprenant trace des points, segments, droites, demi-droites, vecteurs, cercles et polygones, à la souris, au doigt ou au clavier. Idéale pour placer des points dans un repère, tracer une droite d'équation donnée, construire une figure ou compléter un graphique.",
  schema: {
    $schema: 'http://json-schema.org/draft-07/schema',
    type: 'object',
    properties: {
      xmin: { type: 'number', default: -10, description: 'Abscisse minimale du repère.' },
      xmax: { type: 'number', default: 10, description: 'Abscisse maximale du repère.' },
      ymin: { type: 'number', default: -10, description: 'Ordonnée minimale du repère.' },
      ymax: { type: 'number', default: 10, description: 'Ordonnée maximale du repère.' },
      width: { type: 'number', default: 400, description: 'Largeur de la zone de dessin en pixels.' },
      height: {
        type: 'number',
        default: 0,
        description: 'Hauteur en pixels. 0 : calculée pour garder la même échelle sur les deux axes.',
      },
      grid: { type: 'number', default: 1, description: 'Pas du quadrillage dans le repère (0 : pas de quadrillage).' },
      snap: {
        type: 'number',
        default: 0,
        description: "Pas d'aimantation des points (0 : points libres). Par exemple 1 pour des coordonnées entières.",
      },
      axes: { type: 'boolean', default: true, description: 'Afficher les axes gradués.' },
      background: {
        type: 'string',
        default: '',
        description: "URL d'une image de fond, étirée sur tout le repère (figure à compléter, carte...).",
      },
      tools: {
        type: 'array',
        default: ['point'],
        items: { type: 'string', enum: ['point', 'segment', 'line', 'ray', 'arrow', 'circle', 'polygon', 'polyline'] },
        description:
          'Les outils proposés : point, segment, line (droite), ray (demi-droite), arrow (vecteur), circle, polygon, polyline (ligne brisée).',
      },
      tool: {
        type: 'string',
        default: '',
        description: 'Outil sélectionné (vide : le premier de `tools`).',
      },
      objects: {
        type: 'array',
        default: [],
        description:
          "Les objets tracés par l'apprenant : `{type, points}` avec les points dans le repère (`radius` en plus pour un cercle).",
      },
      fixedObjects: {
        type: 'array',
        default: [],
        description: 'Objets affichés mais non modifiables (figure de départ), au même format que `objects`.',
      },
      maxObjects: {
        type: 'number',
        default: 0,
        description: "Nombre maximal d'objets que l'apprenant peut tracer (0 : pas de limite).",
      },
      disabled: { type: 'boolean', default: false, description: 'Désactiver le dessin.' },
    },
  },
  showcase: {
    xmin: -5,
    xmax: 5,
    ymin: -5,
    ymax: 5,
    snap: 0.5,
    tools: ['point', 'segment', 'line', 'circle', 'polygon'],
    fixedObjects: [
      {
        type: 'segment',
        points: [
          [-3, -2],
          [2, 1],
        ],
      },
    ],
  },
  playgrounds: {
    'Tracer une droite d’équation donnée': 'droite.ple',
  },
})
