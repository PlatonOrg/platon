import { Test } from '@nestjs/testing'
import { IRequest } from '@platon/core/server'
import { ActivityEntity } from '../activity/activity.entity'
import { ActivityMemberController } from './activity-member.controller'
import { ActivityMemberService } from './activity-member.service'
import { ActivityMemberView, CourseMemberRoles } from '@platon/feature/course/common'
import { CoursePermissionsService } from '../permissions/permissions.service'

describe('ActivityMemberController', () => {
  let controller: ActivityMemberController
  let memberService: jest.Mocked<Pick<ActivityMemberService, 'search' | 'findById'>>
  let coursePermissionsService: jest.Mocked<Pick<CoursePermissionsService, 'ensureActivityWritePermission'>>
  const req = { user: { id: 'teacher-1' } } as IRequest

  const withActivityMock = (activity: Partial<ActivityEntity> | null) =>
    jest.fn(async (_id: string, consumer: (a: ActivityEntity | null) => void | Promise<void>) => {
      await consumer(activity as ActivityEntity)
    })

  beforeEach(async () => {
    memberService = { search: jest.fn(), findById: jest.fn() }
    coursePermissionsService = { ensureActivityWritePermission: jest.fn() }

    const module = await Test.createTestingModule({
      providers: [
        ActivityMemberController,
        { provide: ActivityMemberService, useValue: memberService },
        { provide: CoursePermissionsService, useValue: coursePermissionsService },
      ],
    }).compile()

    controller = module.get(ActivityMemberController)
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  describe('search', () => {
    it('devrait retourner la liste des membres de la vue', async () => {
      const members = [
        {
          id: 'user-1',
          activityId: 'activity-1',
          username: 'student1',
          role: CourseMemberRoles.student,
        },
      ] as ActivityMemberView[]

      memberService.search.mockResolvedValue([members, 1])
      const result = await controller.search(req, 'activity-1')
      expect(memberService.search).toHaveBeenCalledWith('activity-1')
      expect(result.total).toBe(1)
      expect(result.resources).toHaveLength(1)
      expect(result.resources[0]).toMatchObject({
        id: 'user-1',
        activityId: 'activity-1',
        username: 'student1',
        role: CourseMemberRoles.student,
      })
    })

    it('devrait retourner une liste vide', async () => {
      memberService.search.mockResolvedValue([[], 0])
      const result = await controller.search(req, 'activity-1')
      expect(result.total).toBe(0)
      expect(result.resources).toEqual([])
    })
  })
})
