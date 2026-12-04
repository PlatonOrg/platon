import { EvaluationInput, EvaluationResult, GRADER_RUNNER } from './in-browser-evaluator-worker'

const run = new Function('input', GRADER_RUNNER) as (input: EvaluationInput) => EvaluationResult

describe('GRADER_RUNNER', () => {
  it('gives the answers and the data to the grader', () => {
    const result = run({
      grader: 'grade = answer.value === data.expected && answers.length === 2 ? 100 : 0',
      answers: [{ value: 'a' }, { value: 'b' }],
      data: { expected: 'a' },
    })
    expect(result.grade).toBe(100)
    expect(result.feedbacks).toEqual([])
  })

  it('accepts feedback properties as in the node sandbox', () => {
    const result = run({
      grader: 'grade = 0; feedback.type = "error"; feedback.content = "Non"',
      answers: [],
      data: null,
    })
    expect(result).toEqual({ grade: 0, feedbacks: [{ type: 'error', content: 'Non' }] })
  })

  it('accepts a list of feedbacks', () => {
    const result = run({
      grader: 'grade = 50; feedback = [{ type: "success", content: "A" }, { content: "B" }]',
      answers: [],
      data: null,
    })
    expect(result.feedbacks).toEqual([
      { type: 'success', content: 'A' },
      { type: 'info', content: 'B' },
    ])
  })

  it('lets the errors of the grader through', () => {
    expect(() => run({ grader: 'answer.value', answers: [], data: null })).toThrow(TypeError)
  })
})
