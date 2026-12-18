import { Test } from '@nestjs/testing'
import { ForbiddenResponse, NotFoundResponse, User } from '@platon/core/common'
import { IRequest, PubSubService } from '@platon/core/server'
import { ActivityService, CoursePermissionsService } from '@platon/feature/course/server'
import { LiveStudentEvent, LiveWatchEvent } from '@platon/feature/player/common'
import { SessionService } from '@platon/feature/result/server'
import { Observable, Subject, Subscription, filter, map } from 'rxjs'
import { Optional } from 'typescript-optional'
import { LIVE_HEARTBEAT, LIVE_WATCHER_EXPIRY, LiveMessage, PlayerLiveService, liveChannelOf } from './live.service'

const ACTIVITY_SESSION = '0b6c3c86-5b0f-4c8f-9a51-3b8f4d3f0a01'
const CHANNEL = liveChannelOf(ACTIVITY_SESSION)

/** Redis as one process sees it: a message reaches every listener of its channel at once. */
class FakePubSub {
  readonly published: Array<{ channel: string; message: LiveMessage }> = []
  private readonly bus = new Subject<{ channel: string; message: LiveMessage }>()

  publish(channel: string, message: LiveMessage): Promise<void> {
    this.published.push({ channel, message })
    this.bus.next({ channel, message })
    return Promise.resolve()
  }

  observe<T>(channel: string): Observable<T> {
    return this.bus.pipe(
      filter((item) => item.channel === channel),
      map((item) => item.message as T)
    )
  }

  kinds(): string[] {
    return this.published.map(({ message }) => message.kind)
  }
}

