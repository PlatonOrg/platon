/** Number of characters of output sent to the page for one execution. */
export const MAX_OUTPUT_LENGTH = 100_000

export type PythonWorkerMessage =
  | { type: 'ready' }
  | { type: 'output'; stream: 'stdout' | 'stderr'; text: string }
  | { type: 'truncated' }
  | { type: 'done'; error?: string }

/**
 * Removes the frames of the Pyodide runtime from a Python traceback:
 * only the frames of the executed code are useful to a student.
 */
export const cleanTraceback = (traceback: string): string => {
  const lines = traceback.trimEnd().split('\n')
  const firstUserFrame = lines.findIndex((line) => line.startsWith('  File "<exec>"'))
  if (firstUserFrame === -1) return lines[lines.length - 1]
  return ['Traceback (most recent call last):', ...lines.slice(firstUserFrame)].join('\n')
}

// Runs in a worker so that the page stays usable and an infinite loop can be stopped by terminating it.
const workerSource = (indexURL: string) => `
importScripts(${JSON.stringify(indexURL + 'pyodide.js')})

let stdin = []
let sent = 0
const END = String.fromCharCode(1)
const write = (stream) => (line) => {
  if (sent > ${MAX_OUTPUT_LENGTH}) return
  if (line.endsWith(END)) {
    line = line.slice(0, -1)
    if (!line) return
  }
  const text = line + '\\n'
  sent += text.length
  postMessage({ type: 'output', stream, text })
  if (sent > ${MAX_OUTPUT_LENGTH}) postMessage({ type: 'truncated' })
}

const pyodide = loadPyodide({
  indexURL: ${JSON.stringify(indexURL)},
  stdin: () => (stdin.length ? stdin.shift() : null),
  stdout: write('stdout'),
  stderr: write('stderr'),
})

pyodide
  .then(() => postMessage({ type: 'ready' }))
  .catch((error) => postMessage({ type: 'done', error: String(error) }))

// Pyodide only delivers complete lines: ending them with a marker delivers a last line without line break.
const flush = (python) => {
  try {
    python.runPython('import sys; print(chr(1)); print(chr(1), file=sys.stderr)')
  } catch {}
}

onmessage = async ({ data }) => {
  const python = await pyodide
  stdin = data.stdin ? data.stdin.split('\\n') : []
  sent = 0
  const globals = python.toPy({ __name__: '__main__' })
  try {
    python.runPython(data.code, { globals })
    flush(python)
    postMessage({ type: 'done' })
  } catch (error) {
    flush(python)
    postMessage({ type: 'done', error: error.message })
  } finally {
    globals.destroy()
  }
}
`

export const createPythonWorker = (indexURL: string): Worker => {
  const url = URL.createObjectURL(new Blob([workerSource(indexURL)], { type: 'text/javascript' }))
  try {
    return new Worker(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}
