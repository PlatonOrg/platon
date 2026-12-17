import { MoleculeHistory } from './molecule-editor.history'

describe('MoleculeHistory', () => {
  it('undoes every drawing back to the starting molecule, then redoes them', () => {
    const history = new MoleculeHistory('start')
    history.record('a')
    history.record('b')
    history.record('c')

    expect([history.undo(), history.undo(), history.undo(), history.undo()]).toEqual(['b', 'a', 'start', undefined])
    expect(history.canUndo).toBe(false)
    expect([history.redo(), history.redo(), history.redo(), history.redo()]).toEqual(['a', 'b', 'c', undefined])
    expect(history.canRedo).toBe(false)
  })

  it('forgets the undone drawings once the learner draws again', () => {
    const history = new MoleculeHistory()
    history.record('a')
    history.record('b')
    history.undo()
    history.record('c')

    expect(history.canRedo).toBe(false)
    expect([history.undo(), history.undo()]).toEqual(['a', ''])
  })

  it('ignores a drawing equal to the current one', () => {
    const history = new MoleculeHistory()
    history.record('a')
    history.record('a')

    expect([history.undo(), history.undo()]).toEqual(['', undefined])
  })

  it('restarts from the starting molecule, as a step that can be undone', () => {
    const history = new MoleculeHistory('start')
    history.record('a')
    expect(history.canRestart).toBe(true)

    expect(history.restart()).toBe('start')
    expect(history.current).toBe('start')
    expect(history.canRestart).toBe(false)
    expect(history.undo()).toBe('a')
  })

  it('takes a new starting molecule from the exercise', () => {
    const history = new MoleculeHistory('start')
    history.record('a')
    history.reset('given')

    expect(history.current).toBe('given')
    expect(history.canUndo).toBe(false)
    expect(history.canRedo).toBe(false)
    history.record('b')
    expect(history.restart()).toBe('given')
  })

  it('undoes every drawing back to the start, however many there are', () => {
    const history = new MoleculeHistory('start')
    for (let i = 1; i <= 1000; i++) history.record(`drawing ${i}`)

    for (let i = 999; i >= 1; i--) expect(history.undo()).toBe(`drawing ${i}`)
    expect(history.undo()).toBe('start')
    expect(history.canUndo).toBe(false)
  })
})