describe('PlayerLiveService', () => {
  let pubSub: FakePubSub
  let sessionService: jest.Mocked<Pick<SessionService, 'findOwnership' | 'findExerciseSessionByActivityId'>>
  let activityService: jest.Mocked<Pick<ActivityService, 'findHeader'>>
  let permissions: jest.Mocked<Pick<CoursePermissionsService, 'ensureActivityWritePermission'>>
  let service: PlayerLiveService
  const subscriptions: Subscription[] = []

  const student = { id: 'student' } as User
  const req = { user: { id: 'teacher' } } as IRequest
  const ownership = { id: ACTIVITY_SESSION, userId: 'student', activityId: 'activity', parentId: undefined }
  const activity = { id: 'activity', courseId: 'course', creatorId: 'creator', title: 'Boucles' }

  const collect = <T>(events: Observable<T>): T[] => {
    const received: T[] = []
    subscriptions.push(events.subscribe((event) => received.push(event)))
    return received
  }

  beforeEach(async () => {
    pubSub = new FakePubSub()
    sessionService = { findOwnership: jest.fn(), findExerciseSessionByActivityId: jest.fn() }
    activityService = { findHeader: jest.fn() }
    permissions = { ensureActivityWritePermission: jest.fn() }
    const moduleRef = await Test.createTestingModule({
      providers: [
        PlayerLiveService,
        { provide: PubSubService, useValue: pubSub },
        { provide: SessionService, useValue: sessionService },
        { provide: ActivityService, useValue: activityService },
        { provide: CoursePermissionsService, useValue: permissions },
      ],
    }).compile()
    service = moduleRef.get(PlayerLiveService)
  })

  afterEach(() => {
    subscriptions.splice(0).forEach((subscription) => subscription.unsubscribe())
    jest.useRealTimers()
  })

  describe('ensureOwner', () => {
    it('accepts the student who plays the activity session', async () => {
      sessionService.findOwnership.mockResolvedValue(Optional.of(ownership))
      await expect(service.ensureOwner(ACTIVITY_SESSION, student)).resolves.toBeUndefined()
    })

    it('refuses anyone else', async () => {
      sessionService.findOwnership.mockResolvedValue(Optional.of(ownership))
      await expect(service.ensureOwner(ACTIVITY_SESSION, { id: 'other' } as User)).rejects.toBeInstanceOf(
        ForbiddenResponse
      )
      await expect(service.ensureOwner(ACTIVITY_SESSION, undefined)).rejects.toBeInstanceOf(ForbiddenResponse)
    })

    it('does not find an exercise session, a preview session or a missing one', async () => {
      for (const found of [{ ...ownership, parentId: 'parent' }, { ...ownership, activityId: undefined }, null]) {
        sessionService.findOwnership.mockResolvedValue(Optional.ofNullable(found))
        await expect(service.ensureOwner(ACTIVITY_SESSION, student)).rejects.toBeInstanceOf(NotFoundResponse)
      }
    })
  })

  describe('info', () => {
    it('frames the session for who may change the activity', async () => {
      sessionService.findOwnership.mockResolvedValue(Optional.of(ownership))
      activityService.findHeader.mockResolvedValue(Optional.of(activity))

      await expect(service.info(ACTIVITY_SESSION, req)).resolves.toEqual({
        activitySessionId: ACTIVITY_SESSION,
        activityId: 'activity',
        courseId: 'course',
        userId: 'student',
        activityTitle: 'Boucles',
      })
      expect(permissions.ensureActivityWritePermission).toHaveBeenCalledWith(activity, req)
    })

    it('refuses who may not change the activity', async () => {
      sessionService.findOwnership.mockResolvedValue(Optional.of(ownership))
      activityService.findHeader.mockResolvedValue(Optional.of(activity))
      permissions.ensureActivityWritePermission.mockRejectedValue(new ForbiddenResponse('no'))

      await expect(service.info(ACTIVITY_SESSION, req)).rejects.toBeInstanceOf(ForbiddenResponse)
    })

    it('does not find a session without a student', async () => {
      sessionService.findOwnership.mockResolvedValue(Optional.of({ ...ownership, userId: undefined }))
      await expect(service.info(ACTIVITY_SESSION, req)).rejects.toBeInstanceOf(NotFoundResponse)
    })
  })

  it('does not find an exercise outside the activity session', async () => {
    sessionService.findExerciseSessionByActivityId.mockResolvedValue(null)
    await expect(service.exercise(ACTIVITY_SESSION, 'exercise')).rejects.toBeInstanceOf(NotFoundResponse)
    expect(sessionService.findExerciseSessionByActivityId).toHaveBeenCalledWith(
      ACTIVITY_SESSION,
      'exercise',
      expect.anything()
    )
  })

  describe('studentEvents', () => {
    it('says at once that nobody watches, and asks the open watches to say so', () => {
      const events = collect<LiveStudentEvent>(service.studentEvents(ACTIVITY_SESSION))

      expect(events).toEqual([{ watched: false }])
      expect(pubSub.published).toEqual([{ channel: CHANNEL, message: { kind: 'joined' } }])
    })

    it('says watched again for each new watch, not for a heartbeat', async () => {
      const events = collect<LiveStudentEvent>(service.studentEvents(ACTIVITY_SESSION))

      await pubSub.publish(CHANNEL, { kind: 'watching', watcher: 'a' })
      await pubSub.publish(CHANNEL, { kind: 'watching', watcher: 'a' })
      await pubSub.publish(CHANNEL, { kind: 'watching', watcher: 'b' })

      expect(events).toEqual([{ watched: false }, { watched: true }, { watched: true }])
    })

    it('says unwatched once the last watch closes', async () => {
      const events = collect<LiveStudentEvent>(service.studentEvents(ACTIVITY_SESSION))

      await pubSub.publish(CHANNEL, { kind: 'watching', watcher: 'a' })
      await pubSub.publish(CHANNEL, { kind: 'watching', watcher: 'b' })
      await pubSub.publish(CHANNEL, { kind: 'unwatched', watcher: 'a' })
      expect(events.at(-1)).toEqual({ watched: true })

      await pubSub.publish(CHANNEL, { kind: 'unwatched', watcher: 'b' })
      expect(events.at(-1)).toEqual({ watched: false })
    })

    it('forgets a watch that stopped speaking', async () => {
      jest.useFakeTimers()
      const events = collect<LiveStudentEvent>(service.studentEvents(ACTIVITY_SESSION))
      await pubSub.publish(CHANNEL, { kind: 'watching', watcher: 'a' })

      jest.advanceTimersByTime(LIVE_WATCHER_EXPIRY + LIVE_HEARTBEAT)

      expect(events.at(-1)).toEqual({ watched: false })
    })

    it('tells the watches that the player left when it closes', () => {
      subscriptions.push(service.studentEvents(ACTIVITY_SESSION).subscribe())
      subscriptions.splice(0).forEach((subscription) => subscription.unsubscribe())

      expect(pubSub.kinds()).toEqual(['joined', 'left'])
    })
  })

  describe('watchEvents', () => {
    it('announces itself when it opens, when the player joins and at each heartbeat', async () => {
      jest.useFakeTimers()
      collect(service.watchEvents(ACTIVITY_SESSION))
      expect(pubSub.kinds()).toEqual(['watching'])

      await pubSub.publish(CHANNEL, { kind: 'joined' })
      expect(pubSub.kinds()).toEqual(['watching', 'joined', 'watching'])

      jest.advanceTimersByTime(LIVE_HEARTBEAT)
      expect(pubSub.kinds()).toEqual(['watching', 'joined', 'watching', 'watching'])
    })

    it('forwards the snapshots and the departure of the player', async () => {
      const events = collect<LiveWatchEvent>(service.watchEvents(ACTIVITY_SESSION))
      const snapshot = { exercises: [{ sessionId: 'exercise', revision: 'r1', answers: { c1: { value: 42 } } }] }

      await service.publishSnapshot(ACTIVITY_SESSION, snapshot)
      await pubSub.publish(CHANNEL, { kind: 'left' })

      expect(events).toEqual([{ kind: 'snapshot', snapshot, at: expect.any(Date) }, { kind: 'left' }])
    })

    it('says it is gone when it closes, with the same identity it announced', () => {
      subscriptions.push(service.watchEvents(ACTIVITY_SESSION).subscribe())
      subscriptions.splice(0).forEach((subscription) => subscription.unsubscribe())

      const [opened, closed] = pubSub.published.map(({ message }) => message)
      expect(opened).toEqual({ kind: 'watching', watcher: expect.any(String) })
      expect(closed).toEqual({ kind: 'unwatched', watcher: (opened as { watcher: string }).watcher })
    })
  })
})
