/**
 * Live view of an activity: a teacher of the course follows, as it is typed, what a student's player
 * shows. The student's player sends what is on screen only while someone watches, and is told only
 * that someone watches, never who.
 */

/** An exercise on the student's screen, with the answers being typed in its form. */
export interface LiveExercise {
  /** The exercise session. */
  sessionId: string
  /**
   * Changes when the form itself changes (an evaluation, a new draw), so that the watcher loads the
   * exercise again rather than only its answers.
   */
  revision: string
  /** The state of each component of the form, by its `cid`. */
  answers: Record<string, unknown>
}

/** What the student's player shows: no exercise on the introduction or the results. */
export interface LiveSnapshot {
  exercises: LiveExercise[]
}

/** The most exercises a player shows at once that a snapshot carries. */
export const LIVE_SNAPSHOT_MAX_EXERCISES = 100

/**
 * An event of the stream the student's player listens to: when someone starts or stops watching, and
 * again each time a new watch opens, to which the player sends what it shows.
 */
export interface LiveStudentEvent {
  /** Whether at least one person watches the activity session. */
  watched: boolean
}

/** An event of the stream a watcher listens to. */
export type LiveWatchEvent =
  | { kind: 'snapshot'; snapshot: LiveSnapshot; at: Date }
  /** The student's player closed: the activity is no longer on their screen. */
  | { kind: 'left' }

/** What a watcher needs to frame the live view of an activity session. */
export interface LiveSessionInfo {
  activitySessionId: string
  activityId: string
  courseId: string
  userId: string
  activityTitle: string
}

/**
 * A short fingerprint of a text (FNV-1a, 32 bits, in base 36), for the `revision` of an exercise:
 * cheap to compute at each change, and short to send.
 */
export const liveRevisionOf = (text: string): string => {
  let hash = 0x811c9dc5
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(36)
}
