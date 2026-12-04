import { cleanTraceback } from './python-executor-worker'

describe('cleanTraceback', () => {
  it('removes the frames of the Pyodide runtime', () => {
    const traceback = [
      'Traceback (most recent call last):',
      '  File "/lib/python310.zip/_pyodide/_base.py", line 435, in eval_code',
      '    .run(globals, locals)',
      '  File "<exec>", line 2, in <module>',
      "NameError: name 'x' is not defined",
      '',
    ].join('\n')

    expect(cleanTraceback(traceback)).toBe(
      [
        'Traceback (most recent call last):',
        '  File "<exec>", line 2, in <module>',
        "NameError: name 'x' is not defined",
      ].join('\n')
    )
  })

  it('keeps only the error when no frame belongs to the executed code', () => {
    const traceback = [
      'Traceback (most recent call last):',
      '  File "/lib/python310.zip/_pyodide/_base.py", line 435, in eval_code',
      '    .run(globals, locals)',
      'SyntaxError: invalid syntax',
    ].join('\n')

    expect(cleanTraceback(traceback)).toBe('SyntaxError: invalid syntax')
  })
})
