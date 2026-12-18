import { NewExerciseService } from './new-exercise.service'

describe('NewExerciseService', () => {
  it('tells the builder once that its exercise was just created', () => {
    const service = new NewExerciseService()
    service.markCreated('exercise-id')

    expect(service.takeCreated('exercise-id')).toBe(true)
    expect(service.takeCreated('exercise-id')).toBe(false)
  })

  it('knows nothing of an exercise it did not see created', () => {
    const service = new NewExerciseService()
    service.markCreated('exercise-id')

    expect(service.takeCreated('other-id')).toBe(false)
  })
})
