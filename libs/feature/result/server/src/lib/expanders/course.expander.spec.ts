import { ExpandContext } from '@cisstech/nestjs-expand'
import { Test } from '@nestjs/testing'
import { getRepositoryToken } from '@nestjs/typeorm'
import { IRequest, UserEntity } from '@platon/core/server'
import { MockRepository, mockRepository } from '@platon/core/testing/server'
import { ActivityService, CourseDTO, CourseMemberService } from '@platon/feature/course/server'
import { SessionEntity } from '../sessions/session.entity'
import { CourseExpander } from './course.expander'

describe('CourseExpander', () => {
  let expander: CourseExpander
  let courseMemberService: jest.Mocked<Pick<CourseMemberService, 'findViewsByCourseIds'>>
  let activityService: jest.Mocked<Pick<ActivityService, 'listedTo'>>
  let sessionRepository: MockRepository<SessionEntity>

  const user = { id: 'user-1' } as UserEntity
  const context = {
    parent: { id: 'course-1' } as CourseDTO,
    request: { user } as IRequest,
  } as ExpandContext<IRequest, CourseDTO>

  beforeEach(async () => {
    courseMemberService = { findViewsByCourseIds: jest.fn().mockResolvedValue([]) }
    activityService = { listedTo: jest.fn().mockResolvedValue([]) }
    sessionRepository = mockRepository<SessionEntity>()
    sessionRepository.find.mockResolvedValue([])

    const module = await Test.createTestingModule({
      providers: [
        CourseExpander,
        { provide: CourseMemberService, useValue: courseMemberService },
        { provide: ActivityService, useValue: activityService },
        { provide: getRepositoryToken(SessionEntity), useValue: sessionRepository },
      ],
    }).compile()

    expander = module.get(CourseExpander)
  })

  afterEach(() => {
    jest.clearAllMocks()
  })

  it('should count the members of the course by role', async () => {
    courseMemberService.findViewsByCourseIds.mockResolvedValue([
      { role: 'student' },
      { role: 'student' },
      { role: 'teacher' },
    ] as never)

    const result = await expander.statistic(context)

    expect(result.studentCount).toBe(2)
    expect(result.teacherCount).toBe(1)
  })

  it('should count the activities and challenges the course lists to the user', async () => {
    activityService.listedTo.mockResolvedValue([
      { id: 'a1', isChallenge: true },
      { id: 'a2', isChallenge: false },
    ])

    const result = await expander.statistic(context)

    expect(activityService.listedTo).toHaveBeenCalledWith('course-1', user)
    expect(result.activityCount).toBe(2)
    expect(result.challengeCount).toBe(1)
  })

  it('should sum the time and average the progression over the sessions of the listed activities', async () => {
    activityService.listedTo.mockResolvedValue([{ id: 'a1', isChallenge: false }])
    sessionRepository.find.mockResolvedValue([
      {
        activityId: 'a1',
        startedAt: new Date('2024-01-01T00:00:00Z'),
        lastGradedAt: new Date('2024-01-01T00:05:00Z'),
        variables: { navigation: { exercises: [{ state: 'SUCCEEDED' }, { state: 'NOT_STARTED' }] } },
      },
      {
        activityId: 'hidden-activity',
        startedAt: new Date('2024-01-01T00:00:00Z'),
        lastGradedAt: new Date('2024-01-01T01:00:00Z'),
        variables: { navigation: { exercises: [{ state: 'SUCCEEDED' }] } },
      },
    ] as unknown as SessionEntity[])

    const result = await expander.statistic(context)

    expect(result.timeSpent).toBe(300)
    expect(result.progression).toBe(50)
  })

  it('should give a progression of 0 without any session', async () => {
    activityService.listedTo.mockResolvedValue([{ id: 'a1', isChallenge: false }])

    const result = await expander.statistic(context)

    expect(result.progression).toBe(0)
  })
})
