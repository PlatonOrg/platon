/**
 * The successive drawings of the learner, to undo and redo without limit: the editor of OpenChemLib only
 * undoes its last action. Each entry is a MOLfile, with the coordinates of the drawing, or `''` for an empty
 * drawing.
 */
export class MoleculeHistory {
  private entries: string[]
  private index = 0
  private origin: string

  /** @param limit the most entries kept, the oldest going first: `restart` still returns to the starting molecule. */
  constructor(start = '', private readonly limit = 200) {
    this.origin = start
    this.entries = [start]
  }

  get current(): string {
    return this.entries[this.index]
  }

  get canUndo(): boolean {
    return this.index > 0
  }

  get canRedo(): boolean {
    return this.index < this.entries.length - 1
  }

  /** Whether the drawing differs from the starting molecule: restarting would change it. */
  get canRestart(): boolean {
    return this.current !== this.origin
  }

  /** Starts over from a molecule given by the exercise, which becomes the starting molecule. */
  reset(start: string): void {
    this.origin = start
    this.entries = [start]
    this.index = 0
  }

  /** Records a new drawing: the drawings undone before it can no longer be redone. */
  record(entry: string): void {
    if (entry === this.current) return
    this.entries.splice(this.index + 1)
    this.entries.push(entry)
    this.index++
    if (this.entries.length > this.limit) {
      this.entries.shift()
      this.index--
    }
  }

  /** The drawing before the current one, now current, or `undefined` at the start of the history. */
  undo(): string | undefined {
    return this.canUndo ? this.entries[--this.index] : undefined
  }

  /** The drawing undone last, now current again, or `undefined` when nothing was undone. */
  redo(): string | undefined {
    return this.canRedo ? this.entries[++this.index] : undefined
  }

  /** Records the starting molecule as a new drawing, which can itself be undone. */
  restart(): string {
    this.record(this.origin)
    return this.origin
  }
}
