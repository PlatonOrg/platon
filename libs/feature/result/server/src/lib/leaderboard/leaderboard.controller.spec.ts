import { Test } from '@nestjs/testing'
import { ForbiddenResponse, NotFoundResponse, UserRoles } from '@platon/core/common'
import { IRequest } from '@platon/core/server'
import { CoursePermissionsService } from '@platon/feature/course/server'
import { ActivityLeaderboardEntry, CourseLeaderboardEntry } from '@platon/feature/result/common'
import { LeaderboardController } from './leaderboard.controller'
import { LeaderboardService } from './leaderboard.service'

describe('LeaderboardController', () => {
  let controller: LeaderboardController
  let service: jest.Mocked<Pick<LeaderboardService, 'ofCourse' | 'ofActivity'>>
  let permissionsService: jest.Mocked<
    Pick<CoursePermissionsService, 'ensureCourseReadPermission' | 'ensureActivityReadPermission'>
  >
  const req = { user: { id: 'student-1', role: UserRoles.student } } as IRequest

  beforeEach(async () => {
    service = { ofCourse: jest.fn(), ofActivity: jest.fn() }
    permissionsService = {
      ensureCourseReadPermission: jest.fn().mockResolvedValue(undefined),
      ensureActivityReadPermission: jest.fn().mockResolvedValue(undefined),
    }

    const module = await Test.createTestingModule({
      providers: [
        LeaderboardController,
        { provide: LeaderboardService, useValue: service },
        { provide: CoursePermissionsService, useValue: permissionsService },
      ],
    }).compile()

    controller = module.get(LeaderboardController)
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  describe('ofCourse', () => {
    it('should refuse who may not read the course, before reading the ranking', async () => {
      permissionsService.ensureCourseReadPermission.mockRejectedValue(
        new ForbiddenResponse('You are not a member of this course')
      )

      await expect(controller.ofCourse(req, 'course-1')).rejects.toMatchObject({
        message: 'You are not a member of this course',
      })
      expect(service.ofCourse).not.toHaveBeenCalled()
    })

    it('should return the ranking to who may read the course', async () => {
      service.ofCourse.mockResolvedValue([{ rank: 1, points: 10 } as unknown as CourseLeaderboardEntry])

      const result = await controller.ofCourse(req, 'course-1', 50)

      expect(permissionsService.ensureCourseReadPermission).toHaveBeenCalledWith('course-1', req)
      expect(service.ofCourse).toHaveBeenCalledWith('course-1', 50)
      expect(result.total).toBe(1)
    })
  })

  describe('ofActivity', () => {
    it('should refuse who may not read the activity, before reading the ranking', async () => {
      permissionsService.ensureActivityReadPermission.mockRejectedValue(
        new ForbiddenResponse('You are not a member of this activity')
      )

      await expect(controller.ofActivity(req, 'activity-1')).rejects.toMatchObject({
        message: 'You are not a member of this activity',
      })
      expect(service.ofActivity).not.toHaveBeenCalled()
    })

    it('should hide a hidden activity from who may not change it', async () => {
      permissionsService.ensureActivityReadPermission.mockRejectedValue(new NotFoundResponse('Activity not found.'))

      await expect(controller.ofActivity(req, 'activity-1')).rejects.toBeInstanceOf(NotFoundResponse)
      expect(service.ofActivity).not.toHaveBeenCalled()
    })

    it('should not let a teacher of the platform in on its role alone', async () => {
      permissionsService.ensureActivityReadPermission.mockRejectedValue(
        new ForbiddenResponse('You are not a member of this activity')
      )
      const teacherReq = { user: { id: 'teacher-1', role: UserRoles.teacher } } as IRequest

      await expect(controller.ofActivity(teacherReq, 'activity-1')).rejects.toBeInstanceOf(ForbiddenResponse)
      expect(service.ofActivity).not.toHaveBeenCalled()
    })

    it('should return the ranking to who may read the activity', async () => {
      service.ofActivity.mockResolvedValue([{ rank: 1 } as unknown as ActivityLeaderboardEntry])

      const result = await controller.ofActivity(req, 'activity-1', 10)

      expect(permissionsService.ensureActivityReadPermission).toHaveBeenCalledWith('activity-1', req)
      expect(service.ofActivity).toHaveBeenCalledWith('activity-1', 10)
      expect(result.total).toBe(1)
    })
  })
})
