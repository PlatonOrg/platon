import { defineWebComponent, IWebComponent, WebComponentTypes } from '../../web-component'

export interface MoleculeEditorState extends IWebComponent {
  value: string
  start?: string
  smiles: string
  idcode: string
  formula: string
  showFormula: boolean
  showSmiles: boolean
  height: string
  disabled: boolean
}

export const MoleculeEditorComponentDefinition = defineWebComponent({
  type: WebComponentTypes.form,
  name: 'MoleculeEditor',
  selector: 'wc-molecule-editor',
  description:
    "Éditeur graphique de molécules : l'élève dessine une molécule (atomes, liaisons, charges) à la souris ou au doigt. La réponse est enregistrée en MOLfile, en SMILES canonique et en idcode OpenChemLib, que le grader compare à la molécule attendue.",
  schema: {
    $schema: 'http://json-schema.org/draft-07/schema',
    type: 'object',
    title: 'MoleculeEditor',
    properties: {
      value: {
        type: 'string',
        default: '',
        description:
          "La molécule : au départ, celle que donne l'exercice, en SMILES ou en MOLfile ; après une modification de l'élève, le MOLfile (V2000) de son dessin.",
      },
      start: {
        type: 'string',
        readOnly: true,
        description:
          "La molécule donnée par l'exercice, copiée de value au premier affichage : la croix rouge de la barre d'outils y revient, même quand la page montre de nouveau la réponse de l'élève. Remplie par le composant.",
      },
      smiles: {
        type: 'string',
        default: '',
        readOnly: true,
        description: 'Le SMILES canonique de la molécule (OpenChemLib), avec la stéréochimie.',
      },
      idcode: {
        type: 'string',
        default: '',
        readOnly: true,
        description:
          "L'idcode OpenChemLib de la molécule : un identifiant canonique, le même pour deux dessins d'une même molécule.",
      },
      formula: {
        type: 'string',
        default: '',
        readOnly: true,
        description: 'La formule brute de la molécule (C2H6O).',
      },
      showFormula: {
        type: 'boolean',
        default: true,
        description:
          "Afficher la formule brute du dessin. À masquer quand l'exercice demande de la trouver : l'état la transmet toujours au grader.",
      },
      showSmiles: {
        type: 'boolean',
        default: true,
        description:
          "Afficher le champ SMILES sous le dessin : il suit le dessin et permet de saisir la molécule au clavier. À masquer quand l'exercice demande d'écrire le SMILES : l'état le transmet toujours au grader.",
      },
      height: {
        type: 'string',
        default: '480px',
        description: "La hauteur de la zone de dessin (valeur CSS : '480px', '60vh').",
      },
      disabled: {
        type: 'boolean',
        default: false,
        description: "Désactiver l'édition ? La molécule reste affichée, sans barre d'outils (correction).",
      },
    },
  },
  showcase: {
    value: 'CC(=O)Oc1ccccc1C(=O)O',
  },
  playgrounds: {
    'Dessiner une molécule': 'ethanol.ple',
    'Dessiner un ion': 'acetate.ple',
    'Classer un isomère (lecture du MOLfile)': 'alcool-tertiaire.ple',
    'Stéréochimie : la L-alanine': 'alanine.ple',
    'Compléter une molécule tirée au hasard': 'benzene.ple',
  },
})
