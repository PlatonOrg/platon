import { defineWebComponent, IWebComponent, WebComponentTypes } from '../../web-component'

export interface InBrowserEvaluatorState extends IWebComponent {
  grader: string
  data: unknown
  timeout: number
  disabled: boolean
}

export const InBrowserEvaluatorComponentDefinition = defineWebComponent({
  type: WebComponentTypes.widget,
  name: 'InBrowserEvaluator',
  selector: 'wc-in-browser-evaluator',
  description:
    "Vérifie la réponse de l'étudiant dans son navigateur, sans appeler le serveur ni la sandbox. La vérification est indicative, aucune note n'est enregistrée, et le code de correction est visible par l'étudiant. À réserver aux entraînements.",
  schema: {
    $schema: 'http://json-schema.org/draft-07/schema',
    type: 'object',
    title: 'InBrowserEvaluator',
    required: ['grader'],
    properties: {
      grader: {
        type: 'string',
        default: '',
        description:
          'Code JavaScript de correction. Il lit `answer`, `answers` et `data`, puis affecte `grade` et `feedback`.',
      },
      data: {
        type: ['object', 'array', 'string', 'number', 'boolean', 'null'],
        default: null,
        description: 'Données transmises au code de correction, par exemple la réponse attendue.',
      },
      timeout: {
        type: 'number',
        default: 2000,
        description: "Durée maximale d'une vérification (en millisecondes).",
      },
      disabled: {
        type: 'boolean',
        default: false,
        description: 'Désactiver le composant?',
      },
    },
  },
  showcase: {
    grader: 'grade = 100\nfeedback = { type: "success", content: "Bravo !" }',
  },
  playgrounds: {
    'Vérifier sans sandbox': 'radio-group.ple',
  },
})
