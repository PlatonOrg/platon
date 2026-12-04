export interface EvaluationInput {
  grader: string
  answers: unknown[]
  data: unknown
}

export interface EvaluationFeedback {
  type: 'success' | 'info' | 'warning' | 'error'
  content: string
}

export interface EvaluationResult {
  grade: number
  feedbacks: EvaluationFeedback[]
}

/**
 * Body of the function that runs a grader. It has the same variables as a grader of the node sandbox
 * (`grade`, `feedback`), plus `answer`, `answers` and `data` because the names of the variables of
 * the exercise are unknown in the browser.
 */
export const GRADER_RUNNER = `
  let grade = -1
  let feedback = {}
  const answers = input.answers
  const answer = answers[0]
  const data = input.data
  eval(input.grader)
  const list = (Array.isArray(feedback) ? feedback : [feedback]).filter((item) => item && item.content)
  return {
    grade: Number.parseInt(grade),
    feedbacks: list.map((item) => ({ type: item.type || 'info', content: String(item.content) })),
  }
`

// The grader is written by a teacher but runs with the session of a student:
// it runs in a worker, without access to the page, and without the means to call the server.
const workerSource = `
for (const name of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'importScripts', 'indexedDB', 'caches']) {
  self[name] = undefined
}
const run = new Function('input', ${JSON.stringify(GRADER_RUNNER)})
onmessage = ({ data }) => {
  try {
    postMessage({ result: run(data) })
  } catch (error) {
    postMessage({ error: String(error) })
  }
}
`

export const evaluateInWorker = (input: EvaluationInput, timeout: number): Promise<EvaluationResult> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }))
    const worker = new Worker(url)
    URL.revokeObjectURL(url)

    const settle = (action: () => void) => {
      clearTimeout(timer)
      worker.terminate()
      action()
    }
    const timer = setTimeout(() => settle(() => reject(new Error('Durée maximale dépassée.'))), timeout)

    worker.onmessage = ({ data }) => settle(() => (data.error ? reject(new Error(data.error)) : resolve(data.result)))
    worker.onerror = (event) => settle(() => reject(new Error(event.message)))
    worker.postMessage(input)
  })
