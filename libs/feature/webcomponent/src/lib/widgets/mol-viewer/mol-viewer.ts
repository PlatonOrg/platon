import { defineWebComponent, IWebComponent, WebComponentTypes } from '../../web-component'

export interface MolViewerState extends IWebComponent {
  value: string
  format: 'smiles' | 'mol' | 'pdb' | 'xyz'
  style: 'stick' | 'ballstick' | 'sphere'
  showHydrogens: boolean
  label: string
  spin: boolean
  height: string | number
}

export const MolViewerComponentDefinition = defineWebComponent({
  type: WebComponentTypes.widget,
  name: 'MolViewer',
  selector: 'wc-mol-viewer',
  description:
    "Vue 3D d'une molécule, que l'élève fait tourner et zoome à la souris ou au doigt. La molécule est donnée en SMILES ou en MOLfile, dont la géométrie 3D est calculée dans le navigateur, ou en PDB ou XYZ avec ses coordonnées.",
  schema: {
    $schema: 'http://json-schema.org/draft-07/schema',
    type: 'object',
    title: 'MolViewer',
    properties: {
      value: {
        type: 'string',
        default: '',
        description: 'La molécule à afficher, dans le format indiqué par `format`.',
      },
      format: {
        type: 'string',
        default: 'smiles',
        enum: ['smiles', 'mol', 'pdb', 'xyz'],
        description:
          'Le format de `value` : SMILES, MOLfile, PDB ou XYZ. Pour un SMILES ou un MOLfile plan (sans coordonnées en z), la géométrie 3D est calculée, hydrogènes compris.',
      },
      style: {
        type: 'string',
        default: 'ballstick',
        enum: ['stick', 'ballstick', 'sphere'],
        description: 'Le rendu : bâtonnets, boules et bâtonnets, ou sphères (modèle compact).',
      },
      showHydrogens: {
        type: 'boolean',
        default: true,
        description:
          'Afficher les hydrogènes, quel que soit le format de `value`. À masquer pour alléger une grosse molécule : seul son squelette reste affiché.',
      },
      label: {
        type: 'string',
        default: '',
        description:
          "Le nom de la molécule, affiché sous la vue et lu par les lecteurs d'écran. Laissez-le vide quand l'exercice demande de la reconnaître.",
      },
      spin: {
        type: 'boolean',
        default: false,
        description:
          "Faire tourner la molécule sur elle-même ? Jamais pour une personne qui a demandé moins d'animations à son système.",
      },
      height: {
        type: ['string', 'number'],
        default: '320px',
        description: "La hauteur de la vue, en valeur CSS ('320px', '40vh') ou en pixels si un nombre est fourni.",
      },
    },
  },
  showcase: {
    value: 'CC(=O)Oc1ccccc1C(=O)O',
    format: 'smiles',
    style: 'ballstick',
    label: 'aspirine',
  },
  playgrounds: {
    'Géométrie de l’eau': 'eau.ple',
    'Benzène (bloc PDB)': 'benzene.ple',
    'Dessiner la molécule vue en 3D': 'dessin-3d.ple',
  },
})
