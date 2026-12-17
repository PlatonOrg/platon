import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { CreateCourseActivityDTO, UpdateCourseActivityDTO } from './activity.dto'

const isValid = async (dto: object) => (await validate(dto)).length === 0

describe('UpdateCourseActivityDTO', () => {
  describe('code', () => {
    it('accepte un code de 6 caractères alphanumériques majuscules', async () => {
      const dto = plainToInstance(UpdateCourseActivityDTO, { code: 'AB12CD' })
      expect(await isValid(dto)).toBe(true)
    })

    it('accepte un DTO sans code (champ optionnel)', async () => {
      const dto = plainToInstance(UpdateCourseActivityDTO, {})
      expect(await isValid(dto)).toBe(true)
    })

    it('rejette un code en minuscules', async () => {
      const dto = plainToInstance(UpdateCourseActivityDTO, { code: 'ab12cd' })
      expect(await isValid(dto)).toBe(false)
    })

    it("rejette un code trop court (ex: '123456' évitable mais volontairement trop court ici)", async () => {
      const dto = plainToInstance(UpdateCourseActivityDTO, { code: 'AB12' })
      expect(await isValid(dto)).toBe(false)
    })

    it('rejette un code trop long', async () => {
      const dto = plainToInstance(UpdateCourseActivityDTO, { code: 'AB12CD34' })
      expect(await isValid(dto)).toBe(false)
    })

    it('rejette un code contenant des caractères spéciaux', async () => {
      const dto = plainToInstance(UpdateCourseActivityDTO, { code: 'AB-2CD' })
      expect(await isValid(dto)).toBe(false)
    })
  })

  describe('graded', () => {
    it('accepte une activité notée ou non', async () => {
      expect(await isValid(plainToInstance(UpdateCourseActivityDTO, { graded: true }))).toBe(true)
      expect(await isValid(plainToInstance(UpdateCourseActivityDTO, { graded: false }))).toBe(true)
    })

    it('rejette une valeur qui n’est pas un booléen', async () => {
      expect(await isValid(plainToInstance(UpdateCourseActivityDTO, { graded: 'oui' }))).toBe(false)
    })
  })

  describe('hidden', () => {
    it('accepte une activité cachée ou visible', async () => {
      expect(await isValid(plainToInstance(UpdateCourseActivityDTO, { hidden: true }))).toBe(true)
      expect(await isValid(plainToInstance(UpdateCourseActivityDTO, { hidden: false }))).toBe(true)
    })

    it('rejette une valeur qui n’est pas un booléen', async () => {
      expect(await isValid(plainToInstance(UpdateCourseActivityDTO, { hidden: 'oui' }))).toBe(false)
    })
  })
})

describe('CreateCourseActivityDTO', () => {
  const create = {
    sectionId: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
    resourceId: '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed',
    resourceVersion: 'latest',
  }

  it('accepte un défi', async () => {
    expect(await isValid(plainToInstance(CreateCourseActivityDTO, { ...create, isChallenge: true }))).toBe(true)
  })

  it('rejette isChallenge qui n’est pas un booléen', async () => {
    expect(await isValid(plainToInstance(CreateCourseActivityDTO, { ...create, isChallenge: 'oui' }))).toBe(false)
  })
})
