import { Test } from '@nestjs/testing'
import { ForbiddenResponse, NotFoundResponse } from '@platon/core/common'
import { IRequest } from '@platon/core/server'
import { Optional } from 'typescript-optional'
import { ActivityEntity } from '../activity/activity.entity'
import { ActivityService } from '../activity/activity.service'
import { CourseMemberService } from '../course-member/course-member.service'
import { ActivityMemberController } from './activity-member.controller'
import { ActivityMemberEntity } from './activity-member.entity'
import { ActivityMemberService } from './activity-member.service'
import { ActivityMemberView, CourseMemberRoles } from '@platon/feature/course/common'

describe('ActivityMemberController', () => {
  let controller: ActivityMemberController
  let activityService: jest.Mocked<Pick<ActivityService, 'withActivity'>>
  let memberService: jest.Mocked<Pick<ActivityMemberService, 'search' | 'findById'>>
  let courseMemberService: jest.Mocked<Pick<CourseMemberService, 'hasWritePermission'>>
  const req = { user: { id: 'teacher-1' } } as IRequest

  const withActivityMock = (activity: Partial<ActivityEntity> | null) =>
    jest.fn(async (_id: string, consumer: (a: ActivityEntity | null) => void | Promise<void>) => {
      await consumer(activity as ActivityEntity)
    })

  beforeEach(async () => {
    activityService = { withActivity: jest.fn() }
    memberService = { search: jest.fn(), findById: jest.fn() }
    courseMemberService = { hasWritePermission: jest.fn() }

    const module = await Test.createTestingModule({
      providers: [
        ActivityMemberController,
        { provide: ActivityService, useValue: activityService },
        { provide: ActivityMemberService, useValue: memberService },
        { provide: CourseMemberService, useValue: courseMemberService },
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
      const result = await controller.search('activity-1')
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
      const result = await controller.search('activity-1')
      expect(result.total).toBe(0)
      expect(result.resources).toEqual([])
    })
  })
})
