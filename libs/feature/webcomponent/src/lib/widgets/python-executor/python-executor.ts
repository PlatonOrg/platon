import { defineWebComponent, IWebComponent, WebComponentTypes } from '../../web-component'

export interface PythonExecutorState extends IWebComponent {
  code?: string
  editorCid?: string
  stdin: string
  timeout: number
  disabled: boolean
}

export const PythonExecutorComponentDefinition = defineWebComponent({
  type: WebComponentTypes.widget,
  name: 'PythonExecutor',
  selector: 'wc-python-executor',
  description:
    "Exécute du code Python directement dans le navigateur de l'étudiant et affiche sa sortie. Permet de tester le code d'un éditeur (wc-code-editor) avant de valider sa réponse, sans passer par la sandbox et sans effet sur la note.",
  schema: {
    $schema: 'http://json-schema.org/draft-07/schema',
    type: 'object',
    title: 'PythonExecutor',
    properties: {
      code: {
        type: 'string',
        default: '',
        description: "Code à exécuter lorsque le composant n'est lié à aucun éditeur.",
      },
      editorCid: {
        type: 'string',
        default: '',
        description: "Identifiant (cid) de l'éditeur à exécuter. Par défaut, le premier éditeur de code du formulaire.",
      },
      stdin: {
        type: 'string',
        default: '',
        description: 'Entrées lues par input(), une par ligne. Modifiables par étudiant.',
      },
      timeout: {
        type: 'number',
        default: 10000,
        description: "Durée maximale d'une exécution (en millisecondes).",
      },
      disabled: {
        type: 'boolean',
        default: false,
        description: 'Désactiver le composant?',
      },
    },
  },
  showcase: {
    code: 'for i in range(3):\n    print("Bonjour", i)',
  },
  playgrounds: {
    'Tester son code': 'tester.ple',
  },
})
