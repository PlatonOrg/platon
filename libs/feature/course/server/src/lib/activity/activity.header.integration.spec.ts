import { Test } from '@nestjs/testing'
import { randomUUID } from 'crypto'
import { getRepositoryToken } from '@nestjs/typeorm'
import { UserRoles } from '@platon/core/common'
import { DatabaseService, EventService, UserEntity, UserGroupEntity } from '@platon/core/server'
import { createTestDatabase, TestDatabase } from '@platon/core/testing/server'
import { ResourceEntity, ResourceFileService, ResourceService } from '@platon/feature/resource/server'
import { CLS_REQ } from 'nestjs-cls'
import { DataSource, Repository } from 'typeorm'
import { ActivityGroupEntity } from '../activity-group/activity-group.entity'
import { ActivityGroupService } from '../activity-group/activity-group.service'
import { ActivityMemberService } from '../activity-member/activity-member.service'
import { CourseGroupMemberEntity } from '../course-group-member/course-group-member.entity'
import { CourseGroupEntity } from '../course-group/course-group.entity'
import { CourseMemberEntity } from '../course-member/course-member.entity'
import { CourseMemberService } from '../course-member/course-member.service'
import { CourseNotificationService } from '../course-notification/course-notification.service'
import { CourseEntity } from '../entites/course.entity'
import { CourseSectionEntity } from '../section/section.entity'
import { ActivityDatesService } from './activity-dates.service'
import { ActivityEntity } from './activity.entity'
import { ActivityService } from './activity.service'

/** What identifies an activity, read without its source, on a real Postgres. */
describe('ActivityService.findHeader (integration)', () => {
  let testDb: TestDatabase
  let dataSource: DataSource
  let activities: Repository<ActivityEntity>
  let service: ActivityService

  beforeAll(async () => {
    testDb = await createTestDatabase([
      UserEntity,
      UserGroupEntity,
      CourseEntity,
      CourseMemberEntity,
      CourseGroupEntity,
      CourseSectionEntity,
      ActivityEntity,
      ActivityGroupEntity,
    ])
    dataSource = testDb.dataSource
    activities = dataSource.getRepository(ActivityEntity)
    const unused = {}
    const module = await Test.createTestingModule({
      providers: [
        ActivityService,
        { provide: CLS_REQ, useValue: {} },
        { provide: DatabaseService, useValue: { resolveVirtualColumns: async () => undefined } },
        { provide: ResourceFileService, useValue: unused },
        { provide: EventService, useValue: unused },
        { provide: CourseNotificationService, useValue: unused },
        { provide: ActivityMemberService, useValue: unused },
        { provide: CourseMemberService, useValue: unused },
        { provide: ActivityDatesService, useValue: unused },
        { provide: getRepositoryToken(ActivityEntity), useValue: activities },
        { provide: getRepositoryToken(ResourceEntity), useValue: unused },
        { provide: getRepositoryToken(CourseGroupMemberEntity), useValue: unused },
        { provide: getRepositoryToken(ActivityGroupEntity), useValue: unused },
        { provide: ActivityGroupService, useValue: unused },
        { provide: ResourceService, useValue: unused },
      ],
    }).compile()
    service = module.get(ActivityService)
  }, 60_000)

  afterAll(async () => {
    await testDb.teardown()
  })

  const seed = async (source: unknown) => {
    const owner = await dataSource.getRepository(UserEntity).save({
      username: `header-${randomUUID()}`,
      firstName: 'Test',
      lastName: 'Header',
      email: `header-${randomUUID()}@test.local`,
      role: UserRoles.teacher,
      active: true,
      lastActivity: new Date(),
    })
    const course = await dataSource.getRepository(CourseEntity).save({ name: 'Header', ownerId: owner.id })
    const section = await dataSource
      .getRepository(CourseSectionEntity)
      .save({ courseId: course.id, name: 'Section 1', order: 0 })
    const activity = await activities.save(
      activities.create({
        courseId: course.id,
        sectionId: section.id,
        creatorId: owner.id,
        order: 0,
        source: source as never,
      })
    )
    return { owner, course, activity }
  }

  it('gives the course, the creator and the title of the activity', async () => {
    const { owner, course, activity } = await seed({ variables: { title: 'Boucles' } })

    const header = await service.findHeader(activity.id)

    expect(header.orUndefined()).toEqual({
      id: activity.id,
      courseId: course.id,
      creatorId: owner.id,
      title: 'Boucles',
    })
  })

  it('gives an empty title to an activity without one', async () => {
    const { activity } = await seed({ variables: {} })

    expect((await service.findHeader(activity.id)).orUndefined()?.title).toBe('')
  })

  it('finds nothing for an unknown activity', async () => {
    expect((await service.findHeader(randomUUID())).isEmpty()).toBe(true)
  })
})
