import * as OCL from 'openchemlib'
import {
  describeMolecule,
  EMPTY_DESCRIPTION,
  formulaParts,
  isMolfile,
  moleculeLabel,
  parseMolecule,
} from './molecule-editor.utils'

const ETHANOL_MOLFILE = `
  manual

  3  2  0  0  0  0  0  0  0  0999 V2000
    0.0000    0.0000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0
    0.8660    0.5000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    1.7321    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
  1  2  1  0  0  0  0
  2  3  1  0  0  0  0
M  END
`

describe('molecule editor helpers', () => {
  describe('isMolfile', () => {
    it('tells a MOLfile from a SMILES', () => {
      expect(isMolfile(ETHANOL_MOLFILE)).toBe(true)
      expect(isMolfile('CCO')).toBe(false)
      expect(isMolfile('  CC(=O)[O-]  ')).toBe(false)
    })
  })

  describe('parseMolecule', () => {
    it('reads nothing from an empty text', () => {
      expect(parseMolecule(OCL, '   ')).toBeUndefined()
    })

    it('reads a SMILES', () => {
      expect(parseMolecule(OCL, ' OCC ')?.toIsomericSmiles()).toBe('CCO')
    })

    it('reads a MOLfile', () => {
      expect(parseMolecule(OCL, ETHANOL_MOLFILE)?.toIsomericSmiles()).toBe('CCO')
    })

    it('explains an invalid SMILES in French', () => {
      expect(() => parseMolecule(OCL, 'Xyz')).toThrow("Le SMILES « Xyz » n'est pas valide.")
    })

    it('refuses a MOLfile without its end line', () => {
      expect(() => parseMolecule(OCL, ETHANOL_MOLFILE.replace('M  END', ''))).toThrow(
        'Le MOLfile est incomplet : la ligne « M  END » manque.'
      )
    })
  })

  describe('describeMolecule', () => {
    it('describes nothing for an empty drawing', () => {
      expect(describeMolecule(undefined)).toEqual(EMPTY_DESCRIPTION)
      expect(describeMolecule(new OCL.Molecule(0, 0))).toEqual(EMPTY_DESCRIPTION)
    })

    it('gives the same SMILES and idcode for two drawings of ethanol', () => {
      const fromSmiles = describeMolecule(OCL.Molecule.fromSmiles('OCC'))
      const fromMolfile = describeMolecule(OCL.Molecule.fromMolfile(ETHANOL_MOLFILE))
      expect(fromSmiles).toMatchObject({ smiles: 'CCO', idcode: 'eMHAIh@', formula: 'C2H6O', atoms: 3 })
      expect(fromMolfile.idcode).toBe(fromSmiles.idcode)
      expect(fromMolfile.smiles).toBe(fromSmiles.smiles)
    })

    it('tells two isomers apart, with the same formula', () => {
      const ethanol = describeMolecule(OCL.Molecule.fromSmiles('CCO'))
      const ether = describeMolecule(OCL.Molecule.fromSmiles('COC'))
      expect(ether.formula).toBe(ethanol.formula)
      expect(ether.idcode).not.toBe(ethanol.idcode)
    })

    it('tells two enantiomers apart', () => {
      const l = describeMolecule(OCL.Molecule.fromSmiles('C[C@@H](C(=O)O)N'))
      const d = describeMolecule(OCL.Molecule.fromSmiles('C[C@H](C(=O)O)N'))
      expect(l.idcode).not.toBe(d.idcode)
    })

    it('writes the charge of an ion in its formula', () => {
      expect(describeMolecule(OCL.Molecule.fromSmiles('CC(=O)[O-]')).formula).toBe('C2H3O2^-')
      expect(describeMolecule(OCL.Molecule.fromSmiles('[NH4+]')).formula).toBe('H4N^+')
      expect(describeMolecule(OCL.Molecule.fromSmiles('[O-]S(=O)(=O)[O-]')).formula).toBe('O4S^2-')
    })

    it('writes a MOLfile that reads back as the same molecule', () => {
      const { molfile, idcode } = describeMolecule(OCL.Molecule.fromSmiles('CC(=O)[O-]'))
      expect(molfile).toContain('M  END')
      expect(describeMolecule(OCL.Molecule.fromMolfile(molfile)).idcode).toBe(idcode)
    })
  })

  describe('formulaParts', () => {
    it('puts the counts in subscript and the charge in superscript', () => {
      expect(formulaParts('O4S^2-')).toEqual([
        { kind: 'text', text: 'O' },
        { kind: 'sub', text: '4' },
        { kind: 'text', text: 'S' },
        { kind: 'sup', text: '2\u2212' },
      ])
    })

    it('cuts nothing from an empty formula', () => {
      expect(formulaParts('')).toEqual([])
    })
  })

  describe('moleculeLabel', () => {
    it('says the charge in words', () => {
      expect(moleculeLabel({ formula: 'C2H3O2^-', smiles: 'CC([O-])=O' })).toBe(
        'Molécule C2H3O2, charge \u2212, SMILES CC([O-])=O'
      )
      expect(moleculeLabel({ formula: 'C2H6O', smiles: 'CCO' })).toBe('Molécule C2H6O, SMILES CCO')
    })

    it('says when there is no molecule', () => {
      expect(moleculeLabel({ formula: '', smiles: '' })).toBe('Aucune molécule')
    })
  })
})
