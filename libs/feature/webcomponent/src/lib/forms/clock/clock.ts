import { defineWebComponent, IWebComponent, WebComponentTypes } from '../../web-component'

export type ClockMode = 'set' | 'read'

export interface ClockState extends IWebComponent {
  hours: number
  minutes: number
  mode: ClockMode
  step: number
  linked: boolean
  showNumbers: boolean
  size: number
  disabled: boolean
}

export const ClockComponentDefinition = defineWebComponent({
  type: WebComponentTypes.form,
  name: 'Clock',
  selector: 'wc-clock',
  description:
    "Horloge à aiguilles que l'apprenant règle en déplaçant les aiguilles des heures et des minutes, à la souris, au doigt ou au clavier. Idéale pour apprendre à lire l'heure, convertir une heure écrite en position des aiguilles, ou calculer des durées.",
  schema: {
    $schema: 'http://json-schema.org/draft-07/schema',
    type: 'object',
    properties: {
      hours: {
        type: 'number',
        default: 0,
        description:
          "L'heure indiquée par l'horloge, de 0 à 11 (une horloge à aiguilles ne distingue pas 3 h de 15 h).",
      },
      minutes: {
        type: 'number',
        default: 0,
        description: "Les minutes indiquées par l'horloge, de 0 à 59.",
      },
      mode: {
        type: 'string',
        default: 'set',
        enum: ['set', 'read'],
        description:
          "`set` : l'apprenant règle les aiguilles. `read` : l'horloge affiche l'heure sans pouvoir être modifiée.",
      },
      step: {
        type: 'number',
        default: 1,
        description: "Le pas de l'aiguille des minutes (1, 5, 15...), ramené à un diviseur de 60.",
      },
      linked: {
        type: 'boolean',
        default: true,
        description:
          "Aiguilles liées comme sur une vraie horloge : l'aiguille des heures avance avec les minutes, et un tour de l'aiguille des minutes change l'heure.",
      },
      showNumbers: {
        type: 'boolean',
        default: true,
        description: 'Afficher les nombres de 1 à 12 sur le cadran.',
      },
      size: {
        type: 'number',
        default: 240,
        description: "Le diamètre de l'horloge en pixels.",
      },
      disabled: {
        type: 'boolean',
        default: false,
        description: "Une valeur indiquant si l'horloge est désactivée.",
      },
    },
  },
  showcase: {
    hours: 3,
    minutes: 40,
    step: 5,
  },
  playgrounds: {
    'Régler l’horloge': 'regler.ple',
  },
})
