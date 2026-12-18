import { Injectable, Logger } from '@nestjs/common'
import { ForbiddenResponse, NotFoundResponse, User } from '@platon/core/common'
import { IRequest, PubSubService } from '@platon/core/server'
import { ActivityService, CoursePermissionsService } from '@platon/feature/course/server'
import {
  ExercisePlayer,
  LiveSessionInfo,
  LiveSnapshot,
  LiveStudentEvent,
  LiveWatchEvent,
  withExercisePlayer,
} from '@platon/feature/player/common'
import { SessionService } from '@platon/feature/result/server'
import { randomUUID } from 'crypto'
import { Observable } from 'rxjs'

/** How often an open watch says it is still there. */
export const LIVE_HEARTBEAT = 15_000

/** A watch silent this long is gone: the instance that held it stopped without saying so. */
export const LIVE_WATCHER_EXPIRY = 45_000

/** The messages of the channel of an activity session, between the instances of the API. */
export type LiveMessage =
  /** A watch is open, sent when it opens, at each heartbeat and when the student's player joins. */
  | { kind: 'watching'; watcher: string }
  | { kind: 'unwatched'; watcher: string }
  /** The student's player opened its stream: the open watches answer at once. */
  | { kind: 'joined' }
  | { kind: 'left' }
  | { kind: 'snapshot'; snapshot: LiveSnapshot; at: string }

/** The Redis channel of the live view of an activity session. */
export const liveChannelOf = (activitySessionId: string): string => `player-live:${activitySessionId}`

/**
 * The live view of an activity session: the student's player sends what it shows while someone
 * watches, and the watchers receive it. Nothing is stored: the messages only cross the instances of
 * the API through Redis. The student learns that someone watches, never who.
 */
@Injectable()
export class PlayerLiveService {
  private readonly logger = new Logger(PlayerLiveService.name)

  constructor(
    private readonly pubSubService: PubSubService,
    private readonly sessionService: SessionService,
    private readonly activityService: ActivityService,
    private readonly coursePermissionsService: CoursePermissionsService
  ) {}

  /** Refuses anyone but the student who plays the activity session. */
  async ensureOwner(activitySessionId: string, user?: User): Promise<void> {
    const session = (await this.sessionService.findOwnership(activitySessionId)).orUndefined()
    if (!session || session.parentId || !session.activityId) {
      throw new NotFoundResponse('Activity session not found')
    }
    if (!user || session.userId !== user.id) {
      throw new ForbiddenResponse('This activity session belongs to someone else')
    }
  }

  /** The activity session as a watcher sees it, refused to anyone who may not change the activity. */
  async info(activitySessionId: string, req: IRequest): Promise<LiveSessionInfo> {
    const session = (await this.sessionService.findOwnership(activitySessionId)).orUndefined()
    if (!session || session.parentId || !session.activityId || !session.userId) {
      throw new NotFoundResponse('Activity session not found')
    }
    const activity = (await this.activityService.findHeader(session.activityId)).orElseThrow(
      () => new NotFoundResponse('Activity not found')
    )
    await this.coursePermissionsService.ensureActivityWritePermission(activity, req)
    return {
      activitySessionId,
      activityId: activity.id,
      courseId: activity.courseId,
      userId: session.userId,
      activityTitle: activity.title,
    }
  }

  /** An exercise of the activity session as the student's player shows it, before the answers being typed. */
  async exercise(activitySessionId: string, exerciseSessionId: string): Promise<ExercisePlayer> {
    const session = await this.sessionService.findExerciseSessionByActivityId(activitySessionId, exerciseSessionId, {
      parent: true,
      activity: true,
      correction: true,
    })
    if (!session) {
      throw new NotFoundResponse('Exercise session not found in this activity session')
    }
    return withExercisePlayer(session)
  }

  async publishSnapshot(activitySessionId: string, snapshot: LiveSnapshot): Promise<void> {
    const message: LiveMessage = { kind: 'snapshot', snapshot, at: new Date().toISOString() }
    await this.pubSubService.publish(liveChannelOf(activitySessionId), message)
  }

  /**
   * For the student's player: whether someone watches, at once, then at each change, and again each
   * time a new watch opens, so that the player sends it what it shows. Opening it asks the open
   * watches to say so at once; closing it tells them the player left.
   */
  studentEvents(activitySessionId: string): Observable<LiveStudentEvent> {
    const channel = liveChannelOf(activitySessionId)
    return new Observable<LiveStudentEvent>((subscriber) => {
      /** Each open watch with when it last spoke. */
      const watchers = new Map<string, number>()
      let watched: boolean | undefined
      const emit = (always = false) => {
        const now = watchers.size > 0
        if (now === watched && !always) return
        watched = now
        subscriber.next({ watched })
      }
      const messages = this.pubSubService.observe<LiveMessage>(channel).subscribe((message) => {
        if (message.kind === 'watching') {
          const opened = !watchers.has(message.watcher)
          watchers.set(message.watcher, Date.now())
          emit(opened)
        } else if (message.kind === 'unwatched') {
          watchers.delete(message.watcher)
          emit()
        }
      })
      const expiry = setInterval(() => {
        const limit = Date.now() - LIVE_WATCHER_EXPIRY
        for (const [watcher, seen] of watchers) {
          if (seen < limit) watchers.delete(watcher)
        }
        emit()
      }, LIVE_HEARTBEAT)
      emit()
      this.publish(channel, { kind: 'joined' })
      return () => {
        clearInterval(expiry)
        messages.unsubscribe()
        this.publish(channel, { kind: 'left' })
      }
    })
  }

  /**
   * For a watcher: what the student's player shows, each time it changes, and when it leaves. The
   * watch announces itself when it opens, at each heartbeat and when the player joins.
   */
  watchEvents(activitySessionId: string): Observable<LiveWatchEvent> {
    const channel = liveChannelOf(activitySessionId)
    return new Observable<LiveWatchEvent>((subscriber) => {
      const watcher = randomUUID()
      const announce = () => this.publish(channel, { kind: 'watching', watcher })
      const messages = this.pubSubService.observe<LiveMessage>(channel).subscribe((message) => {
        if (message.kind === 'joined') announce()
        else if (message.kind === 'left') subscriber.next({ kind: 'left' })
        else if (message.kind === 'snapshot') {
          subscriber.next({ kind: 'snapshot', snapshot: message.snapshot, at: new Date(message.at) })
        }
      })
      const heartbeat = setInterval(announce, LIVE_HEARTBEAT)
      announce()
      return () => {
        clearInterval(heartbeat)
        messages.unsubscribe()
        this.publish(channel, { kind: 'unwatched', watcher })
      }
    })
  }

  /** Publishes without waiting: a lost message is made up by the next heartbeat or snapshot. */
  private publish(channel: string, message: LiveMessage): void {
    this.pubSubService.publish(channel, message).catch((error: Error) => this.logger.error(error.message))
  }
}
