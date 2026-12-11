// Tests the roles of the routes over HTTP, with the real RolesGuard and mocked collaborators: the
// access check of the course itself is covered by activity.controller.spec.ts.
const request = require('supertest')
import { INestApplication } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { Test } from '@nestjs/testing'
import { UserRoles } from '@platon/core/common'
import { RolesGuard } from '@platon/core/server'
import { CoursePermissionsService } from '../permissions/permissions.service'
import { ActivityController } from './activity.controller'
import { ActivityService } from './activity.service'

const COURSE_ID = '123e4567-e89b-42d3-a456-556642440001'
const ACTIVITY_ID = '123e4567-e89b-42d3-a456-556642440002'
const BASE = `/courses/${COURSE_ID}/activities`

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'

/** The routes that change a course or show what only its teachers see. */
const TEACHER_ROUTES: [Method, string, unknown?][] = [
  ['get', `${BASE}/colors`],
  ['post', BASE, {}],
  ['post', `${BASE}/batch`, { activities: [] }],
  ['patch', `${BASE}/change-order`, []],
  ['patch', `${BASE}/${ACTIVITY_ID}`, {}],
  ['get', `${BASE}/${ACTIVITY_ID}/reload-preview`],
  ['put', `${BASE}/${ACTIVITY_ID}`, {}],
  ['delete', `${BASE}/${ACTIVITY_ID}`],
  ['post', `${BASE}/${ACTIVITY_ID}/close`],
  ['post', `${BASE}/${ACTIVITY_ID}/reopen`],
  ['post', `${BASE}/${ACTIVITY_ID}/regenerate-code`],
  ['patch', `${BASE}/${ACTIVITY_ID}/restrictions`, []],
]

let app: INestApplication
let role: UserRoles
let activityService: Record<string, jest.Mock>
let permissionsService: Record<string, jest.Mock>

const http = () => request(app.getHttpServer())
const send = (method: Method, path: string, body?: unknown) => {
  const pending = http()[method](path)
  return body === undefined ? pending : pending.send(body as object)
}

beforeAll(async () => {
  const activity = { id: ACTIVITY_ID, courseId: COURSE_ID }
  activityService = {
    search: jest.fn().mockResolvedValue([[], 0]),
    findByCourseId: jest.fn().mockResolvedValue({ orElseThrow: () => activity }),
    getCourseColors: jest.fn().mockResolvedValue([]),
    fromInput: jest.fn().mockResolvedValue({}),
    create: jest.fn().mockResolvedValue(activity),
    createActivities: jest.fn().mockResolvedValue([]),
    updateActivitesOrder: jest.fn().mockResolvedValue(undefined),
    update: jest.fn().mockResolvedValue(activity),
    reloadPreview: jest.fn().mockResolvedValue({}),
    reload: jest.fn().mockResolvedValue(activity),
    delete: jest.fn().mockResolvedValue(undefined),
    close: jest.fn().mockResolvedValue(activity),
    reopen: jest.fn().mockResolvedValue(activity),
    regenerateCode: jest.fn().mockResolvedValue(activity),
    updateRestrictions: jest.fn().mockResolvedValue(activity),
  }
  permissionsService = {
    ensureCourseWritePermission: jest.fn().mockResolvedValue(undefined),
    ensureActivityWritePermission: jest.fn().mockResolvedValue(undefined),
    ensureActivityReadPermission: jest.fn().mockResolvedValue(undefined),
  }

  const moduleRef = await Test.createTestingModule({
    controllers: [ActivityController],
    providers: [
      { provide: APP_GUARD, useClass: RolesGuard },
      { provide: ActivityService, useValue: activityService },
      { provide: CoursePermissionsService, useValue: permissionsService },
    ],
  }).compile()

  app = moduleRef.createNestApplication()
  // Stands for the authentication guard: the person of the request has the platform role `role`.
  app.use((req: { user?: unknown }, _res: unknown, next: () => void) => {
    req.user = { id: 'user-1', role }
    next()
  })
  await app.init()
})

afterAll(async () => {
  await app.close()
})

afterEach(() => jest.clearAllMocks())

describe.each(TEACHER_ROUTES)('%s %s', (method, path, body) => {
  it.each([UserRoles.student, UserRoles.demo, UserRoles.candidate])(
    'should refuse a %s before any check or change',
    async (platformRole) => {
      role = platformRole

      await send(method, path, body).expect(403)

      Object.values(permissionsService).forEach((mock) => expect(mock).not.toHaveBeenCalled())
      Object.values(activityService).forEach((mock) => expect(mock).not.toHaveBeenCalled())
    }
  )

  it.each([UserRoles.teacher, UserRoles.admin])('should let a %s reach the route', async (platformRole) => {
    role = platformRole

    const res = await send(method, path, body)

    expect(res.status).toBeLessThan(300)
  })
})

describe('the routes a member reads', () => {
  it.each([
    ['get', BASE],
    ['get', `${BASE}/${ACTIVITY_ID}`],
  ] as [Method, string][])('%s %s should let a student reach the route', async (method, path) => {
    role = UserRoles.student

    const res = await send(method, path)

    expect(res.status).toBe(200)
  })
})
