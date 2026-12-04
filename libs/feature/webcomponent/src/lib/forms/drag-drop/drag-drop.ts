import { defineWebComponent, IWebComponent, WebComponentTypes } from '../../web-component'

export interface DragDropState extends IWebComponent {
  css: string
  group: string
  content: string
  disabled: boolean
  draggable: boolean
  multiple: boolean
  items: string[]
  maxItems: number
}

export const DragDropComponentDefinition = defineWebComponent({
  type: WebComponentTypes.form,
  name: 'DragDrop',
  selector: 'wc-drag-drop',
  description:
    "Composant permettant de créer des éléments déplaçables par glisser-déposer. Parfait pour les exercices de tri et classement, reconstitution de séquences, placement d'éléments sur une carte ou un schéma, ordonner des phrases, ou organiser des concepts dans un diagramme.",
  // https://json-schema.org/understanding-json-schema/
  schema: {
    $schema: 'http://json-schema.org/draft-07/schema',
    type: 'object',
    properties: {
      css: {
        type: 'string',
        default: '',
        description: 'Voir API CSS.',
      },
      group: {
        type: 'string',
        default: '',
        description: 'Le groupe auquel appartient la zone.',
      },
      content: {
        type: 'string',
        default: '',
        description: 'Le contenu en markdown de la zone.',
      },
      disabled: {
        type: 'boolean',
        default: false,
        description: "Une valeur indiquant si l'élément est désactivé.",
      },
      draggable: {
        type: 'boolean',
        default: false,
        description: 'Une valeur indiquant si le composant est une draggable.',
      },
      multiple: {
        type: 'boolean',
        default: false,
        description:
          'Pour une zone de dépôt, accepter plusieurs éléments (classement). Les contenus déposés sont alors dans `items`.',
      },
      items: {
        type: 'array',
        default: [],
        items: { type: 'string' },
        description: 'Les contenus (markdown) déposés dans une zone multiple, dans leur ordre de dépôt.',
      },
      maxItems: {
        type: 'number',
        default: 0,
        description: "Le nombre maximal d'éléments d'une zone multiple (0 pour ne pas limiter).",
      },
    },
  },
  showcase: {
    content: '$c = \\pm\\sqrt{a^2 + b^2}$',
    draggable: true,
  },
  playgrounds: {
    'Associer termes et définitions': 'definitions.ple',
    'Classer par catégories': 'edible-plants.ple',
    'Classement (zones multiples)': 'classement.ple',
  },
})
