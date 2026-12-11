// Tests the roles of the route over HTTP, with the real RolesGuard and mocked collaborators: the
// access check of the activity itself is covered by activity-member.controller.spec.ts.
const request = require('supertest')
import { INestApplication } from '@nestjs/common'
import { APP_GUARD } from '@nestjs/core'
import { Test } from '@nestjs/testing'
import { UserRoles } from '@platon/core/common'
import { RolesGuard } from '@platon/core/server'
import { CoursePermissionsService } from '../permissions/permissions.service'
import { ActivityMemberController } from './activity-member.controller'
import { ActivityMemberService } from './activity-member.service'

const ACTIVITY_ID = '123e4567-e89b-42d3-a456-556642440002'

let app: INestApplication
let role: UserRoles
const memberService = { search: jest.fn().mockResolvedValue([[], 0]) }
const permissionsService = { ensureActivityWritePermission: jest.fn().mockResolvedValue(undefined) }

const http = () => request(app.getHttpServer())

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    controllers: [ActivityMemberController],
    providers: [
      { provide: APP_GUARD, useClass: RolesGuard },
      { provide: ActivityMemberService, useValue: memberService },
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

describe('GET /activities/:activityId/members', () => {
  it('should refuse a student before any check or read', async () => {
    role = UserRoles.student

    await http().get(`/activities/${ACTIVITY_ID}/members`).expect(403)

    expect(permissionsService.ensureActivityWritePermission).not.toHaveBeenCalled()
    expect(memberService.search).not.toHaveBeenCalled()
  })

  it('should let a teacher reach the check of the activity', async () => {
    role = UserRoles.teacher

    await http().get(`/activities/${ACTIVITY_ID}/members`).expect(200)

    expect(permissionsService.ensureActivityWritePermission).toHaveBeenCalledWith(ACTIVITY_ID, expect.anything())
  })
})
