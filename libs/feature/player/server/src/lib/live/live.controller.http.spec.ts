const request = require('supertest')
import { CanActivate, ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { Test } from '@nestjs/testing'
import { ForbiddenResponse, NotFoundResponse } from '@platon/core/common'
import { LiveStudentEvent, LiveWatchEvent } from '@platon/feature/player/common'
import { of } from 'rxjs'
import { PlayerLiveController } from './live.controller'
import { PlayerLiveService } from './live.service'

const ACTIVITY_SESSION = '123e4567-e89b-42d3-a456-556642440001'
const EXERCISE_SESSION = '123e4567-e89b-42d3-a456-556642440002'
const STUDENT = { id: 'student' }

/** Signs every request in as the student, as the global guards would. */
class SignedIn implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    context.switchToHttp().getRequest().user = STUDENT
    return true
  }
}

describe('PlayerLiveController over HTTP', () => {
  let app: INestApplication
  let service: jest.Mocked<
    Pick<PlayerLiveService, 'ensureOwner' | 'info' | 'exercise' | 'publishSnapshot' | 'studentEvents' | 'watchEvents'>
  >

  const http = () => request(app.getHttpServer())
  const snapshot = { exercises: [{ sessionId: EXERCISE_SESSION, revision: 'r1', answers: { c1: { value: 1 } } }] }

  beforeAll(async () => {
    service = {
      ensureOwner: jest.fn(),
      info: jest.fn(),
      exercise: jest.fn(),
      publishSnapshot: jest.fn(),
      studentEvents: jest.fn((_: string) => of<LiveStudentEvent>()),
      watchEvents: jest.fn((_: string) => of<LiveWatchEvent>()),
    }
    const moduleRef = await Test.createTestingModule({
      controllers: [PlayerLiveController],
      providers: [
        { provide: PlayerLiveService, useValue: service },
        { provide: APP_GUARD, useClass: SignedIn },
      ],
    }).compile()
    app = moduleRef.createNestApplication()
    app.useGlobalPipes(new ValidationPipe({ transform: true, forbidUnknownValues: false }))
    await app.init()
  })

  afterAll(() => app.close())

  beforeEach(() => {
    jest.clearAllMocks()
    service.ensureOwner.mockResolvedValue(undefined)
    service.info.mockResolvedValue({
      activitySessionId: ACTIVITY_SESSION,
      activityId: 'activity',
      courseId: 'course',
      userId: 'student',
      activityTitle: 'Boucles',
    })
  })

  describe('the student side', () => {
    it('publishes the snapshot of the student who plays the session', async () => {
      await http().post(`/player/live/${ACTIVITY_SESSION}/snapshot`).send(snapshot).expect(204)

      expect(service.ensureOwner).toHaveBeenCalledWith(ACTIVITY_SESSION, STUDENT)
      expect(service.publishSnapshot).toHaveBeenCalledWith(ACTIVITY_SESSION, snapshot)
    })

    it('publishes nothing for a session of someone else', async () => {
      service.ensureOwner.mockRejectedValue(new ForbiddenResponse('no'))

      await http().post(`/player/live/${ACTIVITY_SESSION}/snapshot`).send(snapshot).expect(403)

      expect(service.publishSnapshot).not.toHaveBeenCalled()
    })

    it('refuses a snapshot of the wrong shape before anything is checked', async () => {
      const wrong = { exercises: [{ sessionId: 'not-a-uuid', revision: 'r1', answers: {} }] }

      await http().post(`/player/live/${ACTIVITY_SESSION}/snapshot`).send(wrong).expect(400)

      expect(service.publishSnapshot).not.toHaveBeenCalled()
    })

    it('opens no stream for a session of someone else', async () => {
      service.ensureOwner.mockRejectedValue(new ForbiddenResponse('no'))

      await http().get(`/player/live/${ACTIVITY_SESSION}/student/stream`).expect(403)

      expect(service.studentEvents).not.toHaveBeenCalled()
    })
  })

  describe('the watcher side', () => {
    it('opens no watch for who may not change the activity', async () => {
      service.info.mockRejectedValue(new ForbiddenResponse('no'))

      await http().get(`/player/live/${ACTIVITY_SESSION}/watch/stream`).expect(403)

      expect(service.watchEvents).not.toHaveBeenCalled()
    })

    it('gives no exercise to who may not change the activity', async () => {
      service.info.mockRejectedValue(new ForbiddenResponse('no'))

      await http().get(`/player/live/${ACTIVITY_SESSION}/exercises/${EXERCISE_SESSION}`).expect(403)

      expect(service.exercise).not.toHaveBeenCalled()
    })

    it('gives the exercise to who may change the activity', async () => {
      service.exercise.mockResolvedValue({ sessionId: EXERCISE_SESSION } as never)

      const res = await http().get(`/player/live/${ACTIVITY_SESSION}/exercises/${EXERCISE_SESSION}`).expect(200)

      expect(service.info).toHaveBeenCalledWith(ACTIVITY_SESSION, expect.objectContaining({ user: STUDENT }))
      expect(res.body.resource).toEqual({ sessionId: EXERCISE_SESSION })
    })

    it('says when the session does not exist', async () => {
      service.info.mockRejectedValue(new NotFoundResponse('no'))

      await http().get(`/player/live/${ACTIVITY_SESSION}`).expect(404)
    })
  })
})
