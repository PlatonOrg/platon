import { Injectable } from '@angular/core'

/**
 * The exercises this page has just created from a template, kept in memory until their builder
 * opens. Only such a builder deletes its exercise when it is left before any save: an exercise opened
 * by its address, after a reload or from history, is never deleted on leaving.
 */
@Injectable({ providedIn: 'root' })
export class NewExerciseService {
  private readonly created = new Set<string>()

  /** Records that the exercise `id` was just created and its builder is about to open. */
  markCreated(id: string): void {
    this.created.add(id)
  }

  /** Whether the exercise `id` was just created; the mark is used once, by the builder it opens. */
  takeCreated(id: string): boolean {
    return this.created.delete(id)
  }
}
