import * as OCL from 'openchemlib'
import { isMolfile, loadOpenChemLibResources, parseMolecule, type OpenChemLib } from './openchemlib'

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

describe('OpenChemLib helpers', () => {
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

  describe('loadOpenChemLibResources', () => {
    it('fetches the data files from the assets of the app once, and again after a failure', async () => {
      const registerFromUrl = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
      const ocl = { Resources: { registerFromUrl } } as unknown as OpenChemLib

      await expect(loadOpenChemLibResources(ocl)).rejects.toThrow('offline')
      await loadOpenChemLibResources(ocl)
      await loadOpenChemLibResources(ocl)

      expect(registerFromUrl).toHaveBeenCalledTimes(2)
      expect(registerFromUrl).toHaveBeenLastCalledWith('/assets/vendors/openchemlib/resources.json')
    })
  })
})
